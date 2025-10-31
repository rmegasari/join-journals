"use server"

import { createServerClient } from "@/lib/supabase/server-utils"
import { WorkspaceService } from "@/lib/workspace-service"

export async function acceptPendingInvitations() {
  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user || !user.email) return

  await WorkspaceService.acceptInvitationsForUser(user.email, user.id)
}
