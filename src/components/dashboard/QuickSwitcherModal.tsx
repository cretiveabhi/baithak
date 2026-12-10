import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  FilePlus2,
  FileText,
  FolderKanban,
  FolderPlus,
  PanelLeft,
  Search,
  Share2,
} from 'lucide-react';
import type { Workspace, WorkspaceDocument } from '../../types/workspace';

interface QuickSwitcherModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspaces: Workspace[];
  activeWorkspaceId: string | null;
  documents: WorkspaceDocument[];
  activeDocumentId: string | null;
  onSelectWorkspace: (workspaceId: string) => void;
  onSelectDocument: (documentId: string) => void;
  onCreateDocument: () => void;
  onOpenCreateWorkspace: () => void;
  onOpenShareModal: () => void;
  onToggleSidebar: () => void;
}

interface SwitcherItem {
  id: string;
  section: 'Pages' | 'Workspaces' | 'Actions';
  label: string;
  hint?: string;
  icon: 'page' | 'workspace' | 'new-page' | 'new-workspace' | 'invite' | 'sidebar';
  onSelect: () => void;
}

export function QuickSwitcherModal({
  isOpen,
  onClose,
  workspaces,
  activeWorkspaceId,
  documents,
  activeDocumentId,
  onSelectWorkspace,
  onSelectDocument,
  onCreateDocument,
  onOpenCreateWorkspace,
  onOpenShareModal,
  onToggleSidebar,
}: QuickSwitcherModalProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setSelectedIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  const items = useMemo<SwitcherItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: SwitcherItem[] = [];

    for (const doc of documents) {
      const title = doc.title?.trim() || 'Untitled Page';
      if (!q || title.toLowerCase().includes(q)) {
        list.push({
          id: `doc-${doc.id}`,
          section: 'Pages',
          label: title,
          hint: doc.id === activeDocumentId ? 'Open' : 'Jump to page',
          icon: 'page',
          onSelect: () => {
            onSelectDocument(doc.id);
            onClose();
          },
        });
      }
    }

    for (const ws of workspaces) {
      if (!q || ws.name.toLowerCase().includes(q)) {
        list.push({
          id: `ws-${ws.id}`,
          section: 'Workspaces',
          label: ws.name,
          hint: ws.id === activeWorkspaceId ? 'Current' : 'Switch workspace',
          icon: 'workspace',
          onSelect: () => {
            onSelectWorkspace(ws.id);
            onClose();
          },
        });
      }
    }

    const actions: SwitcherItem[] = [
      {
        id: 'action-new-page',
        section: 'Actions',
        label: 'Create New Page',
        hint: 'Add to current workspace',
        icon: 'new-page',
        onSelect: () => {
          onClose();
          onCreateDocument();
        },
      },
      {
        id: 'action-new-workspace',
        section: 'Actions',
        label: 'Create New Workspace',
        hint: 'Assigns you as owner',
        icon: 'new-workspace',
        onSelect: () => {
          onClose();
          onOpenCreateWorkspace();
        },
      },
      {
        id: 'action-invite',
        section: 'Actions',
        label: 'Invite Collaborators',
        hint: 'Share workspace link',
        icon: 'invite',
        onSelect: () => {
          onClose();
          onOpenShareModal();
        },
      },
      {
        id: 'action-sidebar',
        section: 'Actions',
        label: 'Toggle Sidebar',
        hint: 'Collapse or expand navigation',
        icon: 'sidebar',
        onSelect: () => {
          onClose();
          onToggleSidebar();
        },
      },
    ];

    for (const action of actions) {
      if (
        !q ||
        action.label.toLowerCase().includes(q) ||
        (action.hint && action.hint.toLowerCase().includes(q))
      ) {
        list.push(action);
      }
    }

    return list;
  }, [
    query,
    documents,
    activeDocumentId,
    workspaces,
    activeWorkspaceId,
    onSelectDocument,
    onSelectWorkspace,
    onCreateDocument,
    onOpenCreateWorkspace,
    onOpenShareModal,
    onToggleSidebar,
    onClose,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setSelectedIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setSelectedIndex((prev) =>
          items.length ? (prev - 1 + items.length) % items.length : 0
        );
      } else if (event.key === 'Enter' && items[selectedIndex]) {
        event.preventDefault();
        items[selectedIndex].onSelect();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, items, selectedIndex, onClose]);

  function renderIcon(kind: SwitcherItem['icon']) {
    switch (kind) {
      case 'page':
        return <FileText className="h-4 w-4 text-[#FACC15]" aria-hidden="true" />;
      case 'workspace':
        return <FolderKanban className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />;
      case 'new-page':
        return <FilePlus2 className="h-4 w-4 text-[#FACC15]" aria-hidden="true" />;
      case 'new-workspace':
        return <FolderPlus className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />;
      case 'invite':
        return <Share2 className="h-4 w-4 text-[#FEF3C7]" aria-hidden="true" />;
      case 'sidebar':
        return <PanelLeft className="h-4 w-4 text-[#A8A29E]" aria-hidden="true" />;
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Quick switcher"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#070605]/75 backdrop-blur-md"
            aria-hidden="true"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -10 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="amber-glass-card relative z-10 w-full max-w-xl overflow-hidden rounded-3xl border border-white/25 bg-[#0B0A09]/92 backdrop-blur-2xl shadow-[0_32px_96px_rgba(0,0,0,0.85)]"
          >
            {/* Search Input */}
            <div className="flex items-center gap-3 border-b border-white/12 px-5 py-4">
              <Search className="h-4 w-4 shrink-0 text-[#FACC15]" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to a page, switch workspace, or run an action..."
                aria-label="Search pages, workspaces, and actions"
                className="w-full bg-transparent text-sm sm:text-[15px] text-white placeholder-[#78716C] focus:outline-none"
              />
              <kbd className="hidden sm:inline-block rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 font-mono text-[10px] text-[#A8A29E]">
                ESC
              </kbd>
            </div>

            {/* Filtered Results */}
            <div className="max-h-[54vh] overflow-y-auto p-2.5">
              {items.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#78716C]">
                  No pages, workspaces, or actions match &ldquo;{query}&rdquo;.
                </div>
              ) : (
                <ul className="space-y-1">
                  {items.map((item, idx) => {
                    const isFocused = idx === selectedIndex;
                    const showSectionHeader =
                      idx === 0 || items[idx - 1].section !== item.section;

                    return (
                      <li key={item.id}>
                        {showSectionHeader && (
                          <p className="px-3 pt-2.5 pb-1 text-[11px] font-medium text-[#78716C]">
                            {item.section}
                          </p>
                        )}
                        <button
                          type="button"
                          onMouseEnter={() => setSelectedIndex(idx)}
                          onClick={item.onSelect}
                          className="relative flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors cursor-pointer"
                        >
                          {isFocused && (
                            <motion.span
                              layoutId="quickSwitcherHighlight"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                              className="pointer-events-none absolute inset-0 rounded-xl border border-[#F59E0B]/40 bg-gradient-to-r from-[#B45309]/35 via-[#F59E0B]/22 to-[#FACC15]/16"
                            />
                          )}
                          <span className="relative z-10 flex min-w-0 items-center gap-3">
                            {renderIcon(item.icon)}
                            <span className="truncate font-medium text-white">
                              {item.label}
                            </span>
                          </span>
                          {item.hint && (
                            <span className="relative z-10 text-xs text-[#A8A29E] whitespace-nowrap shrink-0">
                              {item.hint}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Subtle Keyboard Hint Footer */}
            <div className="flex items-center justify-between border-t border-white/12 bg-[#070605]/55 px-5 py-2.5 font-mono text-[11px] text-[#78716C]">
              <span>↑↓ Navigate · Enter Select</span>
              <span>बैTHAK Quick Switcher</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
