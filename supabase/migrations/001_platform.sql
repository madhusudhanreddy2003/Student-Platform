-- Run once in the Supabase SQL editor. All browser data access goes through
-- authenticated Next.js endpoints; service_role is server-only.
create extension if not exists pgcrypto;
create table public.platform_ids (id text primary key, email text not null unique check(email=lower(email)), claimed_by uuid unique references auth.users(id) on delete set null, created_at timestamptz not null default now());
create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, name text not null, email text not null unique, phone text not null default '', platform_id text not null unique references public.platform_ids(id), role text not null default 'student' check(role in ('student','admin')), status text not null default 'pending' check(status in ('pending','active','inactive')), photo_path text, created_at timestamptz not null default now());
create table public.categories (name text primary key);
create table public.technologies (name text primary key);
insert into public.categories values ('Frontend'),('Backend'),('Database'),('Full Stack'),('UI/UX');
insert into public.technologies values ('HTML'),('CSS'),('JavaScript'),('React'),('Next.js'),('TypeScript'),('Node.js'),('PostgreSQL'),('Python'),('Java'),('WordPress'),('Figma');
create table public.projects (id uuid primary key default gen_random_uuid(), title text not null, summary text not null default '', category text not null references public.categories(name) on update cascade, technologies text[] not null default '{}', problem text not null default '', introduction text not null default '', requirements text not null default '', architecture text not null default '', file_path text, image_paths text[] not null default '{}', published boolean not null default false, created_at timestamptz not null default now());
create table public.materials (id uuid primary key default gen_random_uuid(), title text not null, description text not null default '', technology text not null default '', format text not null default 'PDF', file_path text, published boolean not null default false, created_at timestamptz not null default now());
create table public.banners (id uuid primary key default gen_random_uuid(), title text not null, body text not null default '', html text not null default '', kind text not null check(kind in ('banner','announcement','popup')), published boolean not null default false, starts_at timestamptz, ends_at timestamptz, created_at timestamptz not null default now(), check(ends_at is null or starts_at is null or ends_at > starts_at));
create table public.favorites (user_id uuid not null references public.profiles(id) on delete cascade, item_id uuid not null, kind text not null check(kind in ('project','material')), primary key(user_id,item_id,kind));
create table public.sessions (token_hash text primary key, user_id uuid not null references public.profiles(id) on delete cascade, expires_at timestamptz not null, created_at timestamptz not null default now());
create table public.otp_challenges (id uuid primary key, user_id uuid not null references public.profiles(id) on delete cascade, purpose text not null check(purpose in ('signup','login','download')), item_id uuid, code_hash text not null, attempts integer not null default 0, expires_at timestamptz not null, consumed boolean not null default false, created_at timestamptz not null default now(), check((purpose='download')=(item_id is not null)));
create table public.events (id uuid primary key default gen_random_uuid(), user_id uuid references public.profiles(id) on delete set null, action text not null, severity text not null default 'info', message text not null default '', created_at timestamptz not null default now());
create table public.rate_limits (key text primary key, count integer not null, resets_at timestamptz not null);
create index on public.otp_challenges(user_id,created_at);
create index on public.events(created_at desc);
create index on public.sessions(expires_at);
create index on public.projects(category,published);

-- Lock and consume in one transaction: concurrent requests cannot reuse an OTP.
create function public.consume_otp(challenge uuid, digest text, expected_purpose text, expected_user uuid default null) returns uuid language plpgsql security definer set search_path=public as $$
declare c public.otp_challenges;
begin
 select * into c from public.otp_challenges where id=challenge for update;
 if not found or c.consumed or c.expires_at<=now() or c.attempts>=5 or c.purpose<>expected_purpose or (expected_user is not null and c.user_id<>expected_user) then return null; end if;
 update public.otp_challenges set attempts=attempts+1 where id=challenge;
 if c.code_hash<>digest then return null; end if;
 update public.otp_challenges set consumed=true where id=challenge;
 return c.user_id;
end; $$;
create function public.take_rate_limit(bucket text, maximum integer, window_seconds integer) returns boolean language plpgsql security definer set search_path=public as $$
declare n integer;
begin
 insert into public.rate_limits(key,count,resets_at) values(bucket,1,now()+make_interval(secs=>window_seconds))
 on conflict(key) do update set count=case when rate_limits.resets_at<=now() then 1 else rate_limits.count+1 end, resets_at=case when rate_limits.resets_at<=now() then now()+make_interval(secs=>window_seconds) else rate_limits.resets_at end returning count into n;
 return n<=maximum;
end; $$;
revoke execute on function public.consume_otp(uuid,text,text,uuid) from public,anon,authenticated;
revoke execute on function public.take_rate_limit(text,integer,integer) from public,anon,authenticated;
grant execute on function public.consume_otp(uuid,text,text,uuid),public.take_rate_limit(text,integer,integer) to service_role;

-- Default deny for all anon/authenticated access, including direct REST calls.
do $$ declare t text; begin foreach t in array array['platform_ids','profiles','categories','technologies','projects','materials','banners','favorites','sessions','otp_challenges','events','rate_limits'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon, authenticated',t);
 execute format('grant all on public.%I to service_role',t);
end loop; end $$;

insert into storage.buckets(id,name,public,file_size_limit) values ('project-files','project-files',false,52428800),('study-materials','study-materials',false,20971520),('project-images','project-images',false,5242880),('avatars','avatars',false,2097152);
-- No public storage policies. Authorized server routes issue short-lived URLs.
