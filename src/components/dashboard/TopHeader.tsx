import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  Command,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Share2,
} from 'lucide-react';
import { BrandMark } from '../BrandMark';
import { MagneticButton } from '../kinetic/MagneticButton';
import { LiveAddaFillGauge } from '../liquid/LiveAddaFillGauge';
import { hexToRgba } from '../../lib/collaboratorIdentity';
import type { SaveStatus, Workspace, WorkspaceDocument } from '../../types/workspace';

export interface CollaboratorPresence {
  id: string;
  name: string;
  email: string;
  role: string;
  initials: string;
  color: string;
  active: boolean;
  isTyping: boolean;
  isSelf?: boolean;
}

interface TopHeaderProps {
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  activeWorkspace: Workspace | null;
  activeDocument: WorkspaceDocument | null;
  saveStatus: SaveStatus;
  syncLatencyMs: number;
  collaborators: CollaboratorPresence[];
  documentCount: number;
  activeWordCount: number;
  activityTick: number;
  userEmail: string;
  userName?: string;
  onOpenQuickSwitcher: () => void;
  onOpenShareModal: () => void;
  onSignOut: () => Promise<void>;
}

function getInitials(name?: string, email?: string): string {
  if (name && name.trim().length > 0) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.trim().slice(0, 2).toUpperCase();
  }
  if (email) {
    return email.slice(0, 2).toUpperCase();
  }
  return 'BT';
}

export function TopHeader({
  isSidebarOpen,
  onToggleSidebar,
  activeWorkspace,
  activeDocument,
  saveStatus,
  syncLatencyMs,
  collaborators,
  documentCount,
  activeWordCount,
  activityTick,
  userEmail,
  userName,
  onOpenQuickSwitcher,
  onOpenShareModal,
  onSignOut,
}: TopHeaderProps) {
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function handleLogout() {
    setIsSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setIsSigningOut(false);
    }
  }

  const initials = getInitials(userName, userEmail);

  const pulseLabel =
    saveStatus === 'saving'
      ? 'Syncing...'
      : saveStatus === 'error'
        ? 'Sync retry'
        : saveStatus === 'saved'
          ? 'Synced'
          : `Synced · ${syncLatencyMs}ms`;

  const pulseDotColor =
    saveStatus === 'error'
      ? 'bg-[#EA580C]'
      : saveStatus === 'saving'
        ? 'bg-[#FACC15]'
        : saveStatus === 'saved'
          ? 'bg-[#FACC15]'
          : 'bg-[#F59E0B]';

  const visiblePresence = collaborators.slice(0, 4);
  const overflowCount = Math.max(0, collaborators.length - visiblePresence.length);

  return (
    <header className="relative z-20 flex shrink-0 justify-center px-3 sm:px-4 pt-3 pb-1">
      <div className="flex w-full max-w-[1360px] items-center justify-between gap-3 sm:gap-4 rounded-full border border-white/25 bg-[#0B0A09]/88 px-3 sm:px-4 py-2 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,251,235,0.22),0_16px_44px_rgba(0,0,0,0.58)]">
        {/* Left Zone: Sidebar toggle + बैTHAK & Ideas का Naya Adda + Workspace / Page Breadcrumb */}
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onToggleSidebar}
            title={isSidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            aria-label={isSidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/[0.05] text-[#E7E5E4] transition-colors hover:border-[#F59E0B]/60 hover:bg-white/[0.1] hover:text-[#FFFBEB] cursor-pointer"
          >
            {isSidebarOpen ? (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <div className="hidden sm:flex items-baseline gap-2 shrink-0">
            <BrandMark size="sm" />
            <span className="hidden lg:inline text-[11px] font-medium tracking-wide text-[#D6D3D1]/80 whitespace-nowrap">
              Ideas का Naya Adda
            </span>
          </div>

          <span
            className="hidden sm:inline-block h-4 w-[1px] bg-white/15 shrink-0"
            aria-hidden="true"
          />

          <nav
            aria-label="Document breadcrumb"
            className="flex min-w-0 items-center gap-2 text-xs sm:text-sm"
          >
            <span className="truncate max-w-[96px] sm:max-w-[140px] text-[#A8A29E]">
              {activeWorkspace?.name ?? 'Workspace'}
            </span>
            {activeDocument && (
              <>
                <span className="text-white/25" aria-hidden="true">
                  /
                </span>
                <span className="truncate max-w-[110px] sm:max-w-[190px] font-medium text-white">
                  {activeDocument.title?.trim() || 'Untitled Page'}
                </span>
              </>
            )}
          </nav>
        </div>

        {/* Right Zone: Live Adda Fill Pill + Live Sync + Presence + Cmd+K + Magnetic Invite Pill + Profile */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Interactive Mini Adda Fill Gauge */}
          <LiveAddaFillGauge
            variant="pill"
            activeCollaborators={Math.max(1, collaborators.filter((c) => c.active).length)}
            documentCount={documentCount}
            activeWordCount={activeWordCount}
            activityTick={activityTick}
          />

          {/* Live Pulse Sync Indicator */}
          {activeDocument && (
            <div
              className="hidden lg:inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#070605]/75 px-3 py-1 text-xs font-mono tabular-nums text-[#E7E5E4] whitespace-nowrap shrink-0"
              aria-live="polite"
            >
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span
                  className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${pulseDotColor} ${
                    saveStatus === 'saving' ? 'animate-ping' : 'animate-pulse'
                  }`}
                />
                <span className={`relative inline-flex h-2 w-2 rounded-full ${pulseDotColor}`} />
              </span>
              <span
                className={
                  saveStatus === 'error'
                    ? 'text-[#FED7AA]'
                    : saveStatus === 'saving'
                      ? 'text-[#FDE047]'
                      : 'text-[#FEF3C7]'
                }
              >
                {pulseLabel}
              </span>
            </div>
          )}

          {/* Overlapping Collaborator Presence Avatar Pills with Typing Pulse Rings & Tooltips */}
          {visiblePresence.length > 0 && (
            <div
              className="hidden md:flex items-center -space-x-2 pr-1"
              aria-label="Active collaborators"
            >
              {visiblePresence.map((person) => {
                const tooltipText = `${person.email || person.name} · ${person.role}${
                  person.isTyping ? ' · Typing...' : person.active ? ' · Online' : ''
                }`;

                return (
                  <div
                    key={person.id}
                    tabIndex={0}
                    title={tooltipText}
                    aria-label={tooltipText}
                    className="group relative flex h-8 w-8 items-center justify-center focus:outline-none hover:z-30 focus:z-30"
                  >
                    {/* Glowing Pulse Ring whenever collaborator is actively typing */}
                    {person.isTyping && (
                      <span
                        aria-hidden="true"
                        style={{
                          borderColor: person.color,
                          boxShadow: `0 0 16px ${hexToRgba(person.color, 0.75)}`,
                        }}
                        className="pointer-events-none absolute -inset-0.5 rounded-full border-2 opacity-85 animate-ping"
                      />
                    )}

                    <span
                      style={{
                        borderColor: person.active ? person.color : 'rgba(255,255,255,0.2)',
                        backgroundColor: person.active
                          ? hexToRgba(person.color, 0.22)
                          : '#0B0A09',
                        boxShadow: person.active
                          ? `0 0 ${person.isTyping ? '18px' : '12px'} ${hexToRgba(
                              person.color,
                              person.isTyping ? 0.72 : 0.42
                            )}`
                          : undefined,
                      }}
                      className={`relative flex h-7 w-7 items-center justify-center rounded-full border-[1.5px] font-mono text-[10px] font-bold transition-transform duration-150 group-hover:scale-110 ${
                        person.active ? 'text-[#FFFBEB]' : 'text-[#A8A29E]'
                      }`}
                    >
                      {person.initials}
                    </span>

                    {/* Hover/Focus Glassmorphic Tooltip showing Email, Role & Typing Status */}
                    <div
                      role="tooltip"
                      className="pointer-events-none absolute right-0 top-[calc(100%+10px)] z-50 w-max max-w-[230px] rounded-xl border border-white/20 bg-[#0B0A09]/96 px-3 py-2 text-left opacity-0 shadow-[0_14px_38px_rgba(0,0,0,0.82)] backdrop-blur-2xl transition-opacity duration-150 group-hover:opacity-100 group-focus:opacity-100"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          style={{ backgroundColor: person.color }}
                          className="h-2 w-2 shrink-0 rounded-full"
                          aria-hidden="true"
                        />
                        <span className="truncate text-xs font-semibold text-white">
                          {person.name}
                          {person.isSelf ? ' (You)' : ''}
                        </span>
                      </div>
                      {person.email && (
                        <p className="mt-0.5 truncate text-[11px] text-[#D6D3D1]">{person.email}</p>
                      )}
                      <p className="mt-0.5 text-[10px] capitalize text-[#A8A29E]">
                        {person.role}
                        {person.isTyping ? ' · Typing now' : person.active ? ' · Active' : ''}
                      </p>
                    </div>
                  </div>
                );
              })}
              {overflowCount > 0 && (
                <div className="flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-[#0B0A09] font-mono text-[10px] tabular-nums text-[#A8A29E]">
                  +{overflowCount}
                </div>
              )}
            </div>
          )}

          {/* Quick-Switcher (Ctrl+K / Cmd+K) Trigger */}
          <button
            type="button"
            onClick={onOpenQuickSwitcher}
            title="Quick Switcher (Ctrl+K / Cmd+K)"
            aria-label="Open Quick Switcher"
            className="hidden sm:inline-flex items-center gap-1 rounded-full border border-white/18 bg-[#070605]/70 px-2.5 py-1.5 font-mono text-[11px] text-[#A8A29E] transition-colors hover:border-[#F59E0B]/55 hover:text-[#FFFBEB] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Command className="h-3 w-3" aria-hidden="true" />
            <span>K</span>
          </button>

          {/* Magnetic Golden-Amber "Invite" Pill Button */}
          <MagneticButton
            onClick={onOpenShareModal}
            disabled={!activeWorkspace}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#FACC15] px-3.5 sm:px-4 py-1.5 text-xs sm:text-sm font-bold text-[#0B0A09] shadow-[0_0_22px_rgba(245,158,11,0.38)] transition-all duration-200 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Invite</span>
          </MagneticButton>

          {/* User Profile & Logout Menu */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setProfileMenuOpen((prev) => !prev)}
              aria-expanded={profileMenuOpen}
              aria-haspopup="menu"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#070605]/75 pl-1 pr-2.5 py-1 text-sm text-white transition-colors hover:border-[#F59E0B]/55 whitespace-nowrap cursor-pointer"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-tr from-[#B45309]/55 to-[#FACC15]/40 border border-white/25 font-mono text-xs font-semibold text-[#FFFBEB]">
                {initials}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-[#A8A29E]" aria-hidden="true" />
            </button>

            <AnimatePresence>
              {profileMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  role="menu"
                  className="absolute right-0 mt-2.5 w-60 rounded-2xl border border-white/25 bg-[#0B0A09]/95 p-1.5 backdrop-blur-2xl shadow-[0_20px_60px_rgba(0,0,0,0.8)] z-50"
                >
                  <div className="border-b border-white/12 px-3 py-2.5">
                    {userName && (
                      <p className="truncate text-sm font-semibold text-white">{userName}</p>
                    )}
                    <p className="truncate text-xs text-[#A8A29E]">{userEmail}</p>
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      role="menuitem"
                      disabled={isSigningOut}
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-[#FED7AA] transition-colors hover:bg-[#EA580C]/15 disabled:opacity-60 cursor-pointer"
                    >
                      <LogOut className="h-4 w-4 shrink-0 text-[#FB923C]" aria-hidden="true" />
                      <span>{isSigningOut ? 'Signing out...' : 'Sign Out'}</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </header>
  );
}
