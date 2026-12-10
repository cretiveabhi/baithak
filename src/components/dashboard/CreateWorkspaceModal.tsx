import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Loader2, X } from 'lucide-react';

interface CreateWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (workspaceName: string) => Promise<void>;
}

export function CreateWorkspaceModal({
  isOpen,
  onClose,
  onCreate,
}: CreateWorkspaceModalProps) {
  const [name, setName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName('');
    setError(null);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function handleEsc(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, isSubmitting, onClose]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter a name for your workspace.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      await onCreate(trimmed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create workspace.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-workspace-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => !isSubmitting && onClose()}
            className="fixed inset-0 bg-[#070605]/80 backdrop-blur-sm"
            aria-hidden="true"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="amber-glass-card relative z-10 w-full max-w-md rounded-3xl border border-white/25 bg-[#0B0A09]/92 p-6 backdrop-blur-2xl shadow-[0_24px_80px_rgba(0,0,0,0.8)]"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h2
                  id="create-workspace-title"
                  className="text-lg font-semibold tracking-tight text-white"
                >
                  Create a workspace
                </h2>
                <p className="text-sm text-[#A8A29E]">
                  You will be assigned as the workspace owner automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                aria-label="Close modal"
                className="rounded-full p-1.5 text-[#A8A29E] transition-colors hover:bg-white/[0.08] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#EA580C]/45 bg-[#EA580C]/15 px-3.5 py-2.5 text-sm text-[#FED7AA]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#FB923C]" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-5">
              <div className="space-y-1.5">
                <label
                  htmlFor="workspace-name-input"
                  className="block text-xs font-medium text-[#E7E5E4]"
                >
                  Workspace name
                </label>
                <input
                  ref={inputRef}
                  id="workspace-name-input"
                  type="text"
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Design Systems, Engineering Core, Q4 Launch..."
                  className="w-full rounded-xl border border-white/15 bg-[#070605]/80 px-3.5 py-2.5 text-sm text-white placeholder-[#57534E] transition-colors focus:border-[#F59E0B] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="rounded-full border border-white/15 px-4 py-2 text-sm font-medium text-[#E7E5E4] transition-colors hover:bg-white/[0.06] whitespace-nowrap cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#FACC15] px-5 py-2 text-sm font-bold text-[#0B0A09] shadow-[0_0_22px_rgba(245,158,11,0.34)] transition-all hover:brightness-110 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>Create Workspace</span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
