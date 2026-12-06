import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
// A copied secret can include a second line. HTTP headers require one value.
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim().split(/\r?\n/)[0].trim()

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Missing Supabase environment variables')
}

export const supabase = createClient(supabaseUrl, supabaseKey)