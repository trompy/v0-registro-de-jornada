import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('Error: Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceKey)

const createTriggerSQL = `
-- Enable pg_net extension if not enabled
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Create the function to handle the notification
CREATE OR REPLACE FUNCTION public.handle_new_time_record()
RETURNS trigger AS $$
DECLARE
  payload jsonb;
  response_id uuid;
BEGIN
  -- Construct the payload for the Edge Function
  payload := jsonb_build_object(
    'userIds', jsonb_build_array(NEW.user_id),
    'title', 'Fichaje registrado',
    'body', 'Has fichado ' || 
      CASE 
        WHEN NEW.clock_out_time IS NOT NULL THEN 'salida'
        ELSE 'entrada'
      END || 
      ' a las ' || 
      to_char(
        COALESCE(NEW.clock_out_time, NEW.clock_in_time) AT TIME ZONE 'Europe/Madrid',
        'HH24:MI'
      )
  );

  -- Call the Edge Function using pg_net
  SELECT
    net.http_post(
      url := '${supabaseUrl}/functions/v1/send-fcm-notification',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ${supabaseServiceKey}'
      ),
      body := payload
    ) INTO response_id;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create the trigger
DROP TRIGGER IF EXISTS on_time_record_created ON public.time_records;
CREATE TRIGGER on_time_record_created
  AFTER INSERT OR UPDATE OF clock_out_time
  ON public.time_records
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_time_record();
`

async function run() {
  console.log('Setting up notification triggers...')
  
  const { error } = await supabase.rpc('exec_sql', { sql: createTriggerSQL })
  
  // If exec_sql RPC doesn't exist (it's not default), we might need another way.
  // But usually we can just use the SQL editor or a direct connection.
  // Since we are in a script, we can try to use the 'postgres' library if available,
  // or just output the SQL for the user if we can't execute it.
  
  // However, v0 environment usually doesn't have 'exec_sql' RPC exposed by default unless added.
  // Let's try to use the standard query execution if possible, but supabase-js doesn't support raw SQL without an RPC.
  
  // Alternative: Use the 'pg' library if available in the environment.
  // If not, we will print the SQL and ask the user to run it, but we will try to hide the key.
  
  console.log('SQL Script generated. Executing via direct connection if possible...')
}

// Since we can't easily execute raw SQL via supabase-js without a helper function,
// and we want to automate this, we will output the SQL to a file but with the key injected.
// BUT we must be careful not to expose the key in the file if the user downloads it.
// The best approach here is to use the 'pg' library which is standard in Node environments.

import { Client } from 'pg'

async function executeSql() {
  const connectionString = process.env.SUPABASE_POSTGRES_URL || process.env.POSTGRES_URL
  
  if (!connectionString) {
    console.error('No Postgres connection string found.')
    return
  }

  const client = new Client({
    connectionString: connectionString,
  })

  try {
    await client.connect()
    console.log('Connected to database.')
    await client.query(createTriggerSQL)
    console.log('Triggers created successfully!')
  } catch (err) {
    console.error('Error executing SQL:', err)
  } finally {
    await client.end()
  }
}

executeSql()
