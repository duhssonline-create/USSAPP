alter table student_exam_attempts
  add column if not exists language_code text not null default '';
