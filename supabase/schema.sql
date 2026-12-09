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
