-- The Assessment Engine now also returns the five parts of every single practice
-- test, for the week and month charts. Only its version in the registry changes.
update public.engine_registry set version = '1.6.0', manifest = manifest || jsonb_build_object('version', '1.6.0')
 where engine_id = 'assessment' and base_url = 'self:/assessment' and version = '1.5.0';
