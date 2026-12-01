alter table questions add column if not exists published_at timestamptz;

update questions
set published_at = updated_at
where status = 'published' and published_at is null;
