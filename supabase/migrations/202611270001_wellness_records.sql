begin;

create table if not exists public.wellness_records (
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('test', 'water', 'goal', 'celebrated', 'cycle', 'mascot', 'sleep')),
  record_key text not null check (char_length(record_key) between 1 and 100),
  payload jsonb not null,
  primary key (owner_id, kind, record_key)
);

alter table public.wellness_records enable row level security;
revoke all on public.wellness_records from public, anon;
grant select, insert, update, delete on public.wellness_records to authenticated;

drop policy if exists "Own wellness records" on public.wellness_records;
create policy "Own wellness records" on public.wellness_records
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create or replace function public.apply_wellness_changes(
  expected_owner uuid, put_records jsonb, remove_records jsonb
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if expected_owner is null or expected_owner is distinct from (select auth.uid()) then
    raise exception 'Invalid account for write' using errcode = '42501';
  end if;

  delete from public.wellness_records as existing
  using jsonb_to_recordset(remove_records) as removed(kind text, record_key text)
  where existing.owner_id = expected_owner
    and existing.kind = removed.kind and existing.record_key = removed.record_key;

  insert into public.wellness_records (owner_id, kind, record_key, payload)
  select expected_owner, changes.kind, changes.record_key, changes.payload
  from jsonb_to_recordset(put_records) as changes(kind text, record_key text, payload jsonb)
  on conflict (owner_id, kind, record_key)
  do update set payload = excluded.payload;
end;
$$;

revoke all on function public.apply_wellness_changes(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.apply_wellness_changes(uuid, jsonb, jsonb) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wellness-result-photos', 'wellness-result-photos', false, 8388608,
  array['image/jpeg','image/png','image/webp','image/heic','image/heif'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Read own wellness photos" on storage.objects;
create policy "Read own wellness photos" on storage.objects for select to authenticated
  using (bucket_id = 'wellness-result-photos' and (storage.foldername(name))[1] = (select auth.uid()::text));

drop policy if exists "Upload own wellness photos" on storage.objects;
create policy "Upload own wellness photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'wellness-result-photos' and (storage.foldername(name))[1] = (select auth.uid()::text));

commit;
