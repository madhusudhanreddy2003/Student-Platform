-- Only platform operators may provision an institute administrator invitation.
-- The public registration payload never chooses its own role.
alter table public.platform_ids add column role text not null default 'student'
 check(role in ('student','admin'));
