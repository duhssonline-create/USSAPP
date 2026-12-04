create table if not exists exam_reopens (
  exam_id int not null references daily_exams (id) on delete cascade,
  student_user_id text not null references profiles (user_id) on delete cascade,
  until timestamptz not null,
  primary key (exam_id, student_user_id)
);
