-- Read-only snapshot of the live database's security setup.
-- Run in Supabase Dashboard → SQL Editor, then copy the single result cell.
-- Changes nothing.

select jsonb_pretty(jsonb_build_object(
  'functions', (
    select jsonb_agg(jsonb_build_object(
      'name', p.proname,
      'security_definer', p.prosecdef,
      'executable_by_anon', has_function_privilege('anon', p.oid, 'execute'),
      'executable_by_authenticated', has_function_privilege('authenticated', p.oid, 'execute'),
      'definition', pg_get_functiondef(p.oid)
    ) order by p.proname)
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
  ),
  'policies', (
    select jsonb_agg(jsonb_build_object(
      'table', tablename,
      'name', policyname,
      'cmd', cmd,
      'roles', roles,
      'using', qual,
      'with_check', with_check
    ) order by tablename, policyname)
    from pg_policies
    where schemaname = 'public'
  ),
  'rls_disabled_tables', (
    select jsonb_agg(c.relname)
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
  ),
  'foreign_keys', (
    select jsonb_agg(jsonb_build_object(
      'table', conrelid::regclass::text,
      'definition', pg_get_constraintdef(oid)
    ) order by conrelid::regclass::text)
    from pg_constraint
    where contype = 'f' and connamespace = 'public'::regnamespace
  ),
  'triggers', (
    select jsonb_agg(jsonb_build_object(
      'table', event_object_schema || '.' || event_object_table,
      'name', trigger_name,
      'action', action_statement
    ))
    from information_schema.triggers
    where trigger_schema in ('public', 'auth')
  )
)) as snapshot;
