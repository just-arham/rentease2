-- Stage 2: run once in Supabase SQL Editor.
alter table items add column if not exists photos text[] not null default '{}';
alter table items add column if not exists ai_confidence numeric;
alter table items add column if not exists ai_notes text;

insert into storage.buckets (id, name, public) values ('item-photos', 'item-photos', true) on conflict (id) do nothing;
create policy "anyone can view item photos" on storage.objects for select using (bucket_id = 'item-photos');
create policy "signed-in users upload item photos" on storage.objects for insert to authenticated with check (bucket_id = 'item-photos');
