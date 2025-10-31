-- Reset policies to avoid recursive lookups that trigger 42P17
DROP POLICY IF EXISTS "Users can view workspace members" ON workspace_members;
DROP POLICY IF EXISTS "Users can manage workspace members" ON workspace_members;

-- Helper function to check whether the current authed user belongs to a workspace.
-- SECURITY DEFINER allows the lookup without tripping RLS.
CREATE OR REPLACE FUNCTION public.user_can_access_workspace(check_workspace uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members wm
    WHERE wm.workspace_id = check_workspace
      AND wm.user_id = auth.uid()
  );
$$;

ALTER FUNCTION public.user_can_access_workspace(uuid) OWNER TO postgres;
GRANT EXECUTE ON FUNCTION public.user_can_access_workspace(uuid) TO anon, authenticated;

-- Helper function to check whether current user owns a workspace.
CREATE OR REPLACE FUNCTION public.user_is_workspace_owner(check_workspace uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspaces w
    WHERE w.id = check_workspace
      AND w.owner_id = auth.uid()
  );
$$;

ALTER FUNCTION public.user_is_workspace_owner(uuid) OWNER TO postgres;
GRANT EXECUTE ON FUNCTION public.user_is_workspace_owner(uuid) TO anon, authenticated;

-- Policy to read members of workspaces that the user can access.
CREATE POLICY "Users can view workspace members"
ON workspace_members
FOR SELECT
USING (public.user_can_access_workspace(workspace_members.workspace_id));

-- Policy to manage members only when the user owns the workspace.
CREATE POLICY "Users can manage workspace members"
ON workspace_members
FOR ALL
USING (public.user_is_workspace_owner(workspace_members.workspace_id))
WITH CHECK (public.user_is_workspace_owner(workspace_members.workspace_id));
