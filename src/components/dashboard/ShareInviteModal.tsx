import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Check, Copy, Link2, Loader2, Mail, UserPlus, Users, X } from 'lucide-react';
import type { Workspace, WorkspaceMember } from '../../types/workspace';
import { fetchWorkspaceMembers, inviteUserToWorkspace } from '../../services/workspaceService';
import {
  deriveDisplayNameFromEmail,
  getCollaboratorColor,
  hexToRgba,
  makeCollaboratorInitials,
} from '../../lib/collaboratorIdentity';

interface ShareInviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspace: Workspace | null;
  documentId?: string;
  documentTitle?: string;
  currentUserId: string;
  currentUserEmail?: string;
  onMembersUpdated?: () => void;
}

export function ShareInviteModal({
  isOpen,
  onClose,
  workspace,
  documentId,
  documentTitle,
  currentUserId,
  currentUserEmail,
  onMembersUpdated,
}: ShareInviteModalProps) {
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'editor' | 'viewer'>('editor');
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);
  const [isSendingInvite, setIsSendingInvite] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [inviteFeedback, setInviteFeedback] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const pageShareUrl = workspace
    ? documentId
      ? `${window.location.origin}/?workspace=${encodeURIComponent(workspace.id)}&doc=${encodeURIComponent(documentId)}`
      : `${window.location.origin}/?workspace=${encodeURIComponent(workspace.id)}`
    : window.location.origin;

  const loadMembers = useCallback(
    async (targetWorkspace: Workspace) => {
      setIsLoadingMembers(true);
      try {
        const rows = await fetchWorkspaceMembers(targetWorkspace.id);
        setMembers(rows);
      } catch {
        setMembers([
          {
            workspace_id: targetWorkspace.id,
            user_id: currentUserId,
            role: targetWorkspace.role ?? 'owner',
            email: currentUserEmail,
          },
        ]);
      } finally {
        setIsLoadingMembers(false);
      }
    },
    [currentUserId, currentUserEmail]
  );

  useEffect(() => {
    if (!isOpen || !workspace) return;
    setInviteEmail('');
    setInviteFeedback(null);
    setInviteError(null);
    setCopiedLink(false);
    void loadMembers(workspace);
  }, [isOpen, workspace, loadMembers]);

  useEffect(() => {
    if (!isOpen) return;
    function handleEsc(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  async function copyToClipboard(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  async function handleCopyPageLink() {
    const ok = await copyToClipboard(pageShareUrl);
    if (ok) {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    }
  }

  async function handleSendInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspace || isSendingInvite) return;

    setInviteError(null);
    setInviteFeedback(null);

    const trimmed = inviteEmail.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setInviteError('Enter a valid teammate email address.');
      return;
    }

    setIsSendingInvite(true);
    try {
      await inviteUserToWorkspace(workspace.id, trimmed, inviteRole);
      setInviteFeedback(
        `Added ${trimmed} as ${inviteRole === 'editor' ? 'Editor' : 'Viewer'} in ${workspace.name}.`
      );
      setInviteEmail('');
      await loadMembers(workspace);
      onMembersUpdated?.();
    } catch (err) {
      setInviteError(
        err instanceof Error ? err.message : 'Unable to invite collaborator to this workspace.'
      );
    } finally {
      setIsSendingInvite(false);
    }
  }

  return (
    <AnimatePresence>
      {isOpen && workspace && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-invite-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#070605]/80 backdrop-blur-sm"
            aria-hidden="true"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="amber-glass-card relative z-10 w-full max-w-lg rounded-3xl border border-white/25 bg-[#0B0A09]/92 p-6 backdrop-blur-2xl shadow-[0_24px_80px_rgba(0,0,0,0.8)] space-y-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <h2
                  id="share-invite-title"
                  className="text-lg font-semibold tracking-tight text-white truncate"
                >
                  Share &amp; Invite
                </h2>
                <p className="text-xs text-[#A8A29E] truncate">
                  {workspace.name}
                  {documentTitle ? ` / ${documentTitle}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="rounded-full p-1.5 text-[#A8A29E] transition-colors hover:bg-white/[0.08] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Invite collaborator via Supabase RPC */}
            <form onSubmit={handleSendInvite} className="space-y-3">
              <label
                htmlFor="invite-email-input"
                className="block text-xs font-medium text-[#E7E5E4]"
              >
                Invite collaborator by email
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Mail
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#78716C]"
                    aria-hidden="true"
                  />
                  <input
                    id="invite-email-input"
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="teammate@company.com"
                    className="w-full rounded-full border border-white/15 bg-[#070605]/80 pl-9 pr-3.5 py-2 text-sm text-white placeholder-[#57534E] focus:border-[#F59E0B] focus:outline-none"
                  />
                </div>
                <select
                  aria-label="Collaborator role"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as 'editor' | 'viewer')}
                  className="rounded-full border border-white/15 bg-[#070605]/80 px-3.5 py-2 text-sm text-[#E7E5E4] focus:border-[#F59E0B] focus:outline-none cursor-pointer"
                >
                  <option value="editor">Editor</option>
                  <option value="viewer">Viewer</option>
                </select>
                <button
                  type="submit"
                  disabled={isSendingInvite}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#FACC15] px-4 py-2 text-sm font-bold text-[#0B0A09] shadow-[0_0_20px_rgba(245,158,11,0.34)] transition-all hover:brightness-110 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isSendingInvite ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Inviting...</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Send Invite</span>
                    </>
                  )}
                </button>
              </div>
              {inviteError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#EA580C]/40 bg-[#EA580C]/15 px-3 py-2 text-xs text-[#FED7AA]"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#FB923C]" aria-hidden="true" />
                  <span>{inviteError}</span>
                </div>
              )}
              {inviteFeedback && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-3 py-2 text-xs text-[#FEF3C7]"
                >
                  <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#FACC15]" aria-hidden="true" />
                  <span>{inviteFeedback}</span>
                </div>
              )}
            </form>

            {/* Current Workspace Members List */}
            <div className="space-y-3 border-t border-white/12 pt-5">
              <div className="flex items-center justify-between text-xs text-[#A8A29E]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#E7E5E4]">
                  <Users className="h-3.5 w-3.5 text-[#A8A29E]" aria-hidden="true" />
                  <span>Workspace members</span>
                </span>
                <span className="font-mono tabular-nums">{members.length} total</span>
              </div>

              {isLoadingMembers ? (
                <div className="space-y-2">
                  <div className="h-10 w-full animate-pulse rounded-xl bg-white/[0.05]" />
                  <div className="h-10 w-full animate-pulse rounded-xl bg-white/[0.04]" />
                </div>
              ) : (
                <ul className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                  {members.map((member) => {
                    const isSelf = member.user_id === currentUserId;
                    const displayEmail = isSelf
                      ? currentUserEmail ?? member.email
                      : member.email;
                    const displayName = displayEmail
                      ? deriveDisplayNameFromEmail(displayEmail)
                      : `Member ${member.user_id.slice(0, 6)}`;
                    const color = getCollaboratorColor(member.user_id || displayEmail || '');
                    const initials = makeCollaboratorInitials(displayName, displayEmail);

                    return (
                      <li
                        key={`${member.workspace_id}-${member.user_id}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#070605]/70 px-3 py-2 text-sm"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            style={{
                              borderColor: color,
                              backgroundColor: hexToRgba(color, 0.18),
                            }}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-mono text-[10px] font-semibold text-white"
                          >
                            {initials}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-white">
                              {displayEmail || displayName}
                              {isSelf && (
                                <span className="ml-1.5 text-xs font-normal text-[#78716C]">
                                  (you)
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-medium capitalize text-[#D6D3D1] whitespace-nowrap shrink-0">
                          {member.role}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* One-Click Copy Page Link */}
            <div className="space-y-2 border-t border-white/12 pt-5">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E7E5E4]">
                <Link2 className="h-3.5 w-3.5 text-[#A8A29E]" aria-hidden="true" />
                <span>Share page link</span>
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={pageShareUrl}
                  aria-label="Share page link"
                  className="flex-1 truncate rounded-full border border-white/12 bg-[#070605]/80 px-3.5 py-2 font-mono text-xs text-[#A8A29E] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyPageLink}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/18 bg-white/[0.06] px-4 py-2 text-xs font-medium text-white transition-colors hover:border-[#F59E0B]/55 hover:bg-white/[0.1] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#FACC15]" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Page Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
