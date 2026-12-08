create table if not exists roster_skipped (
  full_name text not null,
  class_name text not null default '',
  primary key (full_name, class_name)
);

create table if not exists report_omissions (
  username text primary key,
  created_at timestamptz not null default now()
);
