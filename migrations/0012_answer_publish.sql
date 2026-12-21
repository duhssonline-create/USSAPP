alter table daily_exams
  add column if not exists answers_at timestamptz;
