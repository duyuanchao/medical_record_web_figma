import { createClient } from '@supabase/supabase-js'
import { projectId, publicAnonKey } from './info'

// Create singleton Supabase client
let supabaseClient: ReturnType<typeof createClient> | null = null

export const getSupabaseClient = () => {
  if (!supabaseClient) {
    supabaseClient = createClient(
      `https://${projectId}.supabase.co`,
      publicAnonKey
    )
  }
  return supabaseClient
}

// Export the client directly for convenience
export const supabase = getSupabaseClient()