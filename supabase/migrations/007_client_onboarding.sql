alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check(role in ('student','admin','owner'));
-- Keep historical institute references intact, but remove institute-admin privileges.
update public.profiles set role='owner' where id in (select user_id from public.platform_owners);
alter table public.institutes add column onboarding_key uuid unique;
alter table public.institutes add column plan_type text not null default 'trial' check(plan_type in ('trial','paid'));

create function public.onboard_institute(actor uuid, request jsonb) returns jsonb
language plpgsql set search_path=public as $$
declare iid uuid; invitation text; existing_email text;
begin
 if not exists(select 1 from public.platform_owners where user_id=actor) then
  raise exception 'Owner access required' using errcode='42501';
 end if;
 -- Lock retries of the same request until the first transaction finishes.
 perform pg_advisory_xact_lock(hashtextextended(request->>'request_id',0));
 select id into iid from public.institutes where onboarding_key=(request->>'request_id')::uuid;
 if iid is not null then
  select id,email into invitation,existing_email from public.platform_ids where institute_id=iid and role='admin' order by created_at limit 1;
  return jsonb_build_object('institute_id',iid,'platform_id',invitation,'email',existing_email);
 end if;
 insert into public.institutes(name,active,storage_limit_bytes,student_limit,upload_limit_bytes,subscription_expires_at,onboarding_key,plan_type)
 values(request->>'name',true,(request->>'storage_limit_bytes')::bigint,(request->>'student_limit')::int,(request->>'upload_limit_bytes')::bigint,(request->>'subscription_expires_at')::timestamptz,(request->>'request_id')::uuid,request->>'plan_type') returning id into iid;
 insert into public.categories(institute_id,name) select iid,unnest(array['Frontend','Backend','Database','Full Stack','UI/UX']);
 insert into public.technologies(institute_id,name) select iid,unnest(array['HTML','CSS','JavaScript','React','Python','Java']);
 invitation:='ADMIN-'||gen_random_uuid()::text;
 insert into public.platform_ids(id,email,institute_id,role,admin_name) values(invitation,lower(request->>'email'),iid,'admin',request->>'admin_name');
 if request->>'plan_type'='paid' then
  insert into public.institute_payments(institute_id,amount_minor,currency,paid_at,reference,recorded_by)
  values(iid,(request->>'amount_minor')::bigint,request->>'currency',(request->>'paid_at')::timestamptz,request->>'reference',actor);
 end if;
 insert into public.owner_events(actor_id,action,institute_id) values(actor,'client.onboarded',iid);
 return jsonb_build_object('institute_id',iid,'platform_id',invitation,'email',lower(request->>'email'));
end $$;
revoke all on function public.onboard_institute(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.onboard_institute(uuid,jsonb) to service_role;
