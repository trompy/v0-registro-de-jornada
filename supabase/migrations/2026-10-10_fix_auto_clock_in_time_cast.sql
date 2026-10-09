-- 2026-10-10: FIX CRITICO — auto_clock_clock_in devolvia HTTP 400 SIEMPRE
--
-- Error (PostgREST 400, codigo 42804):
--   column "scheduled_shift_start" is of type time without time zone
--        but expression is of type text
--
-- El RPC insertaba p_scheduled_start / p_scheduled_end (text) en columnas
-- de tipo time SIN cast: PostgreSQL no permite coercion implicita desde
-- una variable plpgsql de tipo text. Consecuencia: NINGUN fichaje
-- automatico nativo (Android) ha podido registrarse jamas; el servicio
-- recibia 400 en silencio y no creaba el registro.
--
-- Detectado la noche del 2026-10-10 mediante el log persistente del
-- servicio (files/logs/autoclock.log) durante una prueba controlada con
-- el centro "Casa" y una schedule_exceptions temporal.
--
-- Fix aplicado: cast explicito ::time en el INSERT.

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

  -- 2) Guard de tarde: hoy ya registr� entrada de tarde -> no duplicar
  if p_shift_type = 'afternoon' then
    select id into v_id
    from time_records
    where user_id = p_user_id
      and company_id = p_company_id
      and afternoon_clock_in_time is not null
      and clock_in_time >= (current_date at time zone 'Europe/Madrid')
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
       p_scheduled_start::time, p_scheduled_end::time,   -- FIX: cast explicito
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
