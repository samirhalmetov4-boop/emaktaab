-- Запустите этот файл в Supabase → SQL Editor → Run.
-- Он добавляет руководителей классов и игровые штрафы с RLS.
alter table public.school_classes
  add column if not exists homeroom_teacher_id uuid
  references public.school_teachers(id) on delete set null;

create table if not exists public.school_discipline (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  person_type text not null check (person_type in ('student','teacher')),
  person_id uuid not null,
  class_id uuid references public.school_classes(id) on delete set null,
  reason text not null check (reason in ('uniform','absence','late','other')),
  amount integer not null default 10 check (amount between 1 and 100),
  record_date date not null default current_date,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists school_discipline_person_date_idx
  on public.school_discipline(owner_id, person_type, person_id, record_date desc);
alter table public.school_discipline enable row level security;
revoke all on public.school_discipline from anon;
grant select, insert, update, delete on public.school_discipline to authenticated;
drop policy if exists "only owner manages discipline" on public.school_discipline;
create policy "only owner manages discipline" on public.school_discipline
  for all to authenticated
  using ((select auth.uid())=owner_id)
  with check ((select auth.uid())=owner_id);
