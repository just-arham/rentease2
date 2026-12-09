-- Stage 3: run once in Supabase SQL Editor. Replace YOUR_EMAIL_HERE (last line) with the email you sign in with.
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
insert into admins (user_id) select id from auth.users where email = 'YOUR_EMAIL_HERE' on conflict do nothing;
