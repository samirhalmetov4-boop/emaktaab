-- Этап 1: структура школы, журнал оценок и посещаемость.
-- Запустите весь файл один раз в Supabase → SQL Editor → New query → Run.

create table if not exists public.school_classes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  unique (owner_id, name),
  unique (id, owner_id)
);

create table if not exists public.school_subjects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  color text not null default '#6d4aff',
  created_at timestamptz not null default now(),
  unique (owner_id, name),
  unique (id, owner_id)
);

create table if not exists public.school_teachers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  full_name text not null check (length(trim(full_name)) between 1 and 100),
  main_subject text not null default '',
  created_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table if not exists public.school_students (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  class_id uuid not null,
  full_name text not null check (length(trim(full_name)) between 1 and 100),
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  unique (id, class_id, owner_id),
  foreign key (class_id, owner_id) references public.school_classes(id, owner_id) on delete cascade
);

create table if not exists public.school_grades (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  class_id uuid not null,
  student_id uuid not null,
  subject_id uuid not null,
  grade_date date not null default current_date,
  value smallint not null check (value between 1 and 5),
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (student_id, subject_id, grade_date),
  foreign key (class_id, owner_id) references public.school_classes(id, owner_id) on delete cascade,
  foreign key (student_id, class_id, owner_id) references public.school_students(id, class_id, owner_id) on delete cascade,
  foreign key (subject_id, owner_id) references public.school_subjects(id, owner_id) on delete cascade
);

create table if not exists public.school_attendance (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  class_id uuid not null,
  student_id uuid not null,
  attendance_date date not null default current_date,
  status text not null check (status in ('present', 'absent', 'late', 'excused')),
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (student_id, attendance_date),
  foreign key (class_id, owner_id) references public.school_classes(id, owner_id) on delete cascade,
  foreign key (student_id, class_id, owner_id) references public.school_students(id, class_id, owner_id) on delete cascade
);

create table if not exists public.school_schedule (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  class_id uuid not null,
  subject_id uuid not null,
  day_of_week smallint not null check (day_of_week between 1 and 7),
  start_time time not null,
  end_time time not null check (end_time > start_time),
  room text not null default '',
  teacher_name text not null default '',
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  unique (owner_id, class_id, day_of_week, start_time),
  foreign key (class_id, owner_id) references public.school_classes(id, owner_id) on delete cascade,
  foreign key (subject_id, owner_id) references public.school_subjects(id, owner_id) on delete cascade
);

create index if not exists school_students_class_idx on public.school_students(owner_id, class_id, full_name);
create index if not exists school_grades_lookup_idx on public.school_grades(owner_id, class_id, subject_id, grade_date);
create index if not exists school_attendance_lookup_idx on public.school_attendance(owner_id, class_id, attendance_date);
create index if not exists school_schedule_lookup_idx on public.school_schedule(owner_id, class_id, day_of_week, start_time);

alter table public.school_classes enable row level security;
alter table public.school_subjects enable row level security;
alter table public.school_teachers enable row level security;
alter table public.school_students enable row level security;
alter table public.school_grades enable row level security;
alter table public.school_attendance enable row level security;
alter table public.school_schedule enable row level security;

revoke all on public.school_classes, public.school_subjects, public.school_teachers,
  public.school_students, public.school_grades, public.school_attendance, public.school_schedule from anon;

grant select, insert, update, delete on public.school_classes, public.school_subjects,
  public.school_teachers, public.school_students, public.school_grades,
  public.school_attendance, public.school_schedule to authenticated;

drop policy if exists "only owner manages classes" on public.school_classes;
create policy "only owner manages classes" on public.school_classes for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

drop policy if exists "only owner manages subjects" on public.school_subjects;
create policy "only owner manages subjects" on public.school_subjects for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

drop policy if exists "only owner manages teachers" on public.school_teachers;
create policy "only owner manages teachers" on public.school_teachers for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

drop policy if exists "only owner manages students" on public.school_students;
create policy "only owner manages students" on public.school_students for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

drop policy if exists "only owner manages grades" on public.school_grades;
create policy "only owner manages grades" on public.school_grades for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

drop policy if exists "only owner manages attendance" on public.school_attendance;
create policy "only owner manages attendance" on public.school_attendance for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

drop policy if exists "only owner manages schedule" on public.school_schedule;
create policy "only owner manages schedule" on public.school_schedule for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
