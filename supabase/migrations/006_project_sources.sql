alter table public.projects add column source_url text;
create unique index projects_institute_source on public.projects(institute_id,source_url) where source_url is not null;
