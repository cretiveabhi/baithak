export interface Workspace {
  id: string;
  name: string;
  owner_id: string;
  created_at?: string;
  role?: 'owner' | 'admin' | 'editor' | 'viewer' | string;
}

export interface WorkspaceMember {
  id?: string;
  workspace_id: string;
  user_id: string;
  role: string;
  created_at?: string;
  email?: string;
}

export interface TipTapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  text?: string;
}

export interface TipTapDocument {
  type: 'doc';
  content?: TipTapNode[];
}

export interface WorkspaceDocument {
  id: string;
  workspace_id: string;
  title: string;
  content: TipTapDocument | string | null;
  yjs_state?: string | null;
  created_at?: string;
  updated_at?: string;
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';
