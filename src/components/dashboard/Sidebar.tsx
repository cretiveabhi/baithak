import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronsUpDown,
  FileText,
  FolderPlus,
  Loader2,
  PanelLeftClose,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { BrandMark } from '../BrandMark';
import { LiveAddaFillGauge } from '../liquid/LiveAddaFillGauge';
import type { Workspace, WorkspaceDocument } from '../../types/workspace';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  isLoadingWorkspaces: boolean;
  onSelectWorkspace: (workspaceId: string) => void;
  onOpenCreateWorkspace: () => void;
  documents: WorkspaceDocument[];
  activeDocumentId: string | null;
  isLoadingDocuments: boolean;
  isCreatingDocument: boolean;
  onSelectDocument: (documentId: string) => void;
  onCreateDocument: () => void;
  onDeleteDocument: (documentId: string) => Promise<void>;
  onOpenQuickSwitcher: () => void;
  activeCollaboratorsCount: number;
  activeWordCount: number;
  activityTick: number;
  isReadOnly?: boolean;
}

export function Sidebar({
  isOpen,
  onClose,
  workspaces,
  activeWorkspace,
  isLoadingWorkspaces,
  onSelectWorkspace,
  onOpenCreateWorkspace,
  documents,
  activeDocumentId,
  isLoadingDocuments,
  isCreatingDocument,
  onSelectDocument,
  onCreateDocument,
  onDeleteDocument,
  onOpenQuickSwitcher,
  activeCollaboratorsCount,
  activeWordCount,
  activityTick,
  isReadOnly = false,
}: SidebarProps) {
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const switcherRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (switcherRef.current && !switcherRef.current.contains(event.target as Node)) {
        setSwitcherOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const filteredDocuments = documents.filter((doc) => {
    if (!searchQuery.trim()) return true;
    return (doc.title || 'Untitled Page')
      .toLowerCase()
      .includes(searchQuery.trim().toLowerCase());
  });

  async function handleConfirmDelete(docId: string) {
    setDeletingId(docId);
    try {
      await onDeleteDocument(docId);
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  }

  return (
    <>
      {/* Mobile Drawer Backdrop */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 z-30 bg-[#070605]/75 backdrop-blur-sm lg:hidden"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      {/* Spring-Animated Collapsible Sidebar (stiffness: 320, damping: 30) */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.aside
            initial={{ x: -292, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -292, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            aria-label="Workspace navigation"
            className="amber-glass-card fixed inset-y-4 left-4 z-40 flex w-[272px] shrink-0 flex-col rounded-2xl border border-white/25 bg-[#0B0A09]/88 backdrop-blur-2xl lg:static lg:inset-auto lg:z-auto lg:h-full"
          >
            {/* Brand Header + Tagline + Collapse Toggle */}
            <div className="flex items-center justify-between gap-3 border-b border-white/12 px-4 py-3.5">
              <div className="min-w-0">
                <BrandMark size="md" />
                <p className="mt-0.5 truncate text-[11px] font-medium tracking-wide text-[#D6D3D1]/80">
                  Ideas का Naya Adda
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className="rounded-full p-1.5 text-[#A8A29E] transition-colors hover:bg-white/[0.08] hover:text-white shrink-0 cursor-pointer"
              >
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Workspace Switcher & Creator */}
            <div ref={switcherRef} className="relative border-b border-white/12 p-3">
              <button
                type="button"
                onClick={() => setSwitcherOpen((prev) => !prev)}
                disabled={isLoadingWorkspaces}
                aria-expanded={switcherOpen}
                aria-haspopup="listbox"
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/15 bg-[#070605]/75 px-3 py-2 text-left transition-colors hover:border-[#F59E0B]/55 cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">
                    {isLoadingWorkspaces
                      ? 'Loading workspaces...'
                      : activeWorkspace?.name ?? 'No workspace yet'}
                  </p>
                  <p className="truncate text-xs text-[#A8A29E]">
                    {activeWorkspace
                      ? `${activeWorkspace.role ?? 'owner'} · ${documents.length} ${
                          documents.length === 1 ? 'page' : 'pages'
                        }`
                      : 'Create a workspace to start'}
                  </p>
                </div>
                <ChevronsUpDown className="h-4 w-4 shrink-0 text-[#78716C]" aria-hidden="true" />
              </button>

              <AnimatePresence>
                {switcherOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                    role="listbox"
                    aria-label="Switch workspace"
                    className="absolute left-3 right-3 top-[calc(100%-2px)] z-30 rounded-2xl border border-white/25 bg-[#0B0A09]/95 p-1.5 backdrop-blur-2xl shadow-[0_20px_50px_rgba(0,0,0,0.8)]"
                  >
                    <div className="max-h-52 space-y-0.5 overflow-y-auto">
                      {workspaces.length === 0 ? (
                        <p className="px-2.5 py-2 text-xs text-[#78716C]">
                          No workspaces created yet.
                        </p>
                      ) : (
                        workspaces.map((ws) => {
                          const isSelected = ws.id === activeWorkspace?.id;
                          return (
                            <button
                              key={ws.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                onSelectWorkspace(ws.id);
                                setSwitcherOpen(false);
                              }}
                              className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-gradient-to-r from-[#D97706]/30 to-[#FACC15]/18 text-[#FFFBEB]'
                                  : 'text-[#E7E5E4] hover:bg-white/[0.06]'
                              }`}
                            >
                              <span className="truncate font-medium">{ws.name}</span>
                              {isSelected && (
                                <Check
                                  className="h-4 w-4 shrink-0 text-[#FACC15]"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>

                    <div className="mt-1.5 border-t border-white/12 pt-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSwitcherOpen(false);
                          onOpenCreateWorkspace();
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-medium text-[#FACC15] transition-colors hover:bg-[#F59E0B]/15 cursor-pointer"
                      >
                        <FolderPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>New Workspace</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* New Page Pill & Filter + Quick Switcher Hint */}
            <div className="space-y-2.5 p-3">
              <button
                type="button"
                onClick={onCreateDocument}
                disabled={!activeWorkspace || isCreatingDocument || isReadOnly}
                title={isReadOnly ? 'Viewers cannot create pages' : 'Create a new page'}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#FACC15] px-4 py-2 text-sm font-bold text-[#0B0A09] shadow-[0_0_22px_rgba(245,158,11,0.34)] transition-all duration-200 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap cursor-pointer"
              >
                {isCreatingDocument ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Creating Page...</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>New Page</span>
                  </>
                )}
              </button>

              <div className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#78716C]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter pages..."
                  aria-label="Filter pages"
                  className="w-full rounded-full border border-white/15 bg-[#070605]/75 pl-8.5 pr-12 py-1.5 text-xs text-white placeholder-[#57534E] focus:border-[#F59E0B] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={onOpenQuickSwitcher}
                  title="Open Quick Switcher (Ctrl+K)"
                  className="absolute right-2 rounded-full border border-white/15 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-[#A8A29E] transition-colors hover:text-[#FEF3C7] cursor-pointer"
                >
                  ⌘K
                </button>
              </div>
            </div>

            {/* Pages List with Glowing layoutId="activeJugTab" Pill */}
            <div className="flex-1 overflow-y-auto px-3 pb-3">
              <div className="mb-2 flex items-center justify-between px-2 text-xs text-[#A8A29E]">
                <span>Pages</span>
                <span className="font-mono tabular-nums">{filteredDocuments.length}</span>
              </div>

              {isLoadingDocuments ? (
                <div className="space-y-1.5">
                  {[0, 1, 2, 3].map((slot) => (
                    <div
                      key={slot}
                      className="h-9 w-full animate-pulse rounded-xl bg-white/[0.05]"
                    />
                  ))}
                </div>
              ) : !activeWorkspace ? (
                <div className="rounded-xl border border-white/12 bg-[#070605]/65 p-3 text-xs text-[#78716C]">
                  Create a workspace to organize pages.
                </div>
              ) : filteredDocuments.length === 0 ? (
                <div className="rounded-xl border border-white/12 bg-[#070605]/65 p-3.5 text-xs text-[#A8A29E] space-y-2">
                  <p>
                    {searchQuery.trim()
                      ? 'No pages match your search.'
                      : 'No pages inside this workspace yet.'}
                  </p>
                  {!searchQuery.trim() && (
                    <button
                      type="button"
                      onClick={onCreateDocument}
                      className="font-medium text-[#FACC15] hover:text-[#FEF3C7] cursor-pointer"
                    >
                      + Create your first page
                    </button>
                  )}
                </div>
              ) : (
                <ul className="space-y-1">
                  {filteredDocuments.map((doc) => {
                    const isActive = doc.id === activeDocumentId;
                    const isConfirming = confirmDeleteId === doc.id;
                    const isDeleting = deletingId === doc.id;

                    return (
                      <li key={doc.id} className="group relative">
                        {isConfirming ? (
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#EA580C]/45 bg-[#EA580C]/15 px-2.5 py-1.5 text-xs">
                            <span className="truncate text-[#FED7AA]">Delete page?</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => handleConfirmDelete(doc.id)}
                                className="rounded-full bg-[#EA580C] px-2.5 py-0.5 font-semibold text-white hover:bg-[#C2410C] cursor-pointer"
                              >
                                {isDeleting ? '...' : 'Delete'}
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-full px-2 py-0.5 text-[#E7E5E4] hover:bg-white/[0.08] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="relative flex items-center justify-between gap-1 rounded-full">
                            {isActive && (
                              <motion.div
                                layoutId="activeAmberTab"
                                transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                                className="pointer-events-none absolute inset-0 rounded-full border border-[#F59E0B]/60 bg-gradient-to-r from-[#B45309]/45 via-[#F59E0B]/30 to-[#FACC15]/22 shadow-[0_0_24px_rgba(245,158,11,0.32),inset_0_1px_0_rgba(255,251,235,0.3)]"
                              />
                            )}
                            <button
                              type="button"
                              onClick={() => onSelectDocument(doc.id)}
                              className={`relative z-10 flex min-w-0 flex-1 items-center gap-2.5 rounded-full px-3 py-2 text-left text-sm transition-colors cursor-pointer ${
                                isActive
                                  ? 'text-[#FFFBEB]'
                                  : 'text-[#A8A29E] hover:bg-white/[0.05] hover:text-white'
                              }`}
                            >
                              <FileText
                                className={`h-4 w-4 shrink-0 ${
                                  isActive ? 'text-[#FACC15]' : 'text-[#78716C]'
                                }`}
                                aria-hidden="true"
                              />
                              <span className="truncate font-medium">
                                {doc.title?.trim() || 'Untitled Page'}
                              </span>
                            </button>
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(doc.id)}
                                title="Delete page"
                                aria-label={`Delete ${doc.title || 'Untitled Page'}`}
                                className="relative z-10 mr-1.5 rounded-full p-1.5 text-[#78716C] opacity-0 transition-opacity hover:bg-[#EA580C]/20 hover:text-[#FB923C] group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Interactive Live Adda Fill Gauge */}
            <LiveAddaFillGauge
              variant="card"
              activeCollaborators={activeCollaboratorsCount}
              documentCount={documents.length}
              activeWordCount={activeWordCount}
              activityTick={activityTick}
            />
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
