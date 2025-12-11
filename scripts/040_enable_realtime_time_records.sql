-- Habilita la replicación en tiempo real para la tabla de fichajes
alter publication supabase_realtime add table time_records;

-- Opcional: Habilitar también para perfiles si se usa para mostrar estado en línea
-- alter publication supabase_realtime add table profiles;
