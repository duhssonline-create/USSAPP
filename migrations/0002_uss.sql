-- USS Class 7 daily training schema.

create table if not exists profiles (
  user_id text primary key references "user" (id) on delete cascade,
  role text not null check (role in ('ADMIN', 'TEACHER', 'STUDENT')),
  username text not null unique,
  full_name text not null,
  medium text not null default 'en' check (medium in ('ml', 'en')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists profiles_role_idx on profiles (role);

create table if not exists subjects (
  id serial primary key,
  code text not null unique,
  name_en text not null,
  name_ml text not null,
  kind text not null check (kind in ('core', 'first_language', 'bt')),
  active boolean not null default true,
  sort_order int not null default 0
);

create table if not exists teacher_subjects (
  teacher_user_id text not null references profiles (user_id) on delete cascade,
  subject_id int not null references subjects (id) on delete cascade,
  primary key (teacher_user_id, subject_id)
);

create sequence if not exists uss_question_seq;

create table if not exists questions (
  id text primary key,
  subject_id int not null references subjects (id),
  author_user_id text not null references profiles (user_id) on delete restrict,
  option_count int not null check (option_count in (3, 4)),
  correct_option text not null check (correct_option in ('A', 'B', 'C', 'D')),
  explanation_ml text not null default '',
  explanation_en text not null default '',
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  appear_on date,
  status text not null default 'draft' check (status in ('draft', 'review', 'published', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists questions_subject_idx on questions (subject_id);
create index if not exists questions_author_idx on questions (author_user_id);
create index if not exists questions_status_idx on questions (status);
create index if not exists questions_appear_idx on questions (appear_on);

create table if not exists question_translations (
  question_id text not null references questions (id) on delete cascade,
  locale text not null check (locale in ('ml', 'en')),
  prompt text not null default '',
  primary key (question_id, locale)
);

create table if not exists question_options (
  question_id text not null references questions (id) on delete cascade,
  option_key text not null check (option_key in ('A', 'B', 'C', 'D')),
  text_ml text not null default '',
  text_en text not null default '',
  primary key (question_id, option_key)
);

create table if not exists question_images (
  question_id text primary key references questions (id) on delete cascade,
  mime text not null,
  data text not null,
  updated_at timestamptz not null default now()
);

create table if not exists daily_exams (
  id serial primary key,
  exam_date date not null,
  title text not null,
  class_name text not null default '7',
  duration_minutes int not null default 15 check (duration_minutes between 1 and 180),
  starts_at timestamptz,
  ends_at timestamptz,
  status text not null default 'draft' check (status in ('draft', 'published', 'cancelled')),
  reveal text not null default 'after_window' check (reveal in ('never', 'after_window', 'after_submit')),
  created_by text references profiles (user_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists daily_exams_date_idx on daily_exams (exam_date);

create table if not exists daily_exam_questions (
  exam_id int not null references daily_exams (id) on delete cascade,
  question_id text not null references questions (id) on delete restrict,
  sort_order int not null,
  primary key (exam_id, question_id)
);

create table if not exists student_exam_attempts (
  id serial primary key,
  exam_id int not null references daily_exams (id) on delete cascade,
  student_user_id text not null references profiles (user_id) on delete cascade,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted')),
  auto_submitted boolean not null default false,
  unique (exam_id, student_user_id)
);
create index if not exists attempts_student_idx on student_exam_attempts (student_user_id);

create table if not exists student_answers (
  attempt_id int not null references student_exam_attempts (id) on delete cascade,
  question_id text not null references questions (id) on delete restrict,
  selected_option text check (selected_option is null or selected_option in ('A', 'B', 'C', 'D')),
  is_correct boolean,
  primary key (attempt_id, question_id)
);

create table if not exists results (
  id serial primary key,
  attempt_id int not null unique references student_exam_attempts (id) on delete cascade,
  student_user_id text not null,
  exam_id int not null,
  correct_count int not null,
  incorrect_count int not null,
  unanswered_count int not null,
  total_count int not null,
  marks numeric not null,
  max_marks numeric not null,
  percentage numeric not null,
  created_at timestamptz not null default now()
);
create index if not exists results_student_idx on results (student_user_id);
create index if not exists results_exam_idx on results (exam_id);

create table if not exists announcements (
  id serial primary key,
  title text not null,
  body text not null,
  active boolean not null default true,
  created_by text,
  created_at timestamptz not null default now()
);

create table if not exists application_settings (
  id int primary key default 1 check (id = 1),
  school_name text not null default 'USS Daily Training — Class 7',
  marks_per_correct numeric not null default 1,
  negative_mark numeric not null default 0,
  leaderboard_enabled boolean not null default true,
  default_duration_minutes int not null default 15,
  teachers_may_publish boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into application_settings (id)
values (1)
on conflict (id) do nothing;

insert into subjects (code, name_en, name_ml, kind, sort_order) values
  ('MATH', 'Mathematics', 'ഗണിതം', 'core', 1),
  ('SCI', 'Basic Science', 'അടിസ്ഥാന ശാസ്ത്രം', 'core', 2),
  ('SOC', 'Social Science', 'സാമൂഹ്യശാസ്ത്രം', 'core', 3),
  ('ENG', 'English', 'ഇംഗ്ലീഷ്', 'core', 4),
  ('ML-BT', 'Malayalam BT', 'മലയാളം ബി.ടി.', 'bt', 5),
  ('ML-AT', 'Malayalam AT', 'മലയാളം എ.ടി.', 'first_language', 6),
  ('ARB', 'Arabic', 'അറബി', 'first_language', 7),
  ('SAN', 'Sanskrit', 'സംസ്കൃതം', 'first_language', 8),
  ('URD', 'Urdu', 'ഉർദു', 'first_language', 9),
  ('CA', 'Current Affairs', 'കറന്റ് അഫയേഴ്സ്', 'core', 10)
on conflict (code) do nothing;

create table if not exists audit_logs (
  id serial primary key,
  actor_user_id text,
  action text not null,
  entity text not null,
  entity_id text,
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_created_idx on audit_logs (created_at desc);
