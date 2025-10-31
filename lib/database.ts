import { supabase, type Transaction, type Platform, type Debt, type Goal, type Category } from "./supabase"

export class DatabaseService {
  private static async resolveWorkspaceContext(userId: string): Promise<{
    isJoinMode: boolean
    workspaceIds: string[]
    members: Array<{ workspace_id: string; user_id: string; role: string; display_name?: string }>
  }> {
    try {
      const { data: memberships, error: membershipsError } = await supabase
        .from("workspace_members")
        .select("workspace_id")
        .eq("user_id", userId)

      if (membershipsError) {
        console.warn("[DatabaseService] resolveWorkspaceContext memberships error:", membershipsError)
        return { isJoinMode: false, workspaceIds: [], members: [] }
      }

      const workspaceIds = (memberships || [])
        .map((membership: any) => membership.workspace_id)
        .filter(Boolean) as string[]

      if (workspaceIds.length === 0) {
        return { isJoinMode: false, workspaceIds: [], members: [] }
      }

      const { data: allMembers, error: membersError } = await supabase
        .from("workspace_members")
        .select("workspace_id, user_id, role, display_name")
        .in("workspace_id", workspaceIds)

      if (membersError) {
        console.warn("[DatabaseService] resolveWorkspaceContext members error:", membersError)
        return { isJoinMode: workspaceIds.length > 1, workspaceIds, members: [] }
      }

      const members = (allMembers || []).map((member: any) => ({
        workspace_id: member.workspace_id,
        user_id: member.user_id,
        role: member.role,
        display_name: member.display_name,
      }))

      const hasOtherMembers = members.some((member) => member.user_id !== userId)
      const isJoinMode = hasOtherMembers || workspaceIds.length > 1

      return { isJoinMode, workspaceIds, members }
    } catch (error) {
      console.error("[DatabaseService] resolveWorkspaceContext exception:", error)
      return { isJoinMode: false, workspaceIds: [], members: [] }
    }
  }

  // --- Transactions ---
  static async getTransactions(userId?: string): Promise<Transaction[]> {
    try {
      if (!userId) {
        const { data, error } = await supabase.from("transactions").select("*").order("date", { ascending: false })
        if (error) {
          console.error("Error fetching transactions:", error)
          return []
        }
        return data || []
      }

      const { isJoinMode, workspaceIds } = await this.resolveWorkspaceContext(userId)

      let data
      let error

      if (isJoinMode && workspaceIds.length > 0) {
        ;({ data, error } = await supabase
          .from("transactions")
          .select("*")
          .in("workspace_id", workspaceIds)
          .order("date", { ascending: false }))
      } else {
        ;({ data, error } = await supabase
          .from("transactions")
          .select("*")
          .eq("user_id", userId)
          .order("date", { ascending: false }))
      }

      if (error) {
        console.error("Error fetching transactions:", error)
        return []
      }

      return data || []
    } catch (error) {
      console.error("Error fetching transactions:", error)
      return []
    }
  }

  static async getTransactionsWithRole(userId?: string): Promise<any[]> {
    try {
      if (!userId) {
        return []
      }

      const { isJoinMode, workspaceIds, members } = await this.resolveWorkspaceContext(userId)

      if (!isJoinMode || workspaceIds.length === 0) {
        // Jika user tidak ada di workspace, kembalikan transaksi user saja tanpa role
        const { data: transactions, error } = await supabase
          .from("transactions")
          .select("*")
          .eq("user_id", userId)
          .order("date", { ascending: false })

        if (error) {
          console.error("Error fetching transactions:", error)
          return []
        }

        return (transactions || []).map((tx: any) => ({
          ...tx,
          role: "me",
        }))
      }

      // Step 2: Ambil transaksi di workspace yang sama untuk semua member join
      const { data: transactions, error: txError } = await supabase
        .from("transactions")
        .select(`*`)
        .in("workspace_id", workspaceIds)
        .order("date", { ascending: false })

      if (txError) {
        console.error("Error fetching transactions with role:", txError)
        return []
      }

      // Step 3: Map hasil query dan ambil role dari workspace_members
      return (transactions || []).map((tx: any) => ({
        id: tx.id,
        date: tx.date,
        description: tx.description,
        category: tx.category,
        "sub-category": tx["sub-category"],
        nominal: tx.nominal,
        account: tx.account,
        destination_account: tx.destination_account,
        receipt_url: tx.receipt_url,
        struck: tx.struck || false,
        user_id: tx.user_id,
        workspace_id: tx.workspace_id,
        role: tx.user_id === userId ? "me" : "partner",
      }))
    } catch (error) {
      console.error("Error in getTransactionsWithRole:", error)
      return []
    }
  }

  static async addTransaction(
    transaction: Omit<Transaction, "id" | "created_at">,
    userId?: string,
  ): Promise<Transaction | null> {
    let transactionData: any = { ...transaction }

    if (userId) {
      transactionData.user_id = userId

      try {
        const { workspaceIds } = await this.resolveWorkspaceContext(userId)
        if (!transactionData.workspace_id && workspaceIds.length > 0) {
          transactionData.workspace_id = workspaceIds[0]
        }
      } catch (error) {
        console.warn("[DatabaseService] addTransaction workspace resolve failed, using user only:", error)
      }
    }

    const { data, error } = await supabase.from("transactions").insert([transactionData]).select().single()

    if (error) {
      console.error("Error adding transaction:", error)
      return null
    }

    return data
  }

  static async updateTransaction(
    id: number,
    transaction: Partial<Transaction>,
    userId?: string,
  ): Promise<Transaction | null> {
    let query = supabase.from("transactions").update(transaction).eq("id", id)
    if (userId) query = query.eq("user_id", userId)

    const { data, error } = await query.select().single()
    if (error) {
      console.error("Error updating transaction:", error)
      return null
    }

    return data
  }

  static async deleteTransaction(id: number, userId?: string): Promise<boolean> {
    let query = supabase.from("transactions").delete().eq("id", id)
    if (userId) query = query.eq("user_id", userId)

    const { error } = await query
    if (error) {
      console.error("Error deleting transaction:", error)
      return false
    }
    return true
  }

  // --- Platforms ---
  static async getPlatforms(userId?: string): Promise<Platform[]> {
    let query = supabase.from("platforms").select("*").order("account")
    if (userId) query = query.eq("user_id", userId)

    const { data, error } = await query
    if (error) {
      console.error("Error fetching platforms:", error)
      return []
    }
    return data || []
  }

  static async addPlatform(platform: Omit<Platform, "id" | "created_at">, userId?: string): Promise<Platform | null> {
    const platformData = userId ? { ...platform, user_id: userId } : platform
    const { data, error } = await supabase.from("platforms").insert([platformData]).select().single()

    if (error) {
      console.error("Error adding platform:", error)
      return null
    }
    return data
  }

  static async updatePlatform(id: number, platform: Partial<Platform>, userId?: string): Promise<Platform | null> {
    let query = supabase.from("platforms").update(platform).eq("id", id)
    if (userId) query = query.eq("user_id", userId)

    const { data, error } = await query.select().single()
    if (error) {
      console.error("Error updating platform:", error)
      return null
    }
    return data
  }

  static async deletePlatform(id: number, userId?: string): Promise<boolean> {
    let query = supabase.from("platforms").delete().eq("id", id)
    if (userId) query = query.eq("user_id", userId)

    const { error } = await query
    if (error) {
      console.error("Error deleting platform:", error)
      return false
    }
    return true
  }

  // --- Debts ---
  static async getDebts(userId?: string): Promise<Debt[]> {
    let query = supabase.from("debts").select("*").order("id")
    if (userId) query = query.eq("user_id", userId)

    const { data, error } = await query
    if (error) {
      console.error("Error fetching platforms:", error)
      return []
    }
    return data || []
  }

  static async addDebt(debt: Omit<Debt, "id" | "created_at">, userId?: string): Promise<Debt | null> {
    const debtData = userId ? { ...debt, user_id: userId } : debt
    const { data, error } = await supabase.from("debts").insert([debtData]).select().single()

    if (error) {
      console.error("Error adding debt:", error)
      return null
    }
    return data
  }

  static async updateDebt(id: number, debt: Partial<Debt>, userId?: string): Promise<Debt | null> {
    let query = supabase.from("debts").update(debt).eq("id", id)
    if (userId) query = query.eq("user_id", userId)

    const { data, error } = await query.select().single()
    if (error) {
      console.error("Error updating debt:", error)
      return null
    }
    return data
  }

  static async deleteDebt(id: number, userId?: string): Promise<boolean> {
    let query = supabase.from("debts").delete().eq("id", id)
    if (userId) query = query.eq("user_id", userId)

    const { error } = await query
    if (error) {
      console.error("Error deleting debt:", error)
      return false
    }
    return true
  }

  // --- Goals ---
  static async getGoals(userId?: string): Promise<Goal[]> {
    let query = supabase.from("goals").select("*").order("deadline")
    if (userId) query = query.eq("user_id", userId)

    const { data, error } = await query
    if (error) {
      console.error("Error fetching goals:", error)
      return []
    }
    return data || []
  }

  static async addGoal(goal: Omit<Goal, "id" | "created_at">, userId?: string): Promise<Goal | null> {
    const goalData = userId ? { ...goal, user_id: userId } : goal
    const { data, error } = await supabase.from("goals").insert([goalData]).select().single()

    if (error) {
      console.error("Error adding goal:", error)
      return null
    }
    return data
  }

  static async updateGoal(id: number, goal: Partial<Goal>, userId?: string): Promise<Goal | null> {
    let query = supabase.from("goals").update(goal).eq("id", id)
    if (userId) query = query.eq("user_id", userId)

    const { data, error } = await query.select().single()
    if (error) {
      console.error("Error updating goal:", error)
      return null
    }
    return data
  }

  static async deleteGoal(id: number, userId?: string): Promise<boolean> {
    let query = supabase.from("goals").delete().eq("id", id)
    if (userId) query = query.eq("user_id", userId)

    const { error } = await query
    if (error) {
      console.error("Error deleting goal:", error)
      return false
    }
    return true
  }

  // --- Categories ---
  static async getCategories(userId: string) {
    const { data, error } = await supabase
      .from("categories")
      .select("*")
      .eq("user_id", userId)
      .order("category", { ascending: true }) // Urutkan dulu berdasarkan Kategori (Pemasukan/Pengeluaran)
      .order("budget", { ascending: false }) // Lalu urutkan berdasarkan budget descending

    if (error) {
      console.error("Error fetching categories:", error.message, error.details)
      return []
    }

    // Jika user baru dan belum punya category → kembalikan default
    if (!data || data.length === 0) {
      return [
        // {
        //   id: -1, // Gunakan number (misal: -1) untuk menandakan ini item sementara
        //   user_id: userId,
        //   category: "", // Tambahkan properti 'category'
        //   sub_category: "",    // Ganti 'name' menjadi 'sub_category'
        //   budget: 0,               // Tambahkan properti 'budget'
        //   created_at: new Date().toISOString()
        // }
      ]
    }

    return data
  }

  static async addSubCategory(
    data: { sub_category: string; budget?: number; type: "income" | "expense" },
    userId: string,
  ): Promise<Category | null> {
    const category = data.type === "income" ? "Pemasukan" : "Pengeluaran"

    const payload = {
      user_id: userId,
      category,
      sub_category: data.sub_category,
      budget: data.budget ?? 0,
    }

    console.log("Mencoba memasukkan payload:", payload)

    const { data: newCategory, error } = await supabase.from("categories").insert([payload]).select().single()

    if (error) {
      console.error("Error adding sub-category (object):", error)
      console.error("Payload yang gagal:", payload)
      alert("Gagal menambahkan kategori: " + error.message)
      return null
    }

    return newCategory
  }

  static async updateSubCategory(
    id: number,
    updates: { sub_category?: string; budget?: number },
    userId: string,
  ): Promise<Category | null> {
    const { data, error } = await supabase
      .from("categories")
      .update(updates)
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .single()

    if (error) {
      console.error("Error updating sub-category:", error)
      return null
    }
    return data
  }

  static async deleteSubCategory(id: number, userId: string): Promise<boolean> {
    const { error } = await supabase.from("categories").delete().eq("id", id).eq("user_id", userId)

    if (error) {
      console.error("Error deleting sub-category:", error)
      return false
    }
    return true
  }

  // --- Transactions ---
  static async getAllTransactions(userId: string): Promise<any[]> {
    try {
      // Cari apakah user tergabung dalam workspace; jika ya, ambil semua user_id member
      // Agar tidak membuat dependency siklik, lakukan query ringan langsung ke workspace_members
      let memberIds: string[] = [userId]
      try {
        const { data: membership, error: memErr } = await supabase
          .from("workspace_members")
          .select("workspace_id")
          .eq("user_id", userId)
          .limit(1)
          .maybeSingle()
        if (!memErr && membership?.workspace_id) {
          const { data: members, error: memAllErr } = await supabase
            .from("workspace_members")
            .select("user_id")
            .eq("workspace_id", membership.workspace_id)
          if (!memAllErr && members && members.length > 0) {
            memberIds = members.map((m: any) => m.user_id)
          }
        }
      } catch (e) {
        // fallback tetap single account
      }

      const { data, error } = await supabase
        .from("transactions")
        .select("*")
        .in("user_id", memberIds) // tampilkan transaksi semua member workspace
        .order("date", { ascending: false })

      if (error) {
        console.error("Error fetching all transactions:", error.message)
        throw error
      }

      return data || []
    } catch (error) {
      console.error("An unexpected error occurred in getAllTransactions:", error)
      return []
    }
  }
}
