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
