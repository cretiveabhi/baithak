import { supabase } from '../lib/supabase';
import { plainTextToTipTapDoc } from '../lib/documentContent';
import type {
  TipTapDocument,
  Workspace,
  WorkspaceDocument,
  WorkspaceMember,
} from '../types/workspace';

function requireClient() {
  if (!supabase) {
    throw new Error(
      'Supabase client is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
    );
  }
  return supabase;
}

export async function fetchUserWorkspaces(userId: string): Promise<Workspace[]> {
  const client = requireClient();
  const byId = new Map<string, Workspace>();

  // 1. Fetch via workspace_members join (covers both owned and invited workspaces)
  const memberRes = await client
    .from('workspace_members')
    .select('role, workspace:workspaces(id, name, owner_id, created_at)')
    .eq('user_id', userId);

  if (!memberRes.error && Array.isArray(memberRes.data)) {
    for (const row of memberRes.data) {
      const joined = Array.isArray(row.workspace) ? row.workspace[0] : row.workspace;
      if (joined && typeof joined === 'object' && 'id' in joined) {
        const ws = joined as Workspace;
        byId.set(ws.id, {
          ...ws,
          role: typeof row.role === 'string' ? row.role : 'member',
        });
      }
    }
  }

  // 2. Also fetch workspaces directly owned by user (resilient if join RLS or FK alias differs)
  const ownedRes = await client
    .from('workspaces')
    .select('id, name, owner_id, created_at')
    .eq('owner_id', userId)
    .order('created_at', { ascending: true });

  if (!ownedRes.error && Array.isArray(ownedRes.data)) {
    for (const ws of ownedRes.data as Workspace[]) {
      if (!byId.has(ws.id)) {
        byId.set(ws.id, { ...ws, role: 'owner' });
      }
    }
  } else if (memberRes.error && ownedRes.error) {
    throw new Error(ownedRes.error.message || memberRes.error.message);
  }

  return Array.from(byId.values()).sort((a, b) => {
    const timeA = a.created_at ? Date.parse(a.created_at) : 0;
    const timeB = b.created_at ? Date.parse(b.created_at) : 0;
    return timeA - timeB;
  });
}

export async function createWorkspace(name: string, userId: string): Promise<Workspace> {
  const client = requireClient();
  const trimmedName = name.trim();
  if (!trimmedName) {
    throw new Error('Workspace name cannot be empty.');
  }

  const { data: workspace, error: wsError } = await client
    .from('workspaces')
    .insert({
      name: trimmedName,
      owner_id: userId,
    })
    .select('id, name, owner_id, created_at')
    .single();

  if (wsError || !workspace) {
    throw new Error(wsError?.message ?? 'Failed to create workspace.');
  }

  // Insert owner membership record (ignore unique constraint 23505 if a DB trigger already created it)
  const { error: memberError } = await client.from('workspace_members').insert({
    workspace_id: workspace.id,
    user_id: userId,
    role: 'owner',
  });

  if (memberError && memberError.code !== '23505') {
    throw new Error(memberError.message);
  }

  return {
    ...(workspace as Workspace),
    role: 'owner',
  };
}

export async function fetchWorkspaceMembers(workspaceId: string): Promise<WorkspaceMember[]> {
  const client = requireClient();

  const withEmail = await client
    .from('workspace_members')
    .select('workspace_id, user_id, role, created_at, email')
    .eq('workspace_id', workspaceId);

  if (!withEmail.error) {
    return (withEmail.data ?? []) as WorkspaceMember[];
  }

  const { data, error } = await client
    .from('workspace_members')
    .select('workspace_id, user_id, role, created_at')
    .eq('workspace_id', workspaceId);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as WorkspaceMember[];
}

export async function inviteUserToWorkspace(
  targetWorkspaceId: string,
  inviteeEmail: string,
  memberRole: 'editor' | 'viewer'
): Promise<unknown> {
  const client = requireClient();
  const cleanEmail = inviteeEmail.trim().toLowerCase();
  if (!cleanEmail) {
    throw new Error('Enter a valid teammate email address.');
  }

  const { data, error } = await client.rpc('invite_user_to_workspace', {
    target_workspace_id: targetWorkspaceId,
    invitee_email: cleanEmail,
    member_role: memberRole,
  });

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

export async function fetchWorkspaceDocuments(workspaceId: string): Promise<WorkspaceDocument[]> {
  const client = requireClient();

  const primary = await client
    .from('documents')
    .select('id, workspace_id, title, content, yjs_state, created_at, updated_at')
    .eq('workspace_id', workspaceId)
    .order('updated_at', { ascending: false });

  if (!primary.error) {
    return (primary.data ?? []) as WorkspaceDocument[];
  }

  // Fallback if `yjs_state` column is not yet added on the table
  const withoutYjs = await client
    .from('documents')
    .select('id, workspace_id, title, content, created_at, updated_at')
    .eq('workspace_id', workspaceId)
    .order('updated_at', { ascending: false });

  if (!withoutYjs.error) {
    return (withoutYjs.data ?? []) as WorkspaceDocument[];
  }

  // Final fallback if the table lacks `updated_at`
  const fallback = await client
    .from('documents')
    .select('id, workspace_id, title, content, created_at')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false });

  if (fallback.error) {
    throw new Error(fallback.error.message);
  }

  return (fallback.data ?? []) as WorkspaceDocument[];
}

export async function createDocument(
  workspaceId: string,
  title = 'Untitled Page'
): Promise<WorkspaceDocument> {
  const client = requireClient();
  const initialContent = plainTextToTipTapDoc('');

  const primary = await client
    .from('documents')
    .insert({
      workspace_id: workspaceId,
      title,
      content: initialContent,
    })
    .select('id, workspace_id, title, content, yjs_state, created_at, updated_at')
    .single();

  if (!primary.error && primary.data) {
    return primary.data as WorkspaceDocument;
  }

  const withoutYjs = await client
    .from('documents')
    .insert({
      workspace_id: workspaceId,
      title,
      content: initialContent,
    })
    .select('id, workspace_id, title, content, created_at, updated_at')
    .single();

  if (!withoutYjs.error && withoutYjs.data) {
    return withoutYjs.data as WorkspaceDocument;
  }

  // Fallback for schemas storing content as plain text or lacking updated_at
  const fallback = await client
    .from('documents')
    .insert({
      workspace_id: workspaceId,
      title,
      content: JSON.stringify(initialContent),
    })
    .select('id, workspace_id, title, content, created_at')
    .single();

  if (fallback.error || !fallback.data) {
    throw new Error(fallback.error?.message ?? primary.error?.message ?? 'Failed to create page.');
  }

  return fallback.data as WorkspaceDocument;
}

export async function updateDocument(
  documentId: string,
  updates: { title?: string; content?: TipTapDocument; yjs_state?: string }
): Promise<{ updated_at?: string }> {
  const client = requireClient();
  const now = new Date().toISOString();

  const payload: Record<string, unknown> = {
    updated_at: now,
  };
  if (updates.title !== undefined) payload.title = updates.title;
  if (updates.content !== undefined) payload.content = updates.content;
  if (updates.yjs_state !== undefined) payload.yjs_state = updates.yjs_state;

  const primary = await client.from('documents').update(payload).eq('id', documentId);

  if (!primary.error) {
    return { updated_at: now };
  }

  // Retry without `yjs_state` if that column has not been added to the schema yet
  if (updates.yjs_state !== undefined) {
    const withoutYjsPayload: Record<string, unknown> = { updated_at: now };
    if (updates.title !== undefined) withoutYjsPayload.title = updates.title;
    if (updates.content !== undefined) withoutYjsPayload.content = updates.content;

    const retry = await client.from('documents').update(withoutYjsPayload).eq('id', documentId);
    if (!retry.error) {
      return { updated_at: now };
    }
  }

  // Fallback without updated_at and with JSON-stringified content if column is TEXT
  const fallbackPayload: Record<string, unknown> = {};
  if (updates.title !== undefined) fallbackPayload.title = updates.title;
  if (updates.content !== undefined) {
    fallbackPayload.content = JSON.stringify(updates.content);
  }

  const fallback = await client.from('documents').update(fallbackPayload).eq('id', documentId);

  if (fallback.error) {
    throw new Error(fallback.error.message);
  }

  return { updated_at: now };
}

export async function deleteDocument(documentId: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('documents').delete().eq('id', documentId);
  if (error) {
    throw new Error(error.message);
  }
}
