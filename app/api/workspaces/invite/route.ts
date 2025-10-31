import { NextResponse } from "next/server"
import { supabaseAdmin } from "@/lib/supabase-admin"

export async function POST(req: Request) {
  console.log("[v0] POST /api/workspaces/invite called")
  
  try {
    const body = await req.json()
    const {
      email,
      inviterUserId,
      partnerRole,
      ownerRole,
      workspaceId: providedWorkspaceId,
      workspaceName,
    } = body || {}

    console.log("[v0] invite body:", { 
      email, 
      inviterUserId, 
      partnerRole, 
      ownerRole, 
      workspaceName 
    })

    // Validasi input
    if (!email || !inviterUserId) {
      return NextResponse.json(
        { error: "email and inviterUserId are required" }, 
        { status: 400 }
      )
    }

    // Validasi format email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { error: "Invalid email format" }, 
        { status: 400 }
      )
    }

    // 1) Ensure/create workspace
    let workspaceId = providedWorkspaceId as string | undefined

    if (!workspaceId) {
      // 1a. Cek apakah workspace sudah ada
      const { data: existingWs, error: findErr } = await supabaseAdmin
        .from("workspaces")
        .select("id")
        .eq("owner_id", inviterUserId)
        .maybeSingle()

      if (findErr) {
        console.error("[v0] workspace find error:", findErr)
        return NextResponse.json(
          { error: "Failed to check for existing workspace" }, 
          { status: 500 }
        )
      }

      if (existingWs) {
        workspaceId = existingWs.id
        console.log("[v0] existing workspace found:", workspaceId)
      } else {
        // 1b. Buat workspace baru
        const { data: newWs, error: createErr } = await supabaseAdmin
          .from("workspaces")
          .insert({
            name: workspaceName?.toString().trim() || "Keluarga",
            owner_id: inviterUserId,
          })
          .select("id")
          .single()

        if (createErr || !newWs) {
          console.error("[v0] workspace creation error:", createErr)
          return NextResponse.json(
            { error: createErr?.message || "Failed to create workspace" }, 
            { status: 500 }
          )
        }
        
        workspaceId = newWs.id
        console.log("[v0] workspace created:", workspaceId)
      }
    }

    // 2) Upsert owner membership
    const finalOwnerRole =
      typeof ownerRole === "string" && ownerRole.trim().length > 0 ? ownerRole.trim() : "admin"
    const finalOwnerDisplayName = finalOwnerRole

    const { data: existingOwner, error: memFindErr } = await supabaseAdmin
      .from("workspace_members")
      .select("workspace_id, user_id, role, display_name")
      .eq("workspace_id", workspaceId)
      .eq("user_id", inviterUserId)
      .maybeSingle()

    if (memFindErr) {
      console.error("[v0] membership find error:", memFindErr)
      return NextResponse.json(
        { error: memFindErr.message }, 
        { status: 500 }
      )
    }

    if (!existingOwner) {
      const { error: memInsErr } = await supabaseAdmin
        .from("workspace_members")
        .insert({
          workspace_id: workspaceId,
          user_id: inviterUserId,
          role: finalOwnerRole,
          display_name: finalOwnerDisplayName,
        })
        
      if (memInsErr) {
        console.error("[v0] membership insert error:", memInsErr)
        return NextResponse.json(
          { error: memInsErr.message }, 
          { status: 500 }
        )
      }
      
      console.log("[v0] owner membership created")
    } else if (existingOwner.role !== finalOwnerRole || existingOwner.display_name !== finalOwnerDisplayName) {
      const { error: memUpdErr } = await supabaseAdmin
        .from("workspace_members")
        .update({ role: finalOwnerRole, display_name: finalOwnerDisplayName })
        .eq("workspace_id", workspaceId)
        .eq("user_id", inviterUserId)
        
      if (memUpdErr) {
        console.error("[v0] membership update error:", memUpdErr)
        return NextResponse.json(
          { error: memUpdErr.message }, 
          { status: 500 }
        )
      }
      
      console.log("[v0] owner membership updated")
    }

    // 3) Cek apakah user sudah pernah diundang
    const { data: existingInvite, error: checkInviteErr } = await supabaseAdmin
      .from("invitations")
      .select("id, status")
      .eq("workspace_id", workspaceId)
      .eq("invited_email", email)
      .maybeSingle()

    if (checkInviteErr) {
      console.error("[v0] check invitation error:", checkInviteErr)
      return NextResponse.json(
        { error: checkInviteErr.message }, 
        { status: 500 }
      )
    }

    // Jika sudah ada invitation pending atau accepted, tolak request
    if (existingInvite) {
      if (existingInvite.status === "accepted") {
        return NextResponse.json(
          { error: "User sudah bergabung di workspace ini" }, 
          { status: 400 }
        )
      }
      
      if (existingInvite.status === "pending") {
        return NextResponse.json(
          { error: "Invitation sudah pernah dikirim dan masih pending" }, 
          { status: 400 }
        )
      }
    }

    // 4) Create invitation row (pending)
    const finalPartnerRole =
      typeof partnerRole === "string" && partnerRole.trim().length > 0 ? partnerRole.trim() : "member"
    const finalPartnerDisplayName = finalPartnerRole

    const { error: invErr } = await supabaseAdmin
      .from("invitations")
      .insert({
        workspace_id: workspaceId,
        invited_email: email,
        role: finalPartnerRole,
        display_name: finalPartnerDisplayName,
        inviter_user_id: inviterUserId,
        status: "pending",
      })
      
    if (invErr) {
      console.error("[v0] invitation insert error:", invErr)
      return NextResponse.json(
        { error: invErr.message }, 
        { status: 500 }
      )
    }
    
    console.log("[v0] invitation created for:", email)

    // 5) Send invite via Admin API
    const redirectUrl = `${process.env.NEXT_PUBLIC_APP_URL}/welcome`
    
    console.log("[v0] calling inviteUserByEmail with redirect:", redirectUrl)
    
    const { data: inviteData, error: inviteErr } = await supabaseAdmin.auth.admin.inviteUserByEmail(
      email, 
      {
        redirectTo: redirectUrl,
        // Optional: Tambahkan metadata untuk tracking
        data: {
          workspace_id: workspaceId,
          invited_by: inviterUserId,
          role: finalPartnerRole
        }
      }
    )
    
    if (inviteErr) {
      console.error("[v0] inviteUserByEmail error:", inviteErr)
      
      // Rollback invitation jika email gagal terkirim
      await supabaseAdmin
        .from("invitations")
        .delete()
        .eq("workspace_id", workspaceId)
        .eq("invited_email", email)
      
      return NextResponse.json(
        { error: inviteErr.message }, 
        { status: 500 }
      )
    }

    console.log("[v0] invitation email sent successfully to:", email)
    
    return NextResponse.json({ 
      ok: true, 
      workspaceId, 
      status: "pending",
      message: `Invitation berhasil dikirim ke ${email}`
    })
    
  } catch (e: any) {
    console.error("[v0] POST /api/workspaces/invite exception:", e)
    return NextResponse.json(
      { error: e?.message || "Internal error" }, 
      { status: 500 }
    )
  }
}
