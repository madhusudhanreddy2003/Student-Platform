create table public.platform_owners (
 user_id uuid primary key references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
alter table public.institutes add column subscription_expires_at timestamptz;
alter table public.platform_ids add column admin_name text;
create table public.institute_payments (
 id uuid primary key default gen_random_uuid(),
 institute_id uuid not null references public.institutes(id),
 amount_minor bigint not null check(amount_minor>0),
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 paid_at timestamptz not null,
 reference text not null check(length(reference) between 1 and 200),
 recorded_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 unique(institute_id,reference)
);
create table public.owner_events (
 id uuid primary key default gen_random_uuid(),
 actor_id uuid not null references auth.users(id),
 action text not null,
 institute_id uuid references public.institutes(id),
 created_at timestamptz not null default now()
);
do $$ declare t text; begin
 foreach t in array array['platform_owners','institute_payments','owner_events'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon,authenticated',t);
  execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;
