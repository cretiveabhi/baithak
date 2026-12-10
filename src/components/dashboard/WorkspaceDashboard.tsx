import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { User } from '@supabase/supabase-js';
import { AlertCircle, FilePlus2, FolderPlus, Loader2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { countWords, documentContentToPlainText } from '../../lib/documentContent';
import {
  deriveDisplayNameFromEmail,
  getCollaboratorColor,
  makeCollaboratorInitials,
} from '../../lib/collaboratorIdentity';
import {
  createDocument,
  createWorkspace,
  deleteDocument,
  fetchUserWorkspaces,
  fetchWorkspaceDocuments,
  fetchWorkspaceMembers,
  updateDocument,
} from '../../services/workspaceService';
import type {
  SaveStatus,
  TipTapDocument,
  Workspace,
  WorkspaceDocument,
  WorkspaceMember,
} from '../../types/workspace';
import { Sidebar } from './Sidebar';
import { TopHeader, type CollaboratorPresence } from './TopHeader';
import { CreateWorkspaceModal } from './CreateWorkspaceModal';
import { ShareInviteModal } from './ShareInviteModal';
import { QuickSwitcherModal } from './QuickSwitcherModal';
import {
  DocumentEditor,
  type CollaborativePatch,
  type DocumentPeerPresence,
} from '../editor/DocumentEditor';
import { SculptedGlassVessel } from '../liquid/SculptedGlassVessel';

interface WorkspaceDashboardProps {
  user: User;
  onSignOut: () => Promise<void>;
}

interface PendingDocumentPatch {
  documentId: string;
  title?: string;
  content?: TipTapDocument;
  yjs_state?: string;
}

const AUTOSAVE_DEBOUNCE_MS = 1500;

export function WorkspaceDashboard({ user, onSignOut }: WorkspaceDashboardProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [isLoadingWorkspaces, setIsLoadingWorkspaces] = useState(true);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [documents, setDocuments] = useState<WorkspaceDocument[]>([]);
  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(null);
  const [isLoadingDocuments, setIsLoadingDocuments] = useState(false);
  const [isCreatingDocument, setIsCreatingDocument] = useState(false);
  const [documentsError, setDocumentsError] = useState<string | null>(null);

  const [workspaceMembers, setWorkspaceMembers] = useState<WorkspaceMember[]>([]);
  const [docPresencePeers, setDocPresencePeers] = useState<DocumentPeerPresence[]>([]);
  const [onlineWorkspaceUsers, setOnlineWorkspaceUsers] = useState<
    Record<string, { name: string; email: string; initials: string; color: string; role: string }>
  >({});

  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [syncLatencyMs, setSyncLatencyMs] = useState<number>(18);
  const [liveWordCount, setLiveWordCount] = useState<number>(0);
  const [activityTick, setActivityTick] = useState<number>(0);

  const [isCreateWorkspaceOpen, setIsCreateWorkspaceOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isQuickSwitcherOpen, setIsQuickSwitcherOpen] = useState(false);

  const pendingPatchRef = useRef<PendingDocumentPatch | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);

  const activeWorkspace = useMemo(
    () => workspaces.find((ws) => ws.id === activeWorkspaceId) ?? null,
    [workspaces, activeWorkspaceId]
  );

  const activeDocument = useMemo(
    () => documents.find((doc) => doc.id === activeDocumentId) ?? null,
    [documents, activeDocumentId]
  );

  // Determine the signed-in user's role in the active workspace (owner / editor / viewer)
  const currentUserRole = useMemo(() => {
    const memberRow = workspaceMembers.find((m) => m.user_id === user.id);
    if (memberRow?.role) return memberRow.role;
    if (activeWorkspace?.owner_id === user.id) return 'owner';
    return activeWorkspace?.role ?? 'editor';
  }, [workspaceMembers, user.id, activeWorkspace]);

  const isReadOnly = currentUserRole.toLowerCase() === 'viewer';

  // Sync live word count whenever the selected document changes
  useEffect(() => {
    if (!activeDocument) {
      setLiveWordCount(0);
      setDocPresencePeers([]);
      return;
    }
    const text = documentContentToPlainText(activeDocument.content);
    setLiveWordCount(countWords(text));
  }, [activeDocument?.id]);

  const userName =
    typeof user.user_metadata?.full_name === 'string'
      ? user.user_metadata.full_name
      : undefined;

  const selfEmail = user.email ?? '';
  const selfName = deriveDisplayNameFromEmail(selfEmail, userName);
  const selfColor = getCollaboratorColor(user.id || selfEmail);
  const selfInitials = makeCollaboratorInitials(selfName, selfEmail);

  // Global Ctrl+K / Cmd+K quick-switcher shortcut
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setIsQuickSwitcherOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Merge active document Realtime Presence (with live isTyping + cursor colors) + workspace members
  const collaborators = useMemo<CollaboratorPresence[]>(() => {
    const map = new Map<string, CollaboratorPresence>();
    const memberRoleById = new Map<string, { role: string; email?: string }>();
    for (const member of workspaceMembers) {
      memberRoleById.set(member.user_id, { role: member.role, email: member.email });
    }

    // 1. Live document-level presence peers (`baithak-doc:${document.id}`)
    for (const peer of docPresencePeers) {
      const isSelf = peer.userId === user.id;
      const memberInfo = memberRoleById.get(peer.userId);
      map.set(peer.userId, {
        id: peer.userId,
        name: peer.name,
        email: peer.email || memberInfo?.email || (isSelf ? selfEmail : ''),
        role: memberInfo?.role || peer.role || (isSelf ? currentUserRole : 'editor'),
        initials: peer.initials,
        color: peer.color,
        active: true,
        isTyping: peer.isTyping,
        isSelf,
      });
    }

    // 2. Always include signed-in self if document channel hasn't synced yet
    if (!map.has(user.id)) {
      map.set(user.id, {
        id: user.id,
        name: selfName,
        email: selfEmail,
        role: currentUserRole,
        initials: selfInitials,
        color: selfColor,
        active: true,
        isTyping: false,
        isSelf: true,
      });
    }

    // 3. Other peers online in the same workspace (even if viewing another page)
    for (const [peerId, peer] of Object.entries(onlineWorkspaceUsers)) {
      if (map.has(peerId)) continue;
      const memberInfo = memberRoleById.get(peerId);
      map.set(peerId, {
        id: peerId,
        name: peer.name,
        email: peer.email || memberInfo?.email || '',
        role: memberInfo?.role || peer.role || 'editor',
        initials: peer.initials,
        color: peer.color,
        active: true,
        isTyping: false,
      });
    }

    // 4. Offline workspace members
    for (const member of workspaceMembers) {
      if (map.has(member.user_id)) continue;
      const memberName = member.email
        ? deriveDisplayNameFromEmail(member.email)
        : `Member ${member.user_id.slice(0, 6)}`;
      map.set(member.user_id, {
        id: member.user_id,
        name: memberName,
        email: member.email || '',
        role: member.role,
        initials: makeCollaboratorInitials(memberName, member.email),
        color: getCollaboratorColor(member.user_id || member.email || ''),
        active: false,
        isTyping: false,
      });
    }

    // Sort active & typing collaborators first (self first among ties)
    return Array.from(map.values()).sort((a, b) => {
      if (a.isTyping !== b.isTyping) return a.isTyping ? -1 : 1;
      if (a.active !== b.active) return a.active ? -1 : 1;
      if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [
    docPresencePeers,
    workspaceMembers,
    onlineWorkspaceUsers,
    user.id,
    selfName,
    selfEmail,
    selfInitials,
    selfColor,
    currentUserRole,
  ]);

  const refreshWorkspaceMembers = useCallback(async (workspaceId: string) => {
    try {
      const rows = await fetchWorkspaceMembers(workspaceId);
      setWorkspaceMembers(rows);
    } catch {
      setWorkspaceMembers([]);
    }
  }, []);

  // Subscribe to workspace-level Realtime Presence + load members for active workspace
  useEffect(() => {
    if (!activeWorkspaceId) {
      setWorkspaceMembers([]);
      setOnlineWorkspaceUsers({});
      return;
    }

    let cancelled = false;
    fetchWorkspaceMembers(activeWorkspaceId)
      .then((rows) => {
        if (!cancelled) setWorkspaceMembers(rows);
      })
      .catch(() => {
        if (!cancelled) setWorkspaceMembers([]);
      });

    if (!supabase) return () => { cancelled = true; };

    const client = supabase;
    const channel = client.channel(`baithak-presence:${activeWorkspaceId}`, {
      config: {
        presence: {
          key: user.id,
        },
      },
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        if (cancelled) return;
        const state = channel.presenceState<{
          name?: string;
          email?: string;
          initials?: string;
          color?: string;
          role?: string;
        }>();
        const next: Record<
          string,
          { name: string; email: string; initials: string; color: string; role: string }
        > = {};
        for (const [key, entries] of Object.entries(state)) {
          const latest = entries[entries.length - 1];
          const email = latest?.email || '';
          const name = latest?.name || deriveDisplayNameFromEmail(email);
          next[key] = {
            name,
            email,
            initials: latest?.initials || makeCollaboratorInitials(name, email),
            color: latest?.color || getCollaboratorColor(key || email),
            role: latest?.role || 'editor',
          };
        }
        setOnlineWorkspaceUsers(next);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            name: selfName,
            email: selfEmail,
            initials: selfInitials,
            color: selfColor,
            role: currentUserRole,
            online_at: new Date().toISOString(),
          });
        }
      });

    return () => {
      cancelled = true;
      void client.removeChannel(channel);
    };
  }, [activeWorkspaceId, user.id, selfName, selfEmail, selfInitials, selfColor, currentUserRole]);

  const flushPendingSave = useCallback(async () => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }

    const patch = pendingPatchRef.current;
    if (!patch) return;
    pendingPatchRef.current = null;

    setSaveStatus('saving');
    setSaveError(null);
    const startMs = performance.now();

    try {
      const { updated_at } = await updateDocument(patch.documentId, {
        title: patch.title,
        content: patch.content,
        yjs_state: patch.yjs_state,
      });

      const elapsed = Math.max(8, Math.round(performance.now() - startMs));
      setSyncLatencyMs(elapsed);

      setDocuments((prev) =>
        prev.map((doc) =>
          doc.id === patch.documentId
            ? {
                ...doc,
                title: patch.title !== undefined ? patch.title : doc.title,
                content: patch.content !== undefined ? patch.content : doc.content,
                yjs_state: patch.yjs_state !== undefined ? patch.yjs_state : doc.yjs_state,
                updated_at: updated_at ?? doc.updated_at,
              }
            : doc
        )
      );
      setSaveStatus('saved');
      setActivityTick((t) => t + 1);
    } catch (err) {
      pendingPatchRef.current = patch;
      setSaveStatus('error');
      setSaveError(err instanceof Error ? err.message : 'Unable to save document.');
    }
  }, []);

  const loadWorkspaces = useCallback(async () => {
    setIsLoadingWorkspaces(true);
    setWorkspaceError(null);
    try {
      const list = await fetchUserWorkspaces(user.id);
      setWorkspaces(list);

      const urlParams = new URLSearchParams(window.location.search);
      const requestedWorkspaceId = urlParams.get('workspace');

      setActiveWorkspaceId((current) => {
        if (requestedWorkspaceId && list.some((w) => w.id === requestedWorkspaceId)) {
          return requestedWorkspaceId;
        }
        if (current && list.some((w) => w.id === current)) {
          return current;
        }
        return list[0]?.id ?? null;
      });
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Could not load workspaces from Supabase.'
      );
    } finally {
      setIsLoadingWorkspaces(false);
    }
  }, [user.id]);

  useEffect(() => {
    loadWorkspaces();
  }, [loadWorkspaces]);

  const loadDocuments = useCallback(async (workspaceId: string) => {
    setIsLoadingDocuments(true);
    setDocumentsError(null);
    try {
      const docs = await fetchWorkspaceDocuments(workspaceId);
      setDocuments(docs);
      const urlParams = new URLSearchParams(window.location.search);
      const requestedDocId = urlParams.get('doc');

      setActiveDocumentId((current) => {
        if (requestedDocId && docs.some((d) => d.id === requestedDocId)) {
          return requestedDocId;
        }
        if (current && docs.some((d) => d.id === current)) {
          return current;
        }
        return docs[0]?.id ?? null;
      });
      setSaveStatus('idle');
      setSaveError(null);
    } catch (err) {
      setDocuments([]);
      setActiveDocumentId(null);
      setDocumentsError(err instanceof Error ? err.message : 'Could not load pages.');
    } finally {
      setIsLoadingDocuments(false);
    }
  }, []);

  useEffect(() => {
    if (!activeWorkspaceId) {
      setDocuments([]);
      setActiveDocumentId(null);
      return;
    }
    loadDocuments(activeWorkspaceId);
  }, [activeWorkspaceId, loadDocuments]);

  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
      }
    };
  }, []);

  function scheduleAutosave(
    documentId: string,
    update: { title?: string; content?: TipTapDocument; yjs_state?: string }
  ) {
    const existing = pendingPatchRef.current;
    if (existing && existing.documentId === documentId) {
      pendingPatchRef.current = {
        ...existing,
        ...update,
      };
    } else {
      pendingPatchRef.current = {
        documentId,
        ...update,
      };
    }

    setSaveStatus('saving');
    setSaveError(null);

    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
    }

    autosaveTimerRef.current = window.setTimeout(() => {
      void flushPendingSave();
    }, AUTOSAVE_DEBOUNCE_MS);
  }

  async function handleSelectWorkspace(workspaceId: string) {
    if (workspaceId === activeWorkspaceId) return;
    await flushPendingSave();
    setActiveWorkspaceId(workspaceId);
  }

  async function handleSelectDocument(documentId: string) {
    if (documentId === activeDocumentId) return;
    await flushPendingSave();
    setActiveDocumentId(documentId);
    setSaveStatus('idle');
    setSaveError(null);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }
  }

  async function handleCreateWorkspace(name: string) {
    await flushPendingSave();
    const created = await createWorkspace(name, user.id);
    setWorkspaces((prev) => [...prev, created]);
    setActiveWorkspaceId(created.id);
  }

  async function handleCreateDocument() {
    if (!activeWorkspaceId || isCreatingDocument || isReadOnly) return;
    await flushPendingSave();
    setIsCreatingDocument(true);
    setDocumentsError(null);
    try {
      const created = await createDocument(activeWorkspaceId, 'Untitled Page');
      setDocuments((prev) => [created, ...prev]);
      setActiveDocumentId(created.id);
      setSaveStatus('saved');
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setIsSidebarOpen(false);
      }
    } catch (err) {
      setDocumentsError(err instanceof Error ? err.message : 'Unable to create new page.');
    } finally {
      setIsCreatingDocument(false);
    }
  }

  async function handleDeleteDocument(documentId: string) {
    if (isReadOnly) return;
    if (pendingPatchRef.current?.documentId === documentId) {
      pendingPatchRef.current = null;
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
    }
    await deleteDocument(documentId);
    setDocuments((prev) => {
      const remaining = prev.filter((doc) => doc.id !== documentId);
      if (activeDocumentId === documentId) {
        setActiveDocumentId(remaining[0]?.id ?? null);
      }
      return remaining;
    });
  }

  function handleTitleChange(nextTitle: string) {
    if (!activeDocumentId) return;
    setDocuments((prev) =>
      prev.map((doc) => (doc.id === activeDocumentId ? { ...doc, title: nextTitle } : doc))
    );
    setActivityTick((t) => t + 1);
    scheduleAutosave(activeDocumentId, { title: nextTitle });
  }

  function handleRemoteTitleSync(nextTitle: string) {
    if (!activeDocumentId) return;
    setDocuments((prev) =>
      prev.map((doc) => (doc.id === activeDocumentId ? { ...doc, title: nextTitle } : doc))
    );
    setActivityTick((t) => t + 1);
  }

  function handleCollaborativeUpdate(patch: CollaborativePatch) {
    if (!activeDocumentId) return;
    setLiveWordCount(patch.wordCount);
    setActivityTick((t) => t + 1);
    scheduleAutosave(activeDocumentId, {
      content: patch.content,
      yjs_state: patch.yjs_state,
    });
  }

  function handleRemoteActivity(words: number) {
    setLiveWordCount(words);
    setActivityTick((t) => t + 1);
  }

  const activeCollaboratorsCount = useMemo(
    () => Math.max(1, collaborators.filter((c) => c.active).length),
    [collaborators]
  );

  // Gentle low-opacity golden liquid tide along the lower glass base (17% -> 26%)
  const dashboardFillLevel = useMemo(() => {
    const score =
      0.16 +
      Math.min(activeCollaboratorsCount, 4) * 0.015 +
      Math.min(documents.length, 8) * 0.004 +
      Math.min(liveWordCount, 400) * 0.00004;
    return Math.min(0.26, Math.max(0.17, score));
  }, [activeCollaboratorsCount, documents.length, liveWordCount]);

  return (
    <>
      <SculptedGlassVessel mode="dashboard" dashboardFillLevel={dashboardFillLevel}>
        {/* Floating Glass Pill Top-Bar Inside the Sculpted Glass Vessel */}
        <TopHeader
          isSidebarOpen={isSidebarOpen}
          onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
          activeWorkspace={activeWorkspace}
          activeDocument={activeDocument}
          saveStatus={saveStatus}
          syncLatencyMs={syncLatencyMs}
          collaborators={collaborators}
          documentCount={documents.length}
          activeWordCount={liveWordCount}
          activityTick={activityTick}
          userEmail={user.email ?? ''}
          userName={userName}
          onOpenQuickSwitcher={() => setIsQuickSwitcherOpen(true)}
          onOpenShareModal={() => setIsShareModalOpen(true)}
          onSignOut={async () => {
            await flushPendingSave();
            await onSignOut();
          }}
        />

        {/* Workspace Interior: Collapsible Left Sidebar + High-Contrast Smoked Obsidian Document Editor */}
        <div className="relative z-10 flex min-h-0 flex-1 gap-3 sm:gap-4 px-3 sm:px-4 pt-2 pb-3 sm:pb-4 overflow-hidden">
          <Sidebar
            isOpen={isSidebarOpen}
            onClose={() => setIsSidebarOpen(false)}
            workspaces={workspaces}
            activeWorkspace={activeWorkspace}
            isLoadingWorkspaces={isLoadingWorkspaces}
            onSelectWorkspace={handleSelectWorkspace}
            onOpenCreateWorkspace={() => setIsCreateWorkspaceOpen(true)}
            documents={documents}
            activeDocumentId={activeDocumentId}
            isLoadingDocuments={isLoadingDocuments}
            isCreatingDocument={isCreatingDocument}
            onSelectDocument={handleSelectDocument}
            onCreateDocument={handleCreateDocument}
            onDeleteDocument={handleDeleteDocument}
            onOpenQuickSwitcher={() => setIsQuickSwitcherOpen(true)}
            activeCollaboratorsCount={activeCollaboratorsCount}
            activeWordCount={liveWordCount}
            activityTick={activityTick}
            isReadOnly={isReadOnly}
          />

          <div className="amber-glass-card relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/25 bg-[#0B0A09]/88 backdrop-blur-2xl">
            <main className="relative z-10 flex flex-1 flex-col overflow-y-auto">
            {(workspaceError || documentsError) && (
              <div className="mx-auto mt-6 w-full max-w-[820px] px-6 sm:px-10">
                <div
                  role="alert"
                  className="flex items-center justify-between gap-4 rounded-2xl border border-[#EA580C]/45 bg-[#EA580C]/15 px-4 py-3 text-sm text-[#FED7AA]"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <AlertCircle className="h-4 w-4 shrink-0 text-[#FB923C]" aria-hidden="true" />
                    <span>{workspaceError ?? documentsError}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      workspaceError
                        ? loadWorkspaces()
                        : activeWorkspaceId && loadDocuments(activeWorkspaceId)
                    }
                    className="rounded-full bg-[#EA580C]/30 px-3.5 py-1 text-xs font-semibold text-white hover:bg-[#EA580C]/45 whitespace-nowrap cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              </div>
            )}

            <AnimatePresence mode="wait">
              {isLoadingWorkspaces ? (
                <motion.div
                  key="state-loading-workspaces"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-1 items-center justify-center p-8"
                >
                  <div className="flex items-center gap-3 text-sm text-[#A8A29E]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#F59E0B]" aria-hidden="true" />
                    <span>Loading your workspaces...</span>
                  </div>
                </motion.div>
              ) : !activeWorkspace ? (
                <motion.div
                  key="state-no-workspace"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 30 }}
                  className="flex flex-1 items-center justify-center p-8"
                >
                  <div className="max-w-md space-y-5 text-center">
                    <div className="mx-auto flex h-13 w-13 items-center justify-center rounded-full border border-white/25 bg-gradient-to-tr from-[#B45309]/30 to-[#FACC15]/20 text-[#FACC15]">
                      <FolderPlus className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-2">
                      <h1 className="text-2xl font-bold tracking-tight text-white">
                        Create your first workspace
                      </h1>
                      <p className="text-sm leading-relaxed text-[#A8A29E]">
                        Workspaces keep your team&apos;s pages, specs, and collaborator permissions
                        neatly organized in one shared adda.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsCreateWorkspaceOpen(true)}
                      className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#FACC15] px-6 py-2.5 text-sm font-bold text-[#0B0A09] shadow-[0_0_24px_rgba(245,158,11,0.36)] transition-all hover:brightness-110 whitespace-nowrap cursor-pointer"
                    >
                      <FolderPlus className="h-4 w-4" aria-hidden="true" />
                      <span>Create Workspace</span>
                    </button>
                  </div>
                </motion.div>
              ) : isLoadingDocuments ? (
                <motion.div
                  key="state-loading-docs"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="mx-auto w-full max-w-[820px] px-6 sm:px-10 lg:px-12 pt-12 space-y-6"
                >
                  <div className="h-10 w-2/3 animate-pulse rounded-xl bg-white/[0.06]" />
                  <div className="h-9 w-full animate-pulse rounded-xl bg-white/[0.04]" />
                  <div className="space-y-3 pt-2">
                    <div className="h-4 w-full animate-pulse rounded bg-white/[0.04]" />
                    <div className="h-4 w-5/6 animate-pulse rounded bg-white/[0.04]" />
                    <div className="h-4 w-4/6 animate-pulse rounded bg-white/[0.04]" />
                  </div>
                </motion.div>
              ) : !activeDocument ? (
                <motion.div
                  key="state-no-docs"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 30 }}
                  className="flex flex-1 items-center justify-center p-8"
                >
                  <div className="max-w-md space-y-5 text-center">
                    <div className="mx-auto flex h-13 w-13 items-center justify-center rounded-full border border-white/25 bg-gradient-to-tr from-[#D97706]/30 to-[#FEF3C7]/20 text-[#FACC15]">
                      <FilePlus2 className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-2">
                      <h1 className="text-2xl font-bold tracking-tight text-white">
                        {activeWorkspace.name} is empty
                      </h1>
                      <p className="text-sm leading-relaxed text-[#A8A29E]">
                        Create your first page to start drafting specifications, meeting notes, or
                        shared documentation.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isCreatingDocument}
                      onClick={handleCreateDocument}
                      className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#FACC15] px-6 py-2.5 text-sm font-bold text-[#0B0A09] shadow-[0_0_24px_rgba(245,158,11,0.36)] transition-all hover:brightness-110 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                    >
                      {isCreatingDocument ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>Create First Page</span>
                    </button>
                  </div>
                </motion.div>
              ) : (
                <DocumentEditor
                  key={activeDocument.id}
                  document={activeDocument}
                  currentUser={{
                    id: user.id,
                    email: selfEmail,
                    name: userName,
                    role: currentUserRole,
                  }}
                  saveStatus={saveStatus}
                  saveError={saveError}
                  onTitleChange={handleTitleChange}
                  onRemoteTitleSync={handleRemoteTitleSync}
                  onCollaborativeUpdate={handleCollaborativeUpdate}
                  onRemoteActivity={handleRemoteActivity}
                  onDocPresenceChange={setDocPresencePeers}
                  onManualSave={() => void flushPendingSave()}
                />
              )}
            </AnimatePresence>
            </main>
          </div>
        </div>
      </SculptedGlassVessel>

      <QuickSwitcherModal
        isOpen={isQuickSwitcherOpen}
        onClose={() => setIsQuickSwitcherOpen(false)}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        documents={documents}
        activeDocumentId={activeDocumentId}
        onSelectWorkspace={handleSelectWorkspace}
        onSelectDocument={handleSelectDocument}
        onCreateDocument={() => void handleCreateDocument()}
        onOpenCreateWorkspace={() => setIsCreateWorkspaceOpen(true)}
        onOpenShareModal={() => setIsShareModalOpen(true)}
        onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
      />

      <CreateWorkspaceModal
        isOpen={isCreateWorkspaceOpen}
        onClose={() => setIsCreateWorkspaceOpen(false)}
        onCreate={handleCreateWorkspace}
      />

      <ShareInviteModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        workspace={activeWorkspace}
        documentId={activeDocument?.id}
        documentTitle={activeDocument?.title}
        currentUserId={user.id}
        currentUserEmail={user.email}
        onMembersUpdated={() => {
          if (activeWorkspaceId) {
            void refreshWorkspaceMembers(activeWorkspaceId);
          }
        }}
      />
    </>
  );
}
