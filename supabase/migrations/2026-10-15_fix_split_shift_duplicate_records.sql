-- 2026-10-15: FIX - turno partido se registraba en DOS registros distintos
--
-- Sintoma (jueves 2026-10-15, usuario Miguel, centro "64 Movil"):
--   registro 0cb9b95a: manana 08:09->14:03
--   registro 34d901ab: tarde  16:23->19:30   <- DUPLICADO
-- Deberia ser un unico registro con afternoon_clock_in/out_time.
-- Tambien ocurrio el 2026-10-13 y 2026-09-24.
--
-- Causa: auto_clock_clock_in, con p_shift_type='afternoon', solo comprobaba
-- si ya existia afternoon_clock_in_time (para no triplicar) pero NUNCA
-- reutilizaba el registro de la manana del mismo dia: creaba un registro
-- nuevo. La web si lo hacia bien (clock-in-out-card.tsx actualiza el
-- registro existente), por eso los dias fichados desde la app salian bien.
--
-- Fix: al llegar la tarde, si existe registro de HOY (mismo user+empresa+
-- centro) con manana cerrada (clock_out_time NOT NULL) y sin afternoon,
-- se actualiza ese registro poniendo afternoon_clock_in_time = now().
-- Solo se crea registro nuevo si no hay manana hoy (empleado que solo
-- hace la tarde).
--
-- Complemento: auto_clock_clock_out ahora cierra la tarde del registro
-- (afternoon_clock_out_time) si esta abierta, en vez de no hacer nada
-- (antes solo cerraba clock_out_time, que ya estaba puesto por la manana).

CREATE OR REPLACE FUNCTION public.auto_clock_clock_in(
  p_user_id uuid,
  p_company_id uuid,
  p_work_center_id uuid,
  p_lat double precision,
  p_lon double precision,
  p_scheduled_start text,
  p_scheduled_end text,
  p_shift_type text
)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_id uuid;
begin
  if not exists (select 1 from profiles
                 where id = p_user_id and company_id = p_company_id) then
    raise exception 'unauthorized';
  end if;

  -- 1) Ya hay registro abierto -> devolver ese id, no insertar
  select id into v_id
  from time_records
  where user_id = p_user_id and clock_out_time is null
  order by clock_in_time desc limit 1;
  if v_id is not null then return v_id; end if;

  -- 2) Turno partido: reutilizar el registro de la manana de HOY
  if p_shift_type = 'afternoon' then
    update time_records
       set afternoon_clock_in_time = now(),
           afternoon_clock_in_latitude = p_lat,
           afternoon_clock_in_longitude = p_lon
     where id = (
       select id
       from time_records
       where user_id = p_user_id
         and company_id = p_company_id
         and work_center_id = p_work_center_id
         and (clock_in_time at time zone 'Europe/Madrid')::date
             = (now() at time zone 'Europe/Madrid')::date
         and clock_out_time is not null
         and afternoon_clock_in_time is null
       order by clock_in_time desc
       limit 1
       for update
     )
     returning id into v_id;
    if v_id is not null then return v_id; end if;

    -- 2b) Guard: tarde ya registrada hoy -> no duplicar
    select id into v_id
    from time_records
    where user_id = p_user_id
      and company_id = p_company_id
      and afternoon_clock_in_time is not null
      and (clock_in_time at time zone 'Europe/Madrid')::date
          = (now() at time zone 'Europe/Madrid')::date
    order by clock_in_time desc limit 1;
    if v_id is not null then return v_id; end if;
  end if;

  -- 3) Insertar con red anti-carrera (indice unico)
  begin
    insert into time_records
      (user_id, company_id, work_center_id, clock_in_time,
       clock_in_latitude, clock_in_longitude,
       scheduled_shift_start, scheduled_shift_end, shift_type)
    values
      (p_user_id, p_company_id, p_work_center_id, now(),
       p_lat, p_lon,
       p_scheduled_start::time, p_scheduled_end::time,
       p_shift_type)
    returning id into v_id;
    return v_id;
  exception when unique_violation then
    return (select id from time_records
            where user_id = p_user_id and clock_out_time is null
            order by clock_in_time desc limit 1);
  end;
end;
$function$;

CREATE OR REPLACE FUNCTION public.auto_clock_clock_out(
  p_record_id uuid,
  p_lat double precision,
  p_lon double precision
)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- Turno partido: si la tarde esta abierta en este registro, cerrar la tarde
  update time_records
     set afternoon_clock_out_time = now(),
         afternoon_clock_out_latitude = p_lat,
         afternoon_clock_out_longitude = p_lon
   where id = p_record_id
     and clock_out_time is not null
     and afternoon_clock_in_time is not null
     and afternoon_clock_out_time is null;
  if found then return; end if;

  update time_records
     set clock_out_time = now(),
         clock_out_latitude = p_lat,
         clock_out_longitude = p_lon
   where id = p_record_id and clock_out_time is null;
end;
$function$;
