alter table daily_exam_questions
  add column if not exists cancelled boolean not null default false;
