-- Partner invitations and couple isolation
create table if not exists public.couples (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists couple_id uuid references public.couples(id) on delete set null;

create table if not exists public.couple_invitations (
  code text primary key,
  couple_id uuid not null references public.couples(id) on delete cascade,
  inviter_id uuid not null references auth.users(id) on delete cascade,
  inviter_role text not null check (inviter_role in ('papa', 'mama')),
  expires_at timestamptz not null,
  used_at timestamptz,
  accepted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists profiles_couple_id_idx on public.profiles(couple_id);
create index if not exists couple_invitations_couple_id_idx on public.couple_invitations(couple_id);

create or replace function public.create_couple_invitation()
returns json
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_couple_id uuid;
  v_code text;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select role, couple_id
    into v_role, v_couple_id
    from public.profiles
    where id = v_user_id;

  if v_role is null then
    select coalesce((raw_user_meta_data->>'role'), 'papa')
      into v_role
      from auth.users
      where id = v_user_id;
  end if;

  v_role := lower(v_role);
  if v_role not in ('papa', 'mama') then
    raise exception 'Invalid role';
  end if;

  if v_couple_id is null then
    insert into public.couples (creator_id)
    values (v_user_id)
    returning id into v_couple_id;

    insert into public.profiles (id, role, couple_id)
    values (v_user_id, v_role, v_couple_id)
    on conflict (id) do update
      set role = excluded.role,
          couple_id = excluded.couple_id;
  else
    update public.profiles
      set role = v_role, couple_id = v_couple_id
      where id = v_user_id;
  end if;

  delete from public.couple_invitations
    where inviter_id = v_user_id and used_at is null;

  loop
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (
      select 1 from public.couple_invitations where code = v_code
    );
  end loop;

  insert into public.couple_invitations (
    code, couple_id, inviter_id, inviter_role, expires_at
  ) values (
    v_code, v_couple_id, v_user_id, v_role, now() + interval '14 days'
  );

  return json_build_object(
    'code', v_code,
    'couple_id', v_couple_id,
    'role', v_role
  );
end;
$$;

create or replace function public.accept_couple_invitation(p_code text)
returns json
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_invite record;
  v_existing_count integer;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_invite
  from public.couple_invitations
  where code = upper(trim(p_code))
    and used_at is null
    and expires_at > now();

  if v_invite is null then
    raise exception 'Invitation is invalid or expired';
  end if;

  select coalesce(p.role, au.raw_user_meta_data->>'role')
    into v_role
  from auth.users au
  left join public.profiles p on p.id = au.id
  where au.id = v_user_id;

  v_role := lower(coalesce(v_role, ''));
  if v_role not in ('papa', 'mama') then
    raise exception 'Invalid role';
  end if;

  if v_role = v_invite.inviter_role then
    raise exception 'The partner must have the opposite role';
  end if;

  select count(*) into v_existing_count
  from public.profiles
  where couple_id = v_invite.couple_id
    and role = v_role;

  if v_existing_count > 0 then
    raise exception 'This role is already assigned to the couple';
  end if;

  insert into public.profiles (id, role, couple_id)
  values (v_user_id, v_role, v_invite.couple_id)
  on conflict (id) do update
    set role = excluded.role,
        couple_id = excluded.couple_id;

  update public.couple_invitations
  set used_at = now(), accepted_by = v_user_id
  where code = v_invite.code;

  return json_build_object(
    'couple_id', v_invite.couple_id,
    'role', v_role
  );
end;
$$;

create or replace function public.get_couple_partner()
returns uuid
language sql
security definer
set search_path = public
stable
as $$
  select p.id
  from public.profiles p
  where p.couple_id = (
    select own.couple_id
    from public.profiles own
    where own.id = auth.uid()
  )
    and p.id <> auth.uid()
  limit 1;
$$;

grant execute on function public.create_couple_invitation() to authenticated;
grant execute on function public.accept_couple_invitation(text) to authenticated;
grant execute on function public.get_couple_partner() to authenticated;

alter table public.couples enable row level security;
alter table public.couple_invitations enable row level security;
