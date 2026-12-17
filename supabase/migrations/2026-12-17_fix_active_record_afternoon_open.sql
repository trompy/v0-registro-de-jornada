-- 2026-12-17: FIX - auto_clock_active_record no ve la tarde abierta en turno partido
--
-- Sintoma (jueves 2026-12-17, usuario Miguel, centro "Carril de los Moriscos, 64 Movil"):
--   manana 07:50 -> 14:13 (cerrada), tarde 17:51 (abierta hasta el cron 19:30).
--   Como clock_out_time NO es null, el RPC devolvia null aunque la tarde
--   estuviera abierta. La APK creia que nadie estaba fichado y reintentaba
--   la entrada cada vez que expiraba el gate de 5 min:
--     11 notificaciones "Fichaje de Entrada Automatico" (17:58 .. 19:24)
--   sin crear registros duplicados (el guard 2b del propio RPC lo impedia).
--   Efecto secundario: handleClockOut nunca se ejecutaba por la tarde,
--   asi que el cierre automatico por distancia/hora no existia en la tarde
--   (solo cerraba el cron de las 19:30).
--
-- Fix: considerar "registro activo" tambien cuando la tarde esta abierta
--   (afternoon_clock_in_time NOT NULL AND afternoon_clock_out_time IS NULL).
--
-- Seguridad verificada:
--   - Mientras ahora este dentro de un tramo, effectiveShouldClockOutNow
--     devuelve false -> no cierra la tarde prematuramente (16:30-19:30).
--   - Entre el cierre de manana y la entrada de tarde la funcion sigue
--     devolviendo null -> la APK puede fichar la tarde.
--   - El cron auto_clock_close_stale_records (cada 10 min) cierra tardes
--     abiertas a las 20:00, por lo que un registro huerfano de ayer no
--     bloquea la manana siguiente.

CREATE OR REPLACE FUNCTION public.auto_clock_active_record(p_user_id uuid)
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path = 'public'
AS $function$
  select to_json(tr) from time_records tr
  where tr.user_id = p_user_id
    and (tr.clock_out_time is null
         or (tr.afternoon_clock_in_time is not null
             and tr.afternoon_clock_out_time is null))
  order by tr.clock_in_time desc limit 1;
$function$;
