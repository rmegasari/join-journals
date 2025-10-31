import { supabase } from "@/lib/supabase"

export type Workspace = {
  id: string
  name: string
  owner_id: string
  created_at?: string
}

export type WorkspaceMember = {
  workspace_id: string
  user_id: string
  role: string // e.g., "suami" | "istri" | custom
  display_name?: string
  created_at?: string
}

export type Invitation = {
  id: string
  workspace_id: string
  invited_email: string
  role: string
  display_name?: string
  inviter_user_id: string
  status: "pending" | "accepted" | "cancelled"
  created_at?: string
}

export class WorkspaceService {
  // Buat atau ambil workspace milik owner saat ini
  // @/lib/workspace-service.ts

  static async getOrCreateOwnerWorkspace(userId: string, fallbackName?: string) {
    const name = fallbackName || "Keluarga"

    // Langkah 1: Coba cari dulu workspace yang dimiliki user ini.
    const { data: existing, error: findErr } = await supabase
      .from("workspaces")
      .select("*")
      .eq("owner_id", userId)
      .maybeSingle<Workspace>()

    // Jika ada error saat mencari (selain error karena tidak ketemu), kembalikan error.
    if (findErr) {
      console.error("[WorkspaceService] find workspace error:", findErr)
      return { data: null, error: findErr }
    }

    // Jika sudah ada, langsung kembalikan.
    if (existing) {
      return { data: existing, error: null }
    }

    // Langkah 2: Jika tidak ada, baru buat yang baru.
    const { data: created, error: createErr } = await supabase
      .from("workspaces")
      .insert({
        name,
        owner_id: userId,
      })
      .select("*")
      .single<Workspace>()

    if (createErr) {
      console.error("[WorkspaceService] create workspace error:", createErr)
      return { data: null, error: createErr }
    }

    return { data: created, error: null }
  }

  // Tambahkan membership owner pada workspace (role custom pemilik)
  static async upsertOwnerMembership(workspaceId: string, ownerId: string, ownerRole?: string) {
    const finalRole = ownerRole?.trim() || "admin"
    const finalDisplayName = finalRole

    const { data: existingMember, error: findErr } = await supabase
      .from("workspace_members")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("user_id", ownerId)
      .maybeSingle<WorkspaceMember>()

    if (findErr) {
      console.error("[WorkspaceService] upsertOwnerMembership findErr:", findErr)
      return { error: findErr }
    }

    if (existingMember) {
      if (existingMember.role !== finalRole) {
        const { error: updateErr } = await supabase
          .from("workspace_members")
          .update({ role: finalRole, display_name: finalDisplayName })
          .eq("workspace_id", workspaceId)
          .eq("user_id", ownerId)

        if (updateErr) {
          console.error("[WorkspaceService] update membership error:", updateErr)
          return { error: updateErr }
        }
      } else if (existingMember.display_name !== finalDisplayName) {
        const { error: displayUpdateErr } = await supabase
          .from("workspace_members")
          .update({ display_name: finalDisplayName })
          .eq("workspace_id", workspaceId)
          .eq("user_id", ownerId)
        if (displayUpdateErr) {
          console.error("[WorkspaceService] update membership display_name error:", displayUpdateErr)
          return { error: displayUpdateErr }
        }
      }
      return { error: null }
    }

    const { error: insertErr } = await supabase.from("workspace_members").insert({
      workspace_id: workspaceId,
      user_id: ownerId,
      role: finalRole,
      display_name: finalDisplayName,
    })

    if (insertErr) {
      console.error("[WorkspaceService] insert membership error:", insertErr)
      return { error: insertErr }
    }
    return { error: null }
  }

  static async invitePartnerEmail(_email: string) {
    console.warn("[WorkspaceService] invitePartnerEmail is deprecated. Use /api/workspaces/invite route instead.")
    return { error: null }
  }

  // Membuat invitation agar status "menunggu konfirmasi" tersimpan di DB
  static async createInvitation(params: {
    workspaceId: string
    invitedEmail: string
    role: string
    inviterUserId: string
  }) {
    try {
      const { error } = await supabase.from("invitations").insert({
        workspace_id: params.workspaceId,
        invited_email: params.invitedEmail,
        role: params.role,
        display_name: params.role,
        inviter_user_id: params.inviterUserId,
        status: "pending",
      })
      if (error) {
        console.warn("[WorkspaceService] createInvitation error (pastikan tabel invitations ada):", error)
        return { error }
      }
      return { error: null }
    } catch (e: any) {
      console.error("[WorkspaceService] createInvitation exception:", e)
      return { error: e }
    }
  }

  // Saat user (partner) login pertama kali, terima semua undangan pending sesuai email
  static async acceptInvitationsForUser(email: string, userId: string) {
    try {
      // Ambil semua undangan pending untuk email
      const { data: invites, error: invErr } = await supabase
        .from("invitations")
        .select("*")
        .eq("invited_email", email)
        .eq("status", "pending")
      if (invErr) {
        console.warn("[WorkspaceService] acceptInvitationsForUser fetch invites error:", invErr)
        return
      }
      if (!invites || invites.length === 0) return

      for (const inv of invites as any[]) {
        // Upsert membership untuk user yang baru login
        const { data: existing, error: memFindErr } = await supabase
          .from("workspace_members")
          .select("*")
          .eq("workspace_id", inv.workspace_id)
          .eq("user_id", userId)
          .maybeSingle()
        if (memFindErr) {
          console.warn("[WorkspaceService] membership check error:", memFindErr)
          continue
        }
        if (!existing) {
          const { error: memInsertErr } = await supabase.from("workspace_members").insert({
            workspace_id: inv.workspace_id,
            user_id: userId,
            role: inv.role,
            display_name: inv.display_name ?? inv.role,
          })
          if (memInsertErr) {
            console.warn("[WorkspaceService] insert member error:", memInsertErr)
            continue
          }
        }

        // Tandai invitation sebagai accepted
        const { error: updErr } = await supabase.from("invitations").update({ status: "accepted" }).eq("id", inv.id)
        if (updErr) {
          console.warn("[WorkspaceService] update invitation status error:", updErr)
        }
      }
    } catch (e) {
      console.error("[WorkspaceService] acceptInvitationsForUser exception:", e)
    }
  }

  // Ambil semua user_id dalam workspace tempat user ini menjadi member (gunakan workspace pertama yang ditemukan)
  static async getMemberUserIdsForUser(userId: string): Promise<string[]> {
    try {
      // Cari workspace yang diikuti user
      const { data: myMembership, error: memErr } = await supabase
        .from("workspace_members")
        .select("workspace_id")
        .eq("user_id", userId)
        .limit(1)
        .maybeSingle()
      if (memErr || !myMembership) {
        // Tidak ada workspace -> single account
        return [userId]
      }

      // Ambil semua member di workspace tersebut
      const { data: members, error: memAllErr } = await supabase
        .from("workspace_members")
        .select("user_id")
        .eq("workspace_id", (myMembership as any).workspace_id)
      if (memAllErr || !members) {
        return [userId]
      }

      const ids = members.map((m: any) => m.user_id).filter(Boolean)
      // fallback jaga-jaga
      return ids.length > 0 ? ids : [userId]
    } catch (e) {
      console.error("[WorkspaceService] getMemberUserIdsForUser exception:", e)
      return [userId]
    }
  }

  static async checkUserWorkspaceMode(
    userId: string,
  ): Promise<{ isJoinMode: boolean; workspaceCount: number; status: "single" | "join" | "pending" }> {
    try {
      console.log(`[WorkspaceService] Checking workspace mode for user ${userId}`)

      const { data: myMemberships, error: memErr } = await supabase
        .from("workspace_members")
        .select("workspace_id")
        .eq("user_id", userId)

      if (memErr) {
        console.error("[WorkspaceService] checkUserWorkspaceMode error fetching memberships:", memErr)
        return { isJoinMode: false, workspaceCount: 0, status: "single" }
      }

      console.log("[WorkspaceService] Memberships fetched:", myMemberships)

      const workspaceCount = myMemberships?.length ?? 0
      console.log(`[WorkspaceService] User has ${workspaceCount} workspace(s)`)

      // If user has multiple workspaces, it's JOIN mode
      if (workspaceCount > 1) {
        console.log(`[WorkspaceService] User ${userId} is in JOIN mode (multiple workspaces)`)
        return { isJoinMode: true, workspaceCount, status: "join" }
      }

      if (workspaceCount === 1) {
        const workspaceId = myMemberships![0].workspace_id
        console.log(
          `[WorkspaceService] Evaluating join status for user ${userId} in workspace ${workspaceId}`,
        )

        const { data: otherMembers, error: otherMemErr } = await supabase
          .from("workspace_members")
          .select("user_id, workspace_id", { count: "exact" })
          .eq("workspace_id", workspaceId)
          .neq("user_id", userId)

        if (otherMemErr) {
          console.warn("[WorkspaceService] Error checking other members:", otherMemErr)
          return { isJoinMode: false, workspaceCount: 1, status: "single" }
        }

        console.log(
          `[WorkspaceService] Other members for workspace ${workspaceId}:`,
          otherMembers?.map((member) => ({
            user_id: member.user_id,
            workspace_id: member.workspace_id,
          })),
        )

        const otherMemberCount = otherMembers?.length ?? 0
        if (otherMemberCount > 0) {
          console.log(`[WorkspaceService] User ${userId} is in JOIN mode (has ${otherMemberCount} other member(s))`)
          return { isJoinMode: true, workspaceCount: 1, status: "join" }
        }
      }

      const { data: pendingInvites, error: invErr } = await supabase
        .from("invitations")
        .select("workspace_id")
        .eq("status", "pending")
        .in("workspace_id", myMemberships?.map((m) => m.workspace_id) || [])

      if (invErr) {
        console.warn("[WorkspaceService] Error checking invitations:", invErr)
        return { isJoinMode: false, workspaceCount: workspaceCount, status: "single" }
      }

      console.log("[WorkspaceService] Pending invitations:", pendingInvites)

      if (pendingInvites && pendingInvites.length > 0) {
        console.log(`[WorkspaceService] User ${userId} has pending invitations - PENDING JOIN mode`)
        return { isJoinMode: false, workspaceCount: workspaceCount, status: "pending" }
      }

      console.log(`[WorkspaceService] User ${userId} is in SINGLE mode`)
      return { isJoinMode: false, workspaceCount: workspaceCount, status: "single" }
    } catch (e) {
      console.error("[WorkspaceService] checkUserWorkspaceMode exception:", e)
      return { isJoinMode: false, workspaceCount: 0, status: "single" }
    }
  }
}
