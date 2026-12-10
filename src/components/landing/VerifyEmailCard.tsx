import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, CheckCircle2, Loader2, Mail, RefreshCw, AlertCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';

interface VerifyEmailCardProps {
  email: string;
  onBackToSignIn: () => void;
  onChangeEmail: () => void;
}

const RESEND_COOLDOWN_SECONDS = 30;

export function VerifyEmailCard({
  email,
  onBackToSignIn,
  onChangeEmail,
}: VerifyEmailCardProps) {
  const [isResending, setIsResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  async function handleResendVerification() {
    if (!supabase) {
      setFeedback({
        type: 'error',
        text: 'Supabase is not configured in this environment yet.',
      });
      return;
    }
    if (isResending || cooldown > 0) return;

    setIsResending(true);
    setFeedback(null);

    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: {
          emailRedirectTo: window.location.origin,
        },
      });

      if (error) {
        setFeedback({ type: 'error', text: error.message });
      } else {
        setFeedback({
          type: 'success',
          text: 'A fresh verification link has been sent to your inbox.',
        });
        setCooldown(RESEND_COOLDOWN_SECONDS);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to resend verification email.',
      });
    } finally {
      setIsResending(false);
    }
  }

  return (
    <motion.div
      key="verify-email-card"
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -12, scale: 0.98 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      className="space-y-6"
    >
      <div className="flex items-start gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#B45309]/35 via-[#F59E0B]/25 to-[#FEF3C7]/20 border border-white/25 text-[#FACC15]">
          <Mail className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-xl font-semibold tracking-tight text-white">
            Verify your email
          </h2>
          <p className="text-sm leading-relaxed text-[#A8A29E]">
            We sent a confirmation link to{' '}
            <span className="font-medium text-white break-all">{email}</span>.
          </p>
        </div>
      </div>

      <div className="rounded-2xl bg-[#070605]/75 border border-white/15 p-4 space-y-3">
        <p className="text-sm leading-relaxed text-[#E7E5E4]">
          Open your inbox and click the verification link from बैTHAK. Once confirmed, you will be
          signed in automatically and taken straight to your workspace dashboard.
        </p>
        <p className="text-xs text-[#78716C]">
          Did not see it right away? Check your spam or promotions folder before requesting another
          link.
        </p>
      </div>

      {feedback && (
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm ${
            feedback.type === 'success'
              ? 'border-[#F59E0B]/45 bg-[#F59E0B]/15 text-[#FEF3C7]'
              : 'border-[#EA580C]/45 bg-[#EA580C]/15 text-[#FED7AA]'
          }`}
          role="status"
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#FACC15]" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#FB923C]" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </motion.div>
      )}

      <div className="space-y-3">
        <button
          type="button"
          onClick={handleResendVerification}
          disabled={isResending || cooldown > 0}
          className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#FACC15] px-5 py-2.5 text-sm font-bold text-[#0B0A09] shadow-[0_0_24px_rgba(245,158,11,0.34)] transition-all duration-200 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FACC15] disabled:cursor-not-allowed disabled:opacity-55 whitespace-nowrap cursor-pointer"
        >
          {isResending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Sending verification email...</span>
            </>
          ) : cooldown > 0 ? (
            <>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span className="tabular-nums">Resend available in {cooldown}s</span>
            </>
          ) : (
            <>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Resend verification email</span>
            </>
          )}
        </button>

        <div className="flex items-center justify-between gap-4 pt-1 text-xs text-[#A8A29E]">
          <button
            type="button"
            onClick={onBackToSignIn}
            className="inline-flex items-center gap-1.5 text-[#A8A29E] transition-colors hover:text-white whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Sign In</span>
          </button>
          <button
            type="button"
            onClick={onChangeEmail}
            className="text-[#FACC15] transition-colors hover:text-[#FEF3C7] whitespace-nowrap cursor-pointer"
          >
            Use a different email
          </button>
        </div>
      </div>
    </motion.div>
  );
}
