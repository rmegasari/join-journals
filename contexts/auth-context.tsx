"use client"

import type React from "react"
import { createContext, useContext, useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"
import type { User } from "@supabase/supabase-js"
import { acceptPendingInvitations } from "@/app/actions/userActions"
import { WorkspaceService } from "@/lib/workspace-service"
import { useDataStore } from "@/store/data-store"

interface AuthContextType {
  user: User | null
  loading: boolean
  isJoinMode: boolean
  workspaceCount: number
  accountStatus: "single" | "join" | "pending"
  signIn: (email: string, password: string) => Promise<{ error?: string }>
  signUp: (email: string, password: string, name: string) => Promise<{ error?: string }>
  signOut: () => Promise<void>
  changePassword: (newPassword: string) => Promise<{ error?: string }>
  deleteAccount: () => Promise<{ error?: string }>
  resetPassword: (email: string) => Promise<{ error?: string }>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [isJoinMode, setIsJoinMode] = useState(false)
  const [workspaceCount, setWorkspaceCount] = useState(0)
  const [accountStatus, setAccountStatus] = useState<"single" | "join" | "pending">("single")
  const fetchDataStore = useDataStore((state) => state.fetchData)
  const resetDataStore = useDataStore((state) => state.reset)

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setLoading(false)
    }, 5000)

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      const currentUser = session?.user ?? null
      setUser(currentUser)
      setLoading(false)
      clearTimeout(timeoutId)

      if (!currentUser) {
        setIsJoinMode(false)
        setWorkspaceCount(0)
        setAccountStatus("single")
        resetDataStore()
        return
      }

      if (["SIGNED_IN", "INITIAL_SESSION", "TOKEN_REFRESHED"].includes(event)) {
        try {
          console.log(`[v0] User event ${event}, syncing invitations & workspace status...`)
          await Promise.race([
            acceptPendingInvitations(),
            new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 3000)),
          ])
        } catch (error) {
          console.log("[v0] Error accepting invitations:", error)
        }

        try {
          const {
            isJoinMode: joinMode,
            workspaceCount: count,
            status,
          } = await WorkspaceService.checkUserWorkspaceMode(currentUser.id)
          setIsJoinMode(joinMode)
          setWorkspaceCount(count)
          setAccountStatus(status)
          console.log(`[v0] User workspace mode - isJoinMode: ${joinMode}, count: ${count}, status: ${status}`)
          fetchDataStore(currentUser.id, { force: true }).catch((err) => {
            console.error("[v0] Failed prefetching data store:", err)
          })
        } catch (error) {
          console.log("[v0] Error checking workspace mode:", error)
        }
      }
    })

    return () => {
      clearTimeout(timeoutId)
      subscription.unsubscribe()
    }
  }, [])

  const signIn = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) {
        return { error: error.message }
      }

      return {}
    } catch (error) {
      return { error: "Terjadi kesalahan saat login" }
    }
  }

  const signUp = async (email: string, password: string, name: string) => {
    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: name,
          },
        },
      })

      if (error) {
        return { error: error.message }
      }

      return {}
    } catch (error) {
      return { error: "Terjadi kesalahan saat mendaftar" }
    }
  }

  const signOut = async () => {
    await supabase.auth.signOut()
    resetDataStore()
  }

  const changePassword = async (newPassword: string) => {
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      })

      if (error) {
        return { error: error.message }
      }

      return {}
    } catch (error) {
      return { error: "Terjadi kesalahan saat mengubah password" }
    }
  }

  const resetPassword = async (email: string) => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      })

      if (error) {
        return { error: error.message }
      }

      return {}
    } catch (error) {
      return { error: "Terjadi kesalahan saat mengirim link reset" }
    }
  }

  const deleteAccount = async () => {
    if (!user) return { error: "User tidak ditemukan" }

    try {
      const deletePromises = [
        supabase.from("transactions").delete().eq("user_id", user.id),
        supabase.from("debts").delete().eq("user_id", user.id),
        supabase.from("goals").delete().eq("user_id", user.id),
        supabase.from("platforms").delete().eq("user_id", user.id),
        supabase.from("categories").delete().eq("user_id", user.id),
        supabase.from("user_settings").delete().eq("user_id", user.id),
        supabase.from("profiles").delete().eq("id", user.id),
      ]

      await Promise.all(deletePromises)

      const { error } = await supabase.rpc("delete_user_account")

      if (error) {
        return { error: error.message }
      }

      return {}
    } catch (error) {
      return { error: "Terjadi kesalahan saat menghapus akun" }
    }
  }

  const value = {
    user,
    loading,
    isJoinMode,
    workspaceCount,
    accountStatus,
    signIn,
    signUp,
    signOut,
    changePassword,
    deleteAccount,
    resetPassword,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}
