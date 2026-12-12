-- Настройка закрытого облачного хранилища для приложения «Моё расписание».
-- Повторный запуск обновляет функцию синхронизации.

create table if not exists public.schedule_sync (
  sync_key text primary key,
  lessons jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.schedule_sync enable row level security;
revoke all on public.schedule_sync from anon, authenticated;
grant usage on schema public to anon;

drop policy if exists "schedule sync key can read its row" on public.schedule_sync;
drop policy if exists "schedule sync key can create its row" on public.schedule_sync;
drop policy if exists "schedule sync key can update its row" on public.schedule_sync;

create or replace function public.sync_schedule(p_sync_key text, p_lessons jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved public.schedule_sync%rowtype;
begin
  if p_sync_key is null or length(p_sync_key) < 40 then
    raise exception 'Invalid schedule sync key';
  end if;

  if p_lessons is not null then
    insert into public.schedule_sync (sync_key, lessons, updated_at)
    values (p_sync_key, p_lessons, pg_catalog.now())
    on conflict (sync_key) do update
      set lessons = excluded.lessons,
          updated_at = pg_catalog.now()
    returning * into saved;
  else
    select * into saved
    from public.schedule_sync
    where sync_key = p_sync_key;

    if not found then
      return pg_catalog.jsonb_build_object('found', false);
    end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'found', true,
    'lessons', saved.lessons,
    'updated_at', saved.updated_at
  );
end;
$$;

revoke all on function public.sync_schedule(text, jsonb) from public;
grant execute on function public.sync_schedule(text, jsonb) to anon;
