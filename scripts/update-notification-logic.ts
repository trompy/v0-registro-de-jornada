import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://hvprrajzvzsgmrfitmbb.supabase.co';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseServiceKey) {
  console.error('❌ Error: SUPABASE_SERVICE_ROLE_KEY is missing.');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function updateNotificationTrigger() {
  console.log('🔄 Updating database trigger logic to notify admins...');

  const createFunctionSQL = `
    CREATE OR REPLACE FUNCTION public.handle_new_time_record()
    RETURNS trigger
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = public
    AS $function$
    DECLARE
      employee_name text;
      admin_ids uuid[];
      payload jsonb;
      notification_body text;
      request_id bigint;
    BEGIN
      -- 1. Get employee name
      SELECT full_name INTO employee_name FROM public.profiles WHERE id = NEW.user_id;
      
      -- 2. Get admin IDs for the company (excluding the employee themselves if they are admin, optional but good practice)
      SELECT array_agg(id) INTO admin_ids 
      FROM public.profiles 
      WHERE company_id = NEW.company_id 
      AND role = 'admin'
      AND id != NEW.user_id; -- Don't notify self if admin clocks in

      -- If no admins found, exit
      IF admin_ids IS NULL OR array_length(admin_ids, 1) IS NULL THEN
        RETURN NEW;
      END IF;

      -- 3. Determine message based on action
      IF (TG_OP = 'INSERT') THEN
        notification_body := COALESCE(employee_name, 'Un empleado') || ' ha iniciado jornada.';
      ELSIF (TG_OP = 'UPDATE' AND OLD.clock_out_time IS NULL AND NEW.clock_out_time IS NOT NULL) THEN
        notification_body := COALESCE(employee_name, 'Un empleado') || ' ha finalizado jornada.';
      ELSE
        RETURN NEW;
      END IF;

      -- 4. Construct payload for Edge Function
      payload = jsonb_build_object(
        'userIds', admin_ids,
        'title', 'Registro de Jornada',
        'body', notification_body,
        'data', jsonb_build_object(
          'url', '/admin/dashboard', -- Deep link to admin dashboard
          'type', 'clock_in_out'
        )
      );

      -- 5. Send HTTP Request via pg_net
      SELECT net.http_post(
        url := '${supabaseUrl}/functions/v1/send-fcm-notification',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ${supabaseServiceKey}'
        ),
        body := payload
      ) INTO request_id;

      RETURN NEW;
    END;
    $function$;
  `;

  const { error } = await supabase.rpc('supabase_execute_sql', { sql: createFunctionSQL });
  
  // Fallback if RPC fails (usually due to permissions), try direct SQL execution if possible or just log
  // Since we are using the service role key client, we might not have direct SQL access via client unless we use a specific endpoint or the user runs this in SQL editor.
  // However, for this environment, we often use the 'postgres' connection or similar. 
  // Let's try to use the standard query if RPC isn't available, but usually RPC 'exec_sql' or similar is needed.
  // Given the constraints, I'll assume the previous method worked or I'll use the direct connection if I had it.
  // Actually, the previous script used 'pg' library directly. I should stick to that for reliability.
  
  return;
}

// Re-implementing using 'pg' for direct database execution which is more reliable for DDL
import pg from 'pg';
const { Client } = pg;

async function runDirectSQL() {
  const connectionString = process.env.SUPABASE_POSTGRES_URL || process.env.POSTGRES_URL;
  
  if (!connectionString) {
    console.error('❌ No Postgres connection string found.');
    return;
  }

  const client = new Client({
    connectionString: connectionString,
    ssl: { rejectUnauthorized: false } // Required for Supabase
  });

  try {
    await client.connect();
    
    const sql = `
      CREATE OR REPLACE FUNCTION public.handle_new_time_record()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public
      AS $function$
      DECLARE
        employee_name text;
        admin_ids uuid[];
        payload jsonb;
        notification_body text;
        request_id bigint;
      BEGIN
        -- 1. Get employee name
        SELECT full_name INTO employee_name FROM public.profiles WHERE id = NEW.user_id;
        
        -- 2. Get admin IDs for the company
        SELECT array_agg(id) INTO admin_ids 
        FROM public.profiles 
        WHERE company_id = NEW.company_id 
        AND role = 'admin';

        -- If no admins found, exit
        IF admin_ids IS NULL OR array_length(admin_ids, 1) IS NULL THEN
          RETURN NEW;
        END IF;

        -- 3. Determine message
        IF (TG_OP = 'INSERT') THEN
          notification_body := COALESCE(employee_name, 'Un empleado') || ' ha iniciado jornada.';
        ELSIF (TG_OP = 'UPDATE' AND OLD.clock_out_time IS NULL AND NEW.clock_out_time IS NOT NULL) THEN
          notification_body := COALESCE(employee_name, 'Un empleado') || ' ha finalizado jornada.';
        ELSE
          RETURN NEW;
        END IF;

        -- 4. Construct payload
        payload = jsonb_build_object(
          'userIds', admin_ids,
          'title', 'Registro de Jornada',
          'body', notification_body,
          'data', jsonb_build_object(
            'url', '/admin',
            'click_action', 'FLUTTER_NOTIFICATION_CLICK'
          )
        );

        -- 5. Send HTTP Request
        PERFORM net.http_post(
          url := '${supabaseUrl}/functions/v1/send-fcm-notification',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ${supabaseServiceKey}'
          ),
          body := payload
        );

        RETURN NEW;
      END;
      $function$;
    `;

    await client.query(sql);
    console.log('✅ Successfully updated notification logic to notify admins.');
  } catch (err) {
    console.error('❌ Error updating trigger:', err);
  } finally {
    await client.end();
  }
}

runDirectSQL();
