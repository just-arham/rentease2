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
