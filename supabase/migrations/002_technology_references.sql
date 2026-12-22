-- Keep technology labels consistent in the same transaction as an admin rename.
create function public.sync_technology_references() returns trigger
language plpgsql set search_path=public as $$
begin
 if TG_OP='DELETE' then
  if exists(select 1 from public.projects where old.name=any(technologies))
     or exists(select 1 from public.materials where technology=old.name) then
   raise exception 'Technology is still in use' using errcode='23503';
  end if;
  return old;
 end if;
 if old.name is distinct from new.name then
  update public.projects set technologies=array_replace(technologies,old.name,new.name)
   where old.name=any(technologies);
  update public.materials set technology=new.name where technology=old.name;
 end if;
 return new;
end; $$;
revoke all on function public.sync_technology_references() from public,anon,authenticated;
create trigger technology_references before update of name or delete on public.technologies
 for each row execute function public.sync_technology_references();
