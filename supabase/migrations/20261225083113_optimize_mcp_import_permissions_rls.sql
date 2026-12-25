-- The restrictive policy already checks the JWT for every operation.
-- Require it before removing the redundant check from the ownership policy.
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'mcp_import_permissions'
      and policyname = 'First-party sessions access MCP import permissions'
      and permissive = 'RESTRICTIVE' and cmd = 'ALL'
      and 'authenticated' = any(roles)
      and qual is not null and with_check is not null
  ) then
    raise exception 'The first-party MCP import permissions policy is required';
  end if;
end $$;

alter policy "Users manage own MCP import permissions"
  on public.mcp_import_permissions
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
