create schema if not exists work_private;
revoke all on schema work_private from public, anon, authenticated;

create table work_private.accounts (
 user_id uuid primary key references auth.users(id) on delete cascade,
 approved boolean not null default false,
 administrator boolean not null default false,
 banned boolean not null default false,
 ban_until timestamptz,
 updated_at timestamptz not null default now(),
 check (banned or ban_until is null)
);
create table work_private.bootstrap (
 email text primary key,
 consumed boolean not null default false
);
create table work_private.audit (
 id bigint generated always as identity primary key,
 actor uuid,
 target uuid not null,
 action text not null,
 at timestamptz not null default now()
);
alter table work_private.accounts enable row level security;
alter table work_private.bootstrap enable row level security;
alter table work_private.audit enable row level security;
revoke all on all tables in schema work_private from public, anon, authenticated;

create function work_private.sync_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare promoted text;
begin
 insert into work_private.accounts(user_id) values (new.id) on conflict do nothing;
 if new.email_confirmed_at is not null and new.email is not null then
  update work_private.bootstrap set consumed = true
   where email = lower(new.email) and not consumed returning email into promoted;
  if promoted is not null then
   update work_private.accounts set approved=true, administrator=true, updated_at=now() where user_id=new.id;
   insert into work_private.audit(actor,target,action) values (null,new.id,'bootstrap');
  end if;
 end if;
 return new;
end $$;
revoke all on function work_private.sync_user() from public, anon, authenticated;
create trigger work_auth_sync after insert or update of email, email_confirmed_at on auth.users
 for each row execute function work_private.sync_user();

create function work_private.session_valid() returns boolean
language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists (
  select 1 from auth.sessions s where s.user_id=auth.uid()
   and s.id::text=(auth.jwt()->>'session_id')
 );
$$;
create function work_private.allowed(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists (select 1 from work_private.accounts a join auth.users u on u.id=a.user_id
  where a.user_id=uid and a.approved and u.email_confirmed_at is not null
   and (not a.banned or (a.ban_until is not null and a.ban_until<=now())));
$$;
revoke all on function work_private.session_valid(), work_private.allowed(uuid) from public, anon, authenticated;

create function public.work_access_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a work_private.accounts;
begin
 if not work_private.session_valid() then raise exception 'Session expired' using errcode='42501'; end if;
 select * into a from work_private.accounts where user_id=auth.uid();
 return jsonb_build_object('allowed',work_private.allowed(auth.uid()),
  'administrator',coalesce(a.administrator and work_private.allowed(auth.uid()),false),
  'approved',coalesce(a.approved,false),
  'banned',coalesce(a.banned and (a.ban_until is null or a.ban_until>now()),false),
  'ban_until',a.ban_until);
end $$;

create function work_private.require_admin() returns void
language plpgsql security definer set search_path = '' as $$
begin
 if not work_private.session_valid() or not work_private.allowed(auth.uid())
  or not exists(select 1 from work_private.accounts where user_id=auth.uid() and administrator)
 then raise exception 'Administrator access required' using errcode='42501'; end if;
end $$;
revoke all on function work_private.require_admin() from public, anon, authenticated;

create function public.work_admin_users() returns table
 (user_id uuid,email text,registered_at timestamptz,approved boolean,administrator boolean,banned boolean,ban_until timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
 perform work_private.require_admin();
 return query select a.user_id,u.email::text,u.created_at,a.approved,a.administrator,
  (a.banned and (a.ban_until is null or a.ban_until>now())),a.ban_until
  from work_private.accounts a join auth.users u on u.id=a.user_id order by u.created_at desc;
end $$;

create function public.work_admin_update(target_id uuid, action_name text, until_time timestamptz default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
 perform pg_advisory_xact_lock(725091344);
 perform work_private.require_admin();
 if target_id=auth.uid() then raise exception 'Administrators cannot change their own access'; end if;
 if not exists(select 1 from work_private.accounts where user_id=target_id) then raise exception 'Account not found'; end if;
 if action_name='approve' then
  update work_private.accounts set approved=true,updated_at=now() where user_id=target_id;
 elsif action_name='ban' then
  if until_time is not null and until_time<=now() then raise exception 'Ban expiry must be in the future'; end if;
  update work_private.accounts set banned=true,ban_until=until_time,updated_at=now() where user_id=target_id;
 elsif action_name='unban' then
  update work_private.accounts set banned=false,ban_until=null,updated_at=now() where user_id=target_id;
 else raise exception 'Invalid action'; end if;
 insert into work_private.audit(actor,target,action) values(auth.uid(),target_id,action_name);
end $$;
revoke all on function public.work_access_status(), public.work_admin_users(),
 public.work_admin_update(uuid,text,timestamptz) from public, anon;
grant execute on function public.work_access_status(), public.work_admin_users(),
 public.work_admin_update(uuid,text,timestamptz) to authenticated;
