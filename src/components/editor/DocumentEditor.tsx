import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { motion } from 'motion/react';
import * as Y from 'yjs';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Collaboration from '@tiptap/extension-collaboration';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  AlertCircle,
  Bold,
  Check,
  Code2,
  Eye,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Redo2,
  Save,
  Undo2,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  countWords,
  documentContentToPlainText,
  plainTextToTipTapDoc,
} from '../../lib/documentContent';
import { base64ToUint8Array, uint8ArrayToBase64 } from '../../lib/yjsCodec';
import {
  deriveDisplayNameFromEmail,
  getCollaboratorColor,
  makeCollaboratorInitials,
} from '../../lib/collaboratorIdentity';
import {
  RemoteCursorsExtension,
  remoteCursorsPluginKey,
  type RemoteCursorState,
} from './RemoteCursorsExtension';
import type { SaveStatus, TipTapDocument, WorkspaceDocument } from '../../types/workspace';

export interface CollaborativePatch {
  content: TipTapDocument;
  yjs_state: string;
  wordCount: number;
}

export interface DocumentPeerPresence {
  userId: string;
  email: string;
  name: string;
  initials: string;
  color: string;
  role: string;
  isTyping: boolean;
}

export interface DocumentEditorProps {
  document: WorkspaceDocument;
  currentUser: {
    id: string;
    email: string;
    name?: string;
    role: string;
  };
  saveStatus: SaveStatus;
  saveError?: string | null;
  onTitleChange: (nextTitle: string) => void;
  onRemoteTitleSync?: (nextTitle: string) => void;
  onCollaborativeUpdate: (patch: CollaborativePatch) => void;
  onRemoteActivity?: (wordCount: number) => void;
  onDocPresenceChange?: (peers: DocumentPeerPresence[]) => void;
  onManualSave: () => void;
}

const CURSOR_BROADCAST_THROTTLE_MS = 45;
const TYPING_IDLE_TIMEOUT_MS = 1800;

function formatUpdatedTime(iso?: string): string {
  if (!iso) return 'Not saved yet';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Synced';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function resolveLegacyInitialContent(raw: WorkspaceDocument['content']): TipTapDocument | null {
  if (!raw) return null;

  if (typeof raw === 'object' && 'type' in raw && raw.type === 'doc') {
    const plain = documentContentToPlainText(raw).trim();
    if (!plain) return null;
    return raw as TipTapDocument;
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed) as TipTapDocument;
        if (parsed && parsed.type === 'doc') {
          const plain = documentContentToPlainText(parsed).trim();
          return plain ? parsed : null;
        }
      } catch {
        // Fall through to plain text conversion
      }
    }
    return plainTextToTipTapDoc(trimmed);
  }

  return null;
}

export function DocumentEditor({
  document: activeDoc,
  currentUser,
  saveStatus,
  saveError = null,
  onTitleChange,
  onRemoteTitleSync,
  onCollaborativeUpdate,
  onRemoteActivity,
  onDocPresenceChange,
  onManualSave,
}: DocumentEditorProps) {
  const isReadOnly = currentUser.role.toLowerCase() === 'viewer';
  const selfName = deriveDisplayNameFromEmail(currentUser.email, currentUser.name);
  const selfColor = getCollaboratorColor(currentUser.id || currentUser.email);
  const selfInitials = makeCollaboratorInitials(selfName, currentUser.email);

  const [localTitle, setLocalTitle] = useState(activeDoc.title || '');
  const [wordCount, setWordCount] = useState(() =>
    countWords(documentContentToPlainText(activeDoc.content))
  );
  const [charCount, setCharCount] = useState(() =>
    documentContentToPlainText(activeDoc.content).length
  );
  const [isChannelLive, setIsChannelLive] = useState(false);
  const [, setToolbarTick] = useState(0);

  const clientIdRef = useRef<string>(
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
  const channelRef = useRef<RealtimeChannel | null>(null);
  const isSubscribedRef = useRef(false);
  const pendingBroadcastsRef = useRef<string[]>([]);
  const remoteCursorsRef = useRef<Map<string, RemoteCursorState>>(new Map());
  const isTypingRef = useRef(false);
  const typingTimerRef = useRef<number | null>(null);
  const lastCursorSentAtRef = useRef<number>(0);

  // Latest prop/callback refs for stable listeners
  const onCollaborativeUpdateRef = useRef(onCollaborativeUpdate);
  const onRemoteActivityRef = useRef(onRemoteActivity);
  const onRemoteTitleSyncRef = useRef(onRemoteTitleSync);
  const onDocPresenceChangeRef = useRef(onDocPresenceChange);
  const onManualSaveRef = useRef(onManualSave);
  const selfIdentityRef = useRef({
    userId: currentUser.id,
    email: currentUser.email,
    name: selfName,
    initials: selfInitials,
    color: selfColor,
    role: currentUser.role,
  });

  onCollaborativeUpdateRef.current = onCollaborativeUpdate;
  onRemoteActivityRef.current = onRemoteActivity;
  onRemoteTitleSyncRef.current = onRemoteTitleSync;
  onDocPresenceChangeRef.current = onDocPresenceChange;
  onManualSaveRef.current = onManualSave;
  selfIdentityRef.current = {
    userId: currentUser.id,
    email: currentUser.email,
    name: selfName,
    initials: selfInitials,
    color: selfColor,
    role: currentUser.role,
  };

  // Create a dedicated Y.Doc per document ID and hydrate immediately from Supabase `yjs_state`
  const { ydoc, hydratedFromYjs } = useMemo(() => {
    const doc = new Y.Doc();
    let hydrated = false;
    if (activeDoc.yjs_state) {
      const stateBytes = base64ToUint8Array(activeDoc.yjs_state);
      if (stateBytes && stateBytes.byteLength > 0) {
        try {
          Y.applyUpdate(doc, stateBytes, 'initial-hydration');
          hydrated = true;
        } catch {
          hydrated = false;
        }
      }
    }
    return { ydoc: doc, hydratedFromYjs: hydrated };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDoc.id]);

  // Ref for mounted TipTap editor
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);

  const pushRemoteCursorsToEditor = useCallback(() => {
    const ed = editorRef.current;
    if (!ed || ed.isDestroyed) return;
    try {
      const tr = ed.state.tr.setMeta(remoteCursorsPluginKey, new Map(remoteCursorsRef.current));
      ed.view.dispatch(tr);
    } catch {
      // Ignore transient view unmount race
    }
  }, []);

  const trackSelfPresence = useCallback((typing: boolean) => {
    isTypingRef.current = typing;
    if (!channelRef.current || !isSubscribedRef.current) return;
    const identity = selfIdentityRef.current;
    void channelRef.current.track({
      userId: identity.userId,
      email: identity.email,
      name: identity.name,
      initials: identity.initials,
      color: identity.color,
      role: identity.role,
      isTyping: typing,
      online_at: new Date().toISOString(),
    });
  }, []);

  const bumpLocalTypingPulse = useCallback(() => {
    if (!isTypingRef.current) {
      trackSelfPresence(true);
    }
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
    }
    typingTimerRef.current = window.setTimeout(() => {
      typingTimerRef.current = null;
      if (isTypingRef.current) {
        trackSelfPresence(false);
      }
    }, TYPING_IDLE_TIMEOUT_MS);
  }, [trackSelfPresence]);

  const broadcastSelection = useCallback((force = false) => {
    const ed = editorRef.current;
    if (!ed || ed.isDestroyed || !channelRef.current || !isSubscribedRef.current) return;
    const now = performance.now();
    if (!force && now - lastCursorSentAtRef.current < CURSOR_BROADCAST_THROTTLE_MS) {
      return;
    }
    lastCursorSentAtRef.current = now;

    const { from, to } = ed.state.selection;
    const identity = selfIdentityRef.current;

    void channelRef.current.send({
      type: 'broadcast',
      event: 'cursor-update',
      payload: {
        sender: clientIdRef.current,
        userId: identity.userId,
        name: identity.name,
        email: identity.email,
        color: identity.color,
        from,
        to,
      },
    });
  }, []);

  // Configure TipTap v3 + Yjs Collaboration + Live Remote Cursor Carets
  const editor = useEditor(
    {
      editable: !isReadOnly,
      extensions: [
        StarterKit.configure({
          undoRedo: false,
          heading: {
            levels: [1, 2, 3],
          },
        }),
        Placeholder.configure({
          placeholder: isReadOnly
            ? 'This page is empty.'
            : 'Start writing your notes, specification, or team agenda...',
        }),
        Collaboration.configure({
          document: ydoc,
        }),
        RemoteCursorsExtension,
      ],
      editorProps: {
        attributes: {
          class: 'baithak-tiptap',
          spellcheck: 'true',
          'aria-label': 'Collaborative document editor',
        },
      },
      onTransaction: ({ editor: currentEditor }) => {
        setToolbarTick((t) => (t + 1) % 1_000_000);
        const text = currentEditor.getText();
        setWordCount(countWords(text));
        setCharCount(text.length);
      },
      onSelectionUpdate: () => {
        broadcastSelection(false);
      },
      onFocus: () => {
        broadcastSelection(true);
      },
    },
    [ydoc]
  );

  editorRef.current = editor;

  // Dynamically enforce Viewer read-only mode whenever role updates
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.setEditable(!isReadOnly);
  }, [editor, isReadOnly]);

  // Update presence role payload if currentUser.role changes while channel is live
  useEffect(() => {
    if (isSubscribedRef.current) {
      trackSelfPresence(isTypingRef.current);
    }
  }, [currentUser.role, currentUser.email, selfName, selfColor, trackSelfPresence]);

  // Seed Y.Doc from legacy JSON/text once if `yjs_state` was not yet stored
  const legacySeededRef = useRef(false);
  useEffect(() => {
    if (!editor || hydratedFromYjs || legacySeededRef.current) return;
    legacySeededRef.current = true;

    const fragment = ydoc.getXmlFragment('default');
    if (fragment.length > 0) return;

    const legacyDoc = resolveLegacyInitialContent(activeDoc.content);
    if (legacyDoc) {
      ydoc.transact(() => {
        editor.commands.setContent(legacyDoc, { emitUpdate: false });
      }, 'legacy-seed');
    }

    const text = editor.getText();
    setWordCount(countWords(text));
    setCharCount(text.length);
  }, [editor, ydoc, hydratedFromYjs, activeDoc.content]);

  // Sync live stats right after hydration
  useEffect(() => {
    if (!editor) return;
    const text = editor.getText();
    const words = countWords(text);
    setWordCount(words);
    setCharCount(text.length);
    onRemoteActivityRef.current?.(words);
  }, [editor]);

  // Subscribe to Supabase Realtime channel `baithak-doc:${activeDoc.id}` (Yjs Broadcast + Cursors + Presence)
  useEffect(() => {
    const clientId = clientIdRef.current;
    const currentUserId = selfIdentityRef.current.userId;

    const handleYjsUpdate = (update: Uint8Array, origin: unknown) => {
      const currentEditor = editorRef.current;

      if (origin === 'initial-hydration' || origin === 'legacy-seed') {
        return;
      }

      if (origin === 'remote') {
        if (currentEditor) {
          onRemoteActivityRef.current?.(countWords(currentEditor.getText()));
        }
        return;
      }

      // Local edit: trigger live typing presence ring
      bumpLocalTypingPulse();

      // Encode binary Uint8Array delta to Base64 and broadcast over Supabase Realtime
      const encodedDelta = uint8ArrayToBase64(update);
      if (encodedDelta) {
        if (channelRef.current && isSubscribedRef.current) {
          void channelRef.current.send({
            type: 'broadcast',
            event: 'yjs-update',
            payload: {
              update: encodedDelta,
              sender: clientId,
            },
          });
        } else {
          pendingBroadcastsRef.current.push(encodedDelta);
        }
      }

      // Also broadcast updated cursor position right after edit
      broadcastSelection(false);

      // Encode full Yjs state + TipTap JSON for 1.5s debounced persistence to Supabase `documents`
      const fullStateBase64 = uint8ArrayToBase64(Y.encodeStateAsUpdate(ydoc));
      const jsonContent: TipTapDocument = currentEditor
        ? (currentEditor.getJSON() as TipTapDocument)
        : plainTextToTipTapDoc('');
      const words = currentEditor ? countWords(currentEditor.getText()) : 0;

      onCollaborativeUpdateRef.current({
        content: jsonContent,
        yjs_state: fullStateBase64,
        wordCount: words,
      });
    };

    ydoc.on('update', handleYjsUpdate);

    if (!supabase) {
      return () => {
        ydoc.off('update', handleYjsUpdate);
      };
    }

    const client = supabase;
    const channel = client.channel(`baithak-doc:${activeDoc.id}`, {
      config: {
        broadcast: {
          self: false,
        },
        presence: {
          key: currentUserId,
        },
      },
    });
    channelRef.current = channel;
    isSubscribedRef.current = false;

    const syncPresenceList = () => {
      const state = channel.presenceState<{
        userId?: string;
        email?: string;
        name?: string;
        initials?: string;
        color?: string;
        role?: string;
        isTyping?: boolean;
      }>();

      const peers: DocumentPeerPresence[] = [];
      const activeUserIds = new Set<string>();

      for (const [key, entries] of Object.entries(state)) {
        const latest = entries[entries.length - 1];
        const uid = latest?.userId || key;
        const email = latest?.email || '';
        const name = latest?.name || deriveDisplayNameFromEmail(email);
        const color = latest?.color || getCollaboratorColor(uid || email);
        const initials = latest?.initials || makeCollaboratorInitials(name, email);
        const role = latest?.role || 'editor';
        const isTyping = entries.some((entry) => Boolean(entry?.isTyping));

        activeUserIds.add(uid);
        peers.push({
          userId: uid,
          email,
          name,
          initials,
          color,
          role,
          isTyping,
        });
      }

      // Prune remote cursors for peers who disconnected from this document channel
      let pruned = false;
      remoteCursorsRef.current.forEach((cursor, mapKey) => {
        if (!activeUserIds.has(cursor.userId)) {
          remoteCursorsRef.current.delete(mapKey);
          pruned = true;
        }
      });
      if (pruned) {
        pushRemoteCursorsToEditor();
      }

      onDocPresenceChangeRef.current?.(peers);
    };

    channel
      .on('presence', { event: 'sync' }, syncPresenceList)
      .on('presence', { event: 'join' }, () => {
        syncPresenceList();
        // Share current selection so newly joined collaborators see our caret immediately
        broadcastSelection(true);
      })
      .on('presence', { event: 'leave' }, syncPresenceList)
      .on('broadcast', { event: 'yjs-update' }, ({ payload }) => {
        if (!payload || typeof payload !== 'object') return;
        const record = payload as { update?: unknown; sender?: unknown };
        if (record.sender === clientId || typeof record.update !== 'string') return;
        const decoded = base64ToUint8Array(record.update);
        if (decoded && decoded.byteLength > 0) {
          Y.applyUpdate(ydoc, decoded, 'remote');
        }
      })
      .on('broadcast', { event: 'yjs-sync-request' }, ({ payload }) => {
        const record = payload as { sender?: unknown } | null;
        if (record?.sender === clientId) return;
        const fullState = Y.encodeStateAsUpdate(ydoc);
        if (fullState.byteLength > 2 && isSubscribedRef.current) {
          void channel.send({
            type: 'broadcast',
            event: 'yjs-sync-state',
            payload: {
              state: uint8ArrayToBase64(fullState),
              sender: clientId,
            },
          });
        }
        broadcastSelection(true);
      })
      .on('broadcast', { event: 'yjs-sync-state' }, ({ payload }) => {
        if (!payload || typeof payload !== 'object') return;
        const record = payload as { state?: unknown; sender?: unknown };
        if (record.sender === clientId || typeof record.state !== 'string') return;
        const decoded = base64ToUint8Array(record.state);
        if (decoded && decoded.byteLength > 0) {
          Y.applyUpdate(ydoc, decoded, 'remote');
        }
      })
      .on('broadcast', { event: 'cursor-update' }, ({ payload }) => {
        if (!payload || typeof payload !== 'object') return;
        const record = payload as {
          sender?: unknown;
          userId?: unknown;
          name?: unknown;
          email?: unknown;
          color?: unknown;
          from?: unknown;
          to?: unknown;
        };
        if (record.sender === clientId) return;
        if (typeof record.from !== 'number' || typeof record.to !== 'number') return;

        const peerId =
          typeof record.userId === 'string' && record.userId.length > 0
            ? record.userId
            : String(record.sender ?? 'peer');
        const email = typeof record.email === 'string' ? record.email : '';
        const name =
          typeof record.name === 'string' && record.name.trim().length > 0
            ? record.name
            : deriveDisplayNameFromEmail(email);
        const color =
          typeof record.color === 'string' && record.color.startsWith('#')
            ? record.color
            : getCollaboratorColor(peerId);

        remoteCursorsRef.current.set(peerId, {
          userId: peerId,
          name,
          email,
          color,
          from: record.from,
          to: record.to,
          updatedAt: Date.now(),
        });
        pushRemoteCursorsToEditor();
      })
      .on('broadcast', { event: 'title-update' }, ({ payload }) => {
        if (!payload || typeof payload !== 'object') return;
        const record = payload as { title?: unknown; sender?: unknown };
        if (record.sender === clientId || typeof record.title !== 'string') return;
        setLocalTitle(record.title);
        onRemoteTitleSyncRef.current?.(record.title);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          isSubscribedRef.current = true;
          setIsChannelLive(true);

          // Track live document presence immediately
          trackSelfPresence(false);

          // Flush any local deltas queued before WebSocket handshake completed
          if (pendingBroadcastsRef.current.length > 0) {
            const queued = pendingBroadcastsRef.current.splice(0);
            for (const encoded of queued) {
              void channel.send({
                type: 'broadcast',
                event: 'yjs-update',
                payload: { update: encoded, sender: clientId },
              });
            }
          }

          // Request unsaved in-flight CRDT state & remote cursors from connected peers
          void channel.send({
            type: 'broadcast',
            event: 'yjs-sync-request',
            payload: { sender: clientId },
          });
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          isSubscribedRef.current = false;
          setIsChannelLive(false);
        }
      });

    return () => {
      ydoc.off('update', handleYjsUpdate);
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }
      isTypingRef.current = false;
      isSubscribedRef.current = false;
      setIsChannelLive(false);
      remoteCursorsRef.current.clear();
      channelRef.current = null;
      onDocPresenceChangeRef.current?.([]);
      void client.removeChannel(channel);
    };
  }, [
    activeDoc.id,
    ydoc,
    bumpLocalTypingPulse,
    broadcastSelection,
    pushRemoteCursorsToEditor,
    trackSelfPresence,
  ]);

  // Cmd/Ctrl + S manual save shortcut (disabled in Viewer mode)
  useEffect(() => {
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (!isReadOnly) {
          onManualSaveRef.current();
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isReadOnly]);

  function handleTitleInput(next: string) {
    if (isReadOnly) return;
    setLocalTitle(next);
    bumpLocalTypingPulse();
    onTitleChange(next);
    if (channelRef.current && isSubscribedRef.current) {
      void channelRef.current.send({
        type: 'broadcast',
        event: 'title-update',
        payload: {
          title: next,
          sender: clientIdRef.current,
        },
      });
    }
  }

  function handleTitleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!isReadOnly) {
        editor?.commands.focus('start');
      }
    }
  }

  const toolbarBtnBase =
    'inline-flex h-8 w-8 items-center justify-center rounded-xl transition-all duration-150 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed';

  function toolbarBtnClass(isActive: boolean) {
    return `${toolbarBtnBase} ${
      isActive
        ? 'border border-[#F59E0B]/60 bg-gradient-to-tr from-[#B45309]/45 to-[#FACC15]/25 text-[#FFFBEB] shadow-[0_0_14px_rgba(245,158,11,0.28)]'
        : 'border border-transparent text-[#A8A29E] hover:bg-white/[0.08] hover:text-[#FFFBEB]'
    }`;
  }

  return (
    <motion.div
      key={activeDoc.id}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ type: 'spring', stiffness: 320, damping: 30 }}
      className="mx-auto flex w-full max-w-[840px] flex-1 flex-col px-6 sm:px-10 lg:px-12 pt-8 pb-14"
    >
      {/* Save Error Banner */}
      {saveStatus === 'error' && saveError && !isReadOnly && (
        <div
          role="alert"
          className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-[#EA580C]/45 bg-[#EA580C]/15 px-4 py-3 text-sm text-[#FED7AA]"
        >
          <span className="inline-flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#FB923C]" aria-hidden="true" />
            <span>Could not sync changes: {saveError}</span>
          </span>
          <button
            type="button"
            onClick={onManualSave}
            className="rounded-full bg-[#EA580C]/30 px-3.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#EA580C]/45 whitespace-nowrap cursor-pointer"
          >
            Retry Save
          </button>
        </div>
      )}

      {/* Editable Page Title (Read-only for Viewers) */}
      <input
        type="text"
        value={localTitle}
        readOnly={isReadOnly}
        onChange={(e) => handleTitleInput(e.target.value)}
        onKeyDown={handleTitleKeyDown}
        placeholder="Untitled Page"
        aria-label="Page title"
        className={`w-full bg-transparent font-[var(--font-display)] text-3xl sm:text-4xl font-bold tracking-tight text-white placeholder-[#44403C] focus:outline-none ${
          isReadOnly ? 'cursor-default' : ''
        }`}
      />

      {/* Viewer Read-Only Banner OR Sticky Glassmorphic TipTap + Yjs Formatting Toolbar */}
      {isReadOnly ? (
        <div
          role="status"
          className="sticky top-3 z-20 mt-5 mb-6 flex items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-[#070605]/84 px-4 py-2.5 text-xs text-[#FEF3C7] backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,251,235,0.14)]"
        >
          <span className="inline-flex items-center gap-2">
            <Eye className="h-4 w-4 shrink-0 text-[#FACC15]" aria-hidden="true" />
            <span>
              <strong className="font-semibold text-white">Viewer mode</strong> · You have read-only
              access to this workspace.
            </span>
          </span>
          {isChannelLive && (
            <span className="font-mono text-[11px] text-[#FACC15] whitespace-nowrap">
              Live updates on
            </span>
          )}
        </div>
      ) : (
        <div className="sticky top-3 z-20 mt-5 mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/20 bg-[#070605]/82 px-2.5 py-1.5 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,251,235,0.16),0_12px_32px_rgba(0,0,0,0.45)]">
          <div
            className="flex flex-wrap items-center gap-1"
            role="toolbar"
            aria-label="Rich-text formatting"
          >
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleBold().run()}
              disabled={!editor}
              title="Bold (Ctrl+B)"
              aria-label="Bold"
              aria-pressed={editor?.isActive('bold') ?? false}
              className={toolbarBtnClass(editor?.isActive('bold') ?? false)}
            >
              <Bold className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleItalic().run()}
              disabled={!editor}
              title="Italic (Ctrl+I)"
              aria-label="Italic"
              aria-pressed={editor?.isActive('italic') ?? false}
              className={toolbarBtnClass(editor?.isActive('italic') ?? false)}
            >
              <Italic className="h-4 w-4" aria-hidden="true" />
            </button>

            <span className="mx-1 h-4 w-[1px] bg-white/15" aria-hidden="true" />

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
              disabled={!editor}
              title="Heading 1"
              aria-label="Heading 1"
              aria-pressed={editor?.isActive('heading', { level: 1 }) ?? false}
              className={toolbarBtnClass(editor?.isActive('heading', { level: 1 }) ?? false)}
            >
              <Heading1 className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
              disabled={!editor}
              title="Heading 2"
              aria-label="Heading 2"
              aria-pressed={editor?.isActive('heading', { level: 2 }) ?? false}
              className={toolbarBtnClass(editor?.isActive('heading', { level: 2 }) ?? false)}
            >
              <Heading2 className="h-4 w-4" aria-hidden="true" />
            </button>

            <span className="mx-1 h-4 w-[1px] bg-white/15" aria-hidden="true" />

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleBulletList().run()}
              disabled={!editor}
              title="Bullet List"
              aria-label="Bullet List"
              aria-pressed={editor?.isActive('bulletList') ?? false}
              className={toolbarBtnClass(editor?.isActive('bulletList') ?? false)}
            >
              <List className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleOrderedList().run()}
              disabled={!editor}
              title="Numbered List"
              aria-label="Numbered List"
              aria-pressed={editor?.isActive('orderedList') ?? false}
              className={toolbarBtnClass(editor?.isActive('orderedList') ?? false)}
            >
              <ListOrdered className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
              disabled={!editor}
              title="Code Block"
              aria-label="Code Block"
              aria-pressed={editor?.isActive('codeBlock') ?? false}
              className={toolbarBtnClass(editor?.isActive('codeBlock') ?? false)}
            >
              <Code2 className="h-4 w-4" aria-hidden="true" />
            </button>

            <span className="mx-1 h-4 w-[1px] bg-white/15" aria-hidden="true" />

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().undo().run()}
              disabled={!editor || !editor.can().undo()}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className={toolbarBtnClass(false)}
            >
              <Undo2 className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().redo().run()}
              disabled={!editor || !editor.can().redo()}
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
              className={toolbarBtnClass(false)}
            >
              <Redo2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Manual Save / Synced Trigger */}
          <button
            type="button"
            onClick={onManualSave}
            disabled={saveStatus === 'saving'}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/18 bg-white/[0.04] px-3 py-1 text-xs font-medium text-[#E7E5E4] transition-colors hover:border-[#F59E0B]/60 hover:bg-white/[0.08] hover:text-[#FFFBEB] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {saveStatus === 'saving' ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FACC15]" aria-hidden="true" />
                <span>Syncing...</span>
              </>
            ) : saveStatus === 'saved' ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#FACC15]" aria-hidden="true" />
                <span>Synced</span>
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Real-Time Collaborative TipTap + Yjs Rich-Text Canvas */}
      <div
        className="flex-1 pt-2"
        onClick={() => {
          if (!isReadOnly) editor?.commands.focus();
        }}
      >
        <EditorContent editor={editor} />
      </div>

      {/* Quiet Unboxed Document Metadata Footer */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/12 pt-4 text-xs text-[#A8A29E]">
        <div className="flex items-center gap-2 font-mono tabular-nums">
          <span>{wordCount} words</span>
          <span aria-hidden="true">·</span>
          <span>{charCount} characters</span>
          {isChannelLive && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#FACC15]">Live CRDT Sync</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2 font-mono tabular-nums">
          <span>Updated {formatUpdatedTime(activeDoc.updated_at ?? activeDoc.created_at)}</span>
        </div>
      </div>
    </motion.div>
  );
}
