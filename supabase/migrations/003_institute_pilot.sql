create table public.institutes (
 id uuid primary key default gen_random_uuid(), name text not null,
 active boolean not null default true,
 storage_limit_bytes bigint not null default 300000000 check(storage_limit_bytes>0),
 student_limit integer not null default 100 check(student_limit>0),
 upload_limit_bytes bigint not null default 20000000 check(upload_limit_bytes>0),
 created_at timestamptz not null default now()
);
insert into public.institutes(name) values ('Primary institute');

do $$ declare t text; primary_id uuid; begin
 select id into primary_id from public.institutes limit 1;
 foreach t in array array['platform_ids','profiles','categories','technologies','projects','materials','banners','favorites','sessions','otp_challenges','events'] loop
  execute format('alter table public.%I add column institute_id uuid references public.institutes(id)',t);
  execute format('update public.%I set institute_id=$1',t) using primary_id;
  if t <> 'events' then execute format('alter table public.%I alter column institute_id set not null',t); end if;
  execute format('create index on public.%I(institute_id)',t);
 end loop;
end $$;

-- Account and invitation IDs stay globally unique in this two-institute pilot.
alter table public.profiles add unique(id,institute_id);
alter table public.platform_ids add unique(id,institute_id);
alter table public.profiles add foreign key(platform_id,institute_id) references public.platform_ids(id,institute_id);
alter table public.projects drop constraint projects_category_fkey;
alter table public.categories drop constraint categories_pkey;
alter table public.categories add primary key(institute_id,name);
alter table public.technologies drop constraint technologies_pkey;
alter table public.technologies add primary key(institute_id,name);
alter table public.projects add foreign key(institute_id,category) references public.categories(institute_id,name) on update cascade;
alter table public.sessions add foreign key(user_id,institute_id) references public.profiles(id,institute_id) on delete cascade;
alter table public.otp_challenges add foreign key(user_id,institute_id) references public.profiles(id,institute_id) on delete cascade;
alter table public.favorites add foreign key(user_id,institute_id) references public.profiles(id,institute_id) on delete cascade;

create or replace function public.sync_technology_references() returns trigger
language plpgsql set search_path=public as $$ begin
 if TG_OP='DELETE' then
  if exists(select 1 from public.projects where institute_id=old.institute_id and old.name=any(technologies))
    or exists(select 1 from public.materials where institute_id=old.institute_id and technology=old.name) then
   raise exception 'Technology is still in use' using errcode='23503';
  end if;
  return old;
 end if;
 if old.name is distinct from new.name then
  update public.projects set technologies=array_replace(technologies,old.name,new.name) where institute_id=old.institute_id and old.name=any(technologies);
  update public.materials set technology=new.name where institute_id=old.institute_id and technology=old.name;
 end if;
 return new;
end $$;

create table public.institute_files (
 institute_id uuid not null references public.institutes(id),
 bucket text not null check(bucket in ('project-files','study-materials','project-images','avatars')),
 path text not null, size_bytes bigint not null check(size_bytes>=0),
 created_at timestamptz not null default now(), primary key(bucket,path)
);
-- Preserve existing private files without moving or changing their paths.
insert into public.institute_files(institute_id,bucket,path,size_bytes)
 select i.id,o.bucket_id,o.name,coalesce((o.metadata->>'size')::bigint,0)
 from storage.objects o cross join public.institutes i
 where o.bucket_id in ('project-files','study-materials','project-images','avatars');

create function public.enforce_institute_capacity() returns trigger
language plpgsql set search_path=public as $$ declare i public.institutes; used bigint; begin
 select * into i from public.institutes where id=new.institute_id for update;
 if not found or not i.active then raise exception 'Institute unavailable' using errcode='P0001'; end if;
 if TG_TABLE_NAME='institute_files' then
  select coalesce(sum(size_bytes),0) into used from public.institute_files where institute_id=i.id;
  if new.size_bytes>i.upload_limit_bytes or used+new.size_bytes>i.storage_limit_bytes then
   raise exception 'Institute storage or upload limit reached' using errcode='P0001';
  end if;
 else
  select count(*) into used from public.platform_ids where institute_id=i.id;
  if used>=i.student_limit then raise exception 'Institute account limit reached' using errcode='P0001'; end if;
 end if;
 return new;
end $$;
create trigger institute_file_capacity before insert on public.institute_files for each row execute function public.enforce_institute_capacity();
create trigger institute_account_capacity before insert on public.platform_ids for each row execute function public.enforce_institute_capacity();
revoke all on function public.enforce_institute_capacity() from public,anon,authenticated;
alter table public.institutes enable row level security;
alter table public.institute_files enable row level security;
revoke all on public.institutes,public.institute_files from anon,authenticated;
grant all on public.institutes,public.institute_files to service_role;

insert into public.institutes(name,active) values ('Pilot institute 2',false);
