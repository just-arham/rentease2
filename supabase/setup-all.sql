-- ShareShelfAi: complete database setup for a NEW Supabase project (schema + stages 2 to 5).
-- Paste into the SQL Editor and run once. Do NOT run this on a database that already has the earlier stages.
-- Last step: create your account on the site, then run the admin block at the bottom.

-- ===== schema.sql =====
-- Run this once in Supabase: SQL Editor > New query > paste > Run.
create table if not exists items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id),
  title text not null,
  category text not null,
  description text not null default '',
  market_value integer not null,
  condition text not null check (condition in ('good','bad')),
  daily_price integer not null,
  emoji text not null default '📦',
  created_at timestamptz not null default now()
);
create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references items(id),
  renter_id uuid not null references auth.users(id),
  days integer not null check (days > 0),
  rental_pkr integer not null,
  fee_pkr integer not null,
  deposit_pkr integer not null,
  status text not null default 'confirmed',
  created_at timestamptz not null default now()
);
create table if not exists events (
  id bigserial primary key,
  user_id uuid not null references auth.users(id),
  type text not null check (type in ('search','view','save','book')),
  item_id uuid,
  category text,
  query text,
  created_at timestamptz not null default now()
);

alter table items enable row level security;
alter table bookings enable row level security;
alter table events enable row level security;

create policy "anyone can read items" on items for select using (true);
create policy "owners add their items" on items for insert with check (auth.uid() = owner_id);
create policy "renters read own bookings" on bookings for select using (auth.uid() = renter_id);
create policy "renters add own bookings" on bookings for insert with check (auth.uid() = renter_id);
create policy "users read own events" on events for select using (auth.uid() = user_id);
create policy "users add own events" on events for insert with check (auth.uid() = user_id);

insert into items (title, category, description, market_value, condition, daily_price, emoji) values
('Canon DSLR with 18-55mm lens','Cameras','Great for events and family shoots. Includes bag and two batteries.',90000,'good',3600,'📷'),
('Action camera','Cameras','Waterproof, with mounts. Some scratches on the case.',45000,'bad',1170,'🎥'),
('Cordless drill set','Tools','18V drill with 40 bits and two batteries.',18000,'good',720,'🔧'),
('Angle grinder','Tools','Heavy duty, 850W. Comes with spare discs.',12000,'good',480,'🛠️'),
('Party speaker','Event gear','Loud Bluetooth speaker with light show. Battery lasts about 4 hours.',35000,'bad',910,'🔊'),
('String lights for events','Event gear','Warm white, 30 metres. Good for weddings and mehndi nights.',15000,'good',600,'💡'),
('4-person camping tent','Camping','Easy pitch tent with rain cover.',22000,'good',880,'⛺'),
('Sleeping bags (set of 2)','Camping','Warm to about 5°C. Washed after each rental.',9000,'good',360,'🏕️');

-- ===== stage2.sql =====
-- Stage 2: run once in Supabase SQL Editor.
alter table items add column if not exists photos text[] not null default '{}';
alter table items add column if not exists ai_confidence numeric;
alter table items add column if not exists ai_notes text;

insert into storage.buckets (id, name, public) values ('item-photos', 'item-photos', true) on conflict (id) do nothing;
create policy "anyone can view item photos" on storage.objects for select using (bucket_id = 'item-photos');
create policy "signed-in users upload item photos" on storage.objects for insert to authenticated with check (bucket_id = 'item-photos');

-- ===== stage3.sql =====
alter table items add column if not exists review_status text not null default 'approved' check (review_status in ('pending','approved'));
create table if not exists admins (user_id uuid primary key references auth.users(id));
alter table admins enable row level security;
create policy "users read own admin row" on admins for select using (auth.uid() = user_id);

drop policy if exists "anyone can read items" on items;
create policy "read approved, own or admin items" on items for select using (
  review_status = 'approved' or owner_id = auth.uid() or exists (select 1 from admins a where a.user_id = auth.uid()));
create policy "admins update items" on items for update using (exists (select 1 from admins a where a.user_id = auth.uid()));
create policy "admins delete items" on items for delete using (exists (select 1 from admins a where a.user_id = auth.uid()));

drop policy if exists "renters read own bookings" on bookings;
drop policy if exists "renters add own bookings" on bookings;
create policy "renters and owners read bookings" on bookings for select using (
  auth.uid() = renter_id or exists (select 1 from items i where i.id = item_id and i.owner_id = auth.uid()));
create policy "renters add bookings, never on own items" on bookings for insert with check (
  auth.uid() = renter_id
  and not exists (select 1 from items i where i.id = item_id and i.owner_id = auth.uid())
  and (status = 'requested' or (status = 'confirmed' and exists (select 1 from items i where i.id = item_id and i.owner_id is null))));
create policy "owners answer requests" on bookings for update using (
  exists (select 1 from items i where i.id = item_id and i.owner_id = auth.uid())) with check (status in ('accepted','declined'));
create policy "renters confirm accepted bookings" on bookings for update using (auth.uid() = renter_id and status = 'accepted') with check (status = 'confirmed');

update items set category = 'Electronics' where title ilike '%headphone%';

-- ===== stage4.sql =====
-- Stage 4: run once in Supabase SQL Editor (after stage3.sql).
alter table items add column if not exists instant_book boolean not null default false;
alter table bookings add column if not exists start_date date;
alter table bookings add column if not exists offer_per_day integer;
alter table bookings add column if not exists note text;
alter table bookings add column if not exists updated_at timestamptz not null default now();

-- never allow two accepted or confirmed bookings on overlapping dates for one item
create or replace function bookings_guard() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.status in ('accepted','confirmed') and new.start_date is not null and exists (
    select 1 from bookings b where b.item_id = new.item_id and b.id <> new.id
      and b.status in ('accepted','confirmed') and b.start_date is not null
      and daterange(b.start_date, b.start_date + b.days) && daterange(new.start_date, new.start_date + new.days)) then
    raise exception 'Those dates are already booked for this item';
  end if;
  return new;
end $$;
drop trigger if exists bookings_guard_t on bookings;
create trigger bookings_guard_t before insert or update on bookings for each row execute function bookings_guard();

-- when one request is accepted, other requests for overlapping dates are declined
create or replace function bookings_decline_overlaps() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'accepted' and new.start_date is not null then
    update bookings b set status = 'declined'
    where b.item_id = new.item_id and b.id <> new.id and b.status = 'requested' and b.start_date is not null
      and daterange(b.start_date, b.start_date + b.days) && daterange(new.start_date, new.start_date + new.days);
  end if;
  return null;
end $$;
drop trigger if exists bookings_decline_overlaps_t on bookings;
create trigger bookings_decline_overlaps_t after insert or update of status on bookings for each row execute function bookings_decline_overlaps();

-- auto-expiry: requests unanswered for 12 hours, accepted bookings unpaid for 24 hours
create or replace function expire_old_bookings() returns void language sql security definer set search_path = public as $$
  update bookings set status = 'expired'
  where (status = 'requested' and created_at < now() - interval '12 hours')
     or (status = 'accepted' and updated_at < now() - interval '24 hours');
$$;
grant execute on function expire_old_bookings() to anon, authenticated;

-- lets any visitor see which dates are taken, without seeing who booked
create or replace function item_busy(p_item uuid) returns table(start_date date, end_date date) language sql security definer set search_path = public as $$
  select b.start_date, b.start_date + b.days from bookings b
  where b.item_id = p_item and b.status in ('accepted','confirmed') and b.start_date is not null and b.start_date + b.days >= current_date;
$$;
grant execute on function item_busy(uuid) to anon, authenticated;

-- booking rules: requests (with a bid of 70% to 200% of the asking price), instant booking at the asking price, sample items confirm directly
drop policy if exists "renters add bookings, never on own items" on bookings;
create policy "renters add bookings" on bookings for insert with check (
  auth.uid() = renter_id
  and not exists (select 1 from items i where i.id = item_id and i.owner_id = auth.uid())
  and (
    (status = 'requested' and exists (select 1 from items i where i.id = item_id and i.owner_id is not null and not i.instant_book
        and offer_per_day between i.daily_price * 0.7 and i.daily_price * 2))
    or (status = 'accepted' and exists (select 1 from items i where i.id = item_id and i.owner_id is not null and i.instant_book
        and offer_per_day = i.daily_price))
    or (status = 'confirmed' and exists (select 1 from items i where i.id = item_id and i.owner_id is null))));

create policy "owners update own items" on items for update using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

-- ===== stage5.sql =====
-- Stage 5: security and data-integrity fixes. Run once in Supabase SQL Editor, after stage4.sql. Safe to re-run.

create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid())
$$;

-- 1. Listings: owners can no longer approve themselves or change the AI verdict, and prices must stay within 20% of the suggested price.
create or replace function items_guard() returns trigger language plpgsql as $$
declare sugg numeric;
begin
  if auth.uid() is null or is_admin() then return new; end if;
  if new.owner_id is not null then
    sugg := round(new.market_value * 0.04 * (case new.condition when 'bad' then 0.65 else 1 end) * 1.1 / 10) * 10;
    if new.daily_price < floor(sugg * 0.8) or new.daily_price > ceil(sugg * 1.2) then
      raise exception 'The daily price must stay within 20%% of the suggested price (%)', sugg;
    end if;
  end if;
  if tg_op = 'INSERT' then
    if new.owner_id is distinct from auth.uid() then raise exception 'You can only list items as yourself'; end if;
    if coalesce(new.ai_confidence, 0) < 0.7 or new.review_status not in ('pending', 'approved') then new.review_status := 'pending'; end if;
  else
    new.review_status := old.review_status; new.condition := old.condition; new.ai_confidence := old.ai_confidence;
    new.ai_notes := old.ai_notes; new.market_value := old.market_value; new.owner_id := old.owner_id;
  end if;
  return new;
end $$;
drop trigger if exists items_guard_t on items;
create trigger items_guard_t before insert or update on items for each row execute function items_guard();

-- 2. Bookings: server recalculates money, dates are required, and only legal status changes are allowed.
create or replace function bookings_validate() returns trigger language plpgsql security definer set search_path = public as $$
declare mv integer; ask integer;
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    if new.start_date is null or new.start_date < current_date - 1 then raise exception 'Pick a start date from today onwards'; end if;
    if new.days not between 1 and 30 then raise exception 'Bookings are 1 to 30 days'; end if;
    select market_value, daily_price into mv, ask from items where id = new.item_id;
    new.rental_pkr := coalesce(new.offer_per_day, ask) * new.days;
    new.fee_pkr := round(new.rental_pkr * 0.2);
    new.deposit_pkr := round((mv * 0.2) / 100) * 100;
  elsif not is_admin() then
    if (to_jsonb(new) - 'status' - 'updated_at') is distinct from (to_jsonb(old) - 'status' - 'updated_at') then
      raise exception 'Only the booking status can be changed';
    end if;
    if new.status is distinct from old.status and not (
      (old.status = 'requested' and new.status in ('accepted', 'declined', 'expired'))
      or (old.status = 'accepted' and new.status in ('confirmed', 'declined', 'expired'))) then
      raise exception 'That status change is not allowed';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists bookings_a_validate_t on bookings;
create trigger bookings_a_validate_t before insert or update on bookings for each row execute function bookings_validate();

-- 3. Double-booking guard: serialised per item, and unpaid accepted bookings older than 24h no longer block dates.
create or replace function bookings_guard() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.status in ('accepted', 'confirmed') and new.start_date is not null then
    perform pg_advisory_xact_lock(hashtext(new.item_id::text));
    if exists (
      select 1 from bookings b where b.item_id = new.item_id and b.id <> new.id and b.start_date is not null
        and (b.status = 'confirmed' or (b.status = 'accepted' and b.updated_at > now() - interval '24 hours'))
        and daterange(b.start_date, b.start_date + b.days) && daterange(new.start_date, new.start_date + new.days)) then
      raise exception 'Those dates are already booked for this item';
    end if;
  end if;
  return new;
end $$;

create or replace function item_busy(p_item uuid) returns table(start_date date, end_date date) language sql security definer set search_path = public as $$
  select b.start_date, b.start_date + b.days from bookings b
  where b.item_id = p_item and b.start_date is not null and b.start_date + b.days >= current_date
    and (b.status = 'confirmed' or (b.status = 'accepted' and b.updated_at > now() - interval '24 hours'));
$$;

-- 4. Deleting a listing also deletes its bookings (admin "Remove" used to fail silently).
do $$ declare c record; begin
  for c in select conname from pg_constraint where conrelid = 'bookings'::regclass and contype = 'f' and confrelid = 'items'::regclass loop
    execute format('alter table bookings drop constraint %I', c.conname);
  end loop;
  alter table bookings add constraint bookings_item_id_fkey foreign key (item_id) references items(id) on delete cascade;
end $$;

-- 5. Photo uploads: own folder only, JPEG only, 2 MB max.
drop policy if exists "signed-in users upload item photos" on storage.objects;
drop policy if exists "users upload to their own folder" on storage.objects;
create policy "users upload to their own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'item-photos' and (storage.foldername(name))[1] = auth.uid()::text);
update storage.buckets set file_size_limit = 2000000, allowed_mime_types = array['image/jpeg'] where id = 'item-photos';

-- ===== ADMIN (run after you have signed up on the site; put your email in) =====
-- insert into admins (user_id) select id from auth.users where email = 'your@email.com' on conflict do nothing;
