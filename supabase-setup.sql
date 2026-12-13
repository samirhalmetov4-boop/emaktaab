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
  integrity smallint not null default 4 check (integrity between 1 and 5),
  created_at timestamptz not null default now(),
  unique (id, owner_id)
);
alter table public.school_classes add column if not exists homeroom_teacher_id uuid references public.school_teachers(id) on delete set null;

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
  grade_source text not null default 'manual' check (grade_source in ('manual','lesson','homework','test')),
  audit_status text not null default 'none' check (audit_status in ('none','pending','verified','violation')),
  audit_note text not null default '',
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

-- Полная игра: характеристики персонажей, домашние задания, контрольные,
-- отмены уроков, игровые события и счёт школы.
alter table public.school_students add column if not exists personality text not null default 'Любознательный';
alter table public.school_students add column if not exists diligence smallint not null default 3 check (diligence between 1 and 5);
alter table public.school_students add column if not exists mood smallint not null default 70 check (mood between 0 and 100);
alter table public.school_teachers add column if not exists strictness smallint not null default 3 check (strictness between 1 and 5);
alter table public.school_teachers add column if not exists fatigue smallint not null default 20 check (fatigue between 0 and 100);
alter table public.school_teachers add column if not exists subject_id uuid references public.school_subjects(id) on delete set null;
alter table public.school_teachers add column if not exists integrity smallint not null default 4 check (integrity between 1 and 5);
alter table public.school_schedule add column if not exists teacher_id uuid references public.school_teachers(id) on delete set null;
alter table public.school_grades add column if not exists teacher_id uuid references public.school_teachers(id) on delete set null;
alter table public.school_grades add column if not exists grade_source text not null default 'manual' check (grade_source in ('manual','lesson','homework','test'));
alter table public.school_grades add column if not exists audit_status text not null default 'none' check (audit_status in ('none','pending','verified','violation'));
alter table public.school_grades add column if not exists audit_note text not null default '';

create table if not exists public.school_homework (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  class_id uuid not null,
  subject_id uuid not null,
  teacher_id uuid,
  title text not null,
  description text not null default '',
  due_date date not null,
  auto_assigned boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (class_id, owner_id) references public.school_classes(id, owner_id) on delete cascade,
  foreign key (subject_id, owner_id) references public.school_subjects(id, owner_id) on delete cascade,
  foreign key (teacher_id) references public.school_teachers(id) on delete set null
);
create table if not exists public.school_homework_submissions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  homework_id uuid not null,
  class_id uuid not null,
  student_id uuid not null,
  answer text not null default '',
  submitted_at timestamptz not null default now(),
  grade smallint check (grade between 1 and 5),
  teacher_comment text not null default '',
  grade_source text not null default 'student' check (grade_source in ('student','teacher','director')),
  unique (homework_id, student_id),
  foreign key (homework_id, owner_id) references public.school_homework(id, owner_id) on delete cascade,
  foreign key (class_id, owner_id) references public.school_classes(id, owner_id) on delete cascade,
  foreign key (student_id, class_id, owner_id) references public.school_students(id, class_id, owner_id) on delete cascade
);
create table if not exists public.school_tests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  class_id uuid not null,
  subject_id uuid not null,
  teacher_id uuid,
  test_type text not null default 'Контрольная',
  auto_planned boolean not null default false,
  title text not null,
  test_date date not null,
  notes text not null default '',
  created_at timestamptz not null default now(),
  foreign key (class_id, owner_id) references public.school_classes(id, owner_id) on delete cascade,
  foreign key (subject_id, owner_id) references public.school_subjects(id, owner_id) on delete cascade,
  foreign key (teacher_id) references public.school_teachers(id) on delete set null
);
alter table public.school_homework add column if not exists auto_assigned boolean not null default false;
alter table public.school_homework_submissions add column if not exists grade_source text not null default 'student' check (grade_source in ('student','teacher','director'));
alter table public.school_homework_submissions drop constraint if exists school_homework_submissions_grade_source_check;
alter table public.school_homework_submissions add constraint school_homework_submissions_grade_source_check check (grade_source in ('student','teacher','director'));
alter table public.school_tests add column if not exists auto_planned boolean not null default false;
create table if not exists public.school_schedule_exceptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  schedule_id uuid,
  class_id uuid not null,
  subject_id uuid not null,
  lesson_date date not null,
  status text not null default 'cancelled' check (status in ('cancelled','replacement')),
  reason text not null default '',
  start_time time,
  end_time time,
  room text not null default '',
  unique (schedule_id, lesson_date),
  foreign key (schedule_id) references public.school_schedule(id) on delete set null,
  foreign key (class_id, owner_id) references public.school_classes(id, owner_id) on delete cascade,
  foreign key (subject_id, owner_id) references public.school_subjects(id, owner_id) on delete cascade
);
alter table public.school_tests add column if not exists test_type text not null default 'Контрольная';
create table if not exists public.school_game_state (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  game_day date not null default current_date,
  coins integer not null default 100,
  school_rating integer not null default 50,
  library_level smallint not null default 0,
  gym_level smallint not null default 0,
  teacher_lounge_level smallint not null default 0,
  experience integer not null default 0,
  school_level smallint not null default 1,
  auto_lessons boolean not null default true,
  last_report text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.school_game_state add column if not exists experience integer not null default 0;
alter table public.school_game_state add column if not exists teacher_lounge_level smallint not null default 0;
alter table public.school_game_state add column if not exists school_level smallint not null default 1;
alter table public.school_game_state add column if not exists auto_lessons boolean not null default true;
alter table public.school_game_state add column if not exists last_report text not null default '';
create table if not exists public.school_game_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  event_date date not null default current_date,
  title text not null,
  description text not null,
  choice text not null default '',
  outcome text not null default '',
  created_at timestamptz not null default now()
);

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

create index if not exists school_homework_class_due_idx on public.school_homework(owner_id, class_id, due_date);
create index if not exists school_submissions_homework_idx on public.school_homework_submissions(owner_id, homework_id);
create index if not exists school_tests_date_idx on public.school_tests(owner_id, test_date);
create index if not exists school_exceptions_date_idx on public.school_schedule_exceptions(owner_id, lesson_date);
create index if not exists school_discipline_person_date_idx on public.school_discipline(owner_id, person_type, person_id, record_date desc);

alter table public.school_homework enable row level security;
alter table public.school_homework_submissions enable row level security;
alter table public.school_tests enable row level security;
alter table public.school_schedule_exceptions enable row level security;
alter table public.school_game_state enable row level security;
alter table public.school_game_events enable row level security;
alter table public.school_discipline enable row level security;
revoke all on public.school_homework, public.school_homework_submissions, public.school_tests,
  public.school_schedule_exceptions, public.school_game_state, public.school_game_events from anon;
revoke all on public.school_discipline from anon;
grant select, insert, update, delete on public.school_homework, public.school_homework_submissions,
  public.school_tests, public.school_schedule_exceptions, public.school_game_state, public.school_game_events to authenticated;
grant select, insert, update, delete on public.school_discipline to authenticated;

drop policy if exists "only owner manages homework" on public.school_homework;
create policy "only owner manages homework" on public.school_homework for all to authenticated using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
drop policy if exists "only owner manages submissions" on public.school_homework_submissions;
create policy "only owner manages submissions" on public.school_homework_submissions for all to authenticated using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
drop policy if exists "only owner manages tests" on public.school_tests;
create policy "only owner manages tests" on public.school_tests for all to authenticated using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
drop policy if exists "only owner manages exceptions" on public.school_schedule_exceptions;
create policy "only owner manages exceptions" on public.school_schedule_exceptions for all to authenticated using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
drop policy if exists "only owner manages game state" on public.school_game_state;
create policy "only owner manages game state" on public.school_game_state for all to authenticated using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
drop policy if exists "only owner manages game events" on public.school_game_events;
create policy "only owner manages game events" on public.school_game_events for all to authenticated using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
drop policy if exists "only owner manages discipline" on public.school_discipline;
create policy "only owner manages discipline" on public.school_discipline for all to authenticated using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
