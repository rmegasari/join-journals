import { createClient } from "@supabase/supabase-js"

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""

let supabaseClient: ReturnType<typeof createClient> | null = null

function getSupabaseClient() {
  if (!supabaseUrl || !supabaseAnonKey) {
    return createClient("https://placeholder.supabase.co", "placeholder-key")
  }

  if (!supabaseClient) {
    supabaseClient = createClient(supabaseUrl, supabaseAnonKey)
  }

  return supabaseClient
}

// Export a lazy-loaded client
export const supabase = new Proxy({} as ReturnType<typeof createClient>, {
  get: (target, prop) => {
    const client = getSupabaseClient()
    return (client as any)[prop]
  },
})

// Database types
export interface Transaction {
  id?: number
  date: string
  category: string
  sub_id?: number
  description: string
  nominal: number
  account_id?: number
  destination_account_id?: number
  receipt_url?: string
  user_id?: string
  workspace_id?: string
  created_at?: string
}

export interface Platform {
  id?: number
  account: string
  type_account: string
  saldo: number
  color: string
  saving: boolean
  created_at?: string
}

export interface Debt {
  id?: number
  name: string
  total: number
  remaining: number
  interest: number
  minimum: number
  "due-date": string
  description: string
  created_at?: string
}

export interface Goal {
  id?: number
  goal: string
  target: number
  deadline: string
  description: string
  created_at?: string
}
