-- Reset machine_id for the authenticated user's own licenses row only.
-- Run in Supabase Dashboard > SQL Editor.
-- Clients must call supabase.rpc('reset_my_machine_id'); do not allow direct UPDATE.

create or replace function public.reset_my_machine_id()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  update public.licenses
  set machine_id = null
  where user_id = auth.uid();
end;
$$;

revoke all on function public.reset_my_machine_id() from public;
grant execute on function public.reset_my_machine_id() to authenticated;
