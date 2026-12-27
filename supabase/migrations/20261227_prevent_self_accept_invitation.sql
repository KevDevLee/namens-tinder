-- Prevent a user from accepting their own partner invitation.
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

  if v_invite.inviter_id = v_user_id then
    raise exception 'You cannot accept your own invitation';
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

grant execute on function public.accept_couple_invitation(text) to authenticated;
