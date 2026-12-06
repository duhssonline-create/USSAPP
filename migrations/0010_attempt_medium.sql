alter table student_exam_attempts
  add column if not exists medium text not null default '';
