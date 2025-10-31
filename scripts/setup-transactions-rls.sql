-- Reset Row Level Security policies for transactions
DROP POLICY IF EXISTS "Users can read transactions" ON transactions;
DROP POLICY IF EXISTS "Users can insert transactions" ON transactions;
DROP POLICY IF EXISTS "Users can update transactions" ON transactions;
DROP POLICY IF EXISTS "Users can delete transactions" ON transactions;

-- Grant SELECT access when the current user owns the transaction
-- or belongs to the workspace associated with the transaction.
CREATE POLICY "Users can read transactions"
ON transactions
FOR SELECT
USING (
  user_id = auth.uid()
  OR (
    workspace_id IS NOT NULL
    AND public.user_can_access_workspace(workspace_id)
  )
);

-- Allow inserts when user is the owner (single account)
-- or when they insert into a workspace where they are a member.
CREATE POLICY "Users can insert transactions"
ON transactions
FOR INSERT
WITH CHECK (
  user_id = auth.uid()
  OR (
    workspace_id IS NOT NULL
    AND public.user_can_access_workspace(workspace_id)
  )
);

-- Allow updates under the same conditions as inserts.
CREATE POLICY "Users can update transactions"
ON transactions
FOR UPDATE
USING (
  user_id = auth.uid()
  OR (
    workspace_id IS NOT NULL
    AND public.user_can_access_workspace(workspace_id)
  )
)
WITH CHECK (
  user_id = auth.uid()
  OR (
    workspace_id IS NOT NULL
    AND public.user_can_access_workspace(workspace_id)
  )
);

-- Allow deletes under the same conditions as reads.
CREATE POLICY "Users can delete transactions"
ON transactions
FOR DELETE
USING (
  user_id = auth.uid()
  OR (
    workspace_id IS NOT NULL
    AND public.user_can_access_workspace(workspace_id)
  )
);
