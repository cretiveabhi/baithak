import { useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import type { EmailOtpType, Session } from '@supabase/supabase-js';
import { Loader2 } from 'lucide-react';
import { supabase } from './lib/supabase';
import { LandingAuthPage } from './components/landing/LandingAuthPage';
import { WorkspaceDashboard } from './components/dashboard/WorkspaceDashboard';
import { BrandMark } from './components/BrandMark';
import { SculptedGlassVessel } from './components/liquid/SculptedGlassVessel';

function readCallbackError(): string | null {
  const searchParams = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const rawError =
    searchParams.get('error_description') ||
    hashParams.get('error_description') ||
    searchParams.get('error') ||
    hashParams.get('error');
  return rawError ? rawError.replace(/\+/g, ' ') : null;
}

function cleanAuthCallbackUrl() {
  const url = new URL(window.location.href);
  const authKeys = [
    'code',
    'token_hash',
    'type',
    'error',
    'error_code',
    'error_description',
  ];
  let changed = false;

  for (const key of authKeys) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      changed = true;
    }
  }

  if (
    url.hash.includes('access_token=') ||
    url.hash.includes('refresh_token=') ||
    url.hash.includes('error=')
  ) {
    url.hash = '';
    changed = true;
  }

  if (changed) {
    const cleanTarget = `${url.pathname}${url.search ? url.search : ''}`;
    window.history.replaceState({}, document.title, cleanTarget);
  }
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [isInitializing, setIsInitializing] = useState(Boolean(supabase));
  const [authCallbackError, setAuthCallbackError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setIsInitializing(false);
      return;
    }

    let mounted = true;
    const client = supabase;

    async function bootstrapAuthSession() {
      try {
        const callbackErr = readCallbackError();
        if (callbackErr) {
          if (mounted) setAuthCallbackError(callbackErr);
          cleanAuthCallbackUrl();
        }

        const searchParams = new URLSearchParams(window.location.search);
        const code = searchParams.get('code');
        const tokenHash = searchParams.get('token_hash');
        const otpType = searchParams.get('type') as EmailOtpType | null;

        // Check if Supabase auto-detected and hydrated the session already
        let { data: sessionData, error: sessionError } = await client.auth.getSession();

        // Explicit PKCE code exchange fallback if session wasn't already established
        if (!sessionData.session && code) {
          const exchange = await client.auth.exchangeCodeForSession(code);
          if (exchange.error) {
            // Re-check session in case auto-detection raced and succeeded
            const recheck = await client.auth.getSession();
            if (!recheck.data.session && mounted) {
              setAuthCallbackError(exchange.error.message);
            } else {
              sessionData = recheck.data;
            }
          } else {
            sessionData = { session: exchange.data.session };
          }
          cleanAuthCallbackUrl();
        } else if (!sessionData.session && tokenHash && otpType) {
          const verified = await client.auth.verifyOtp({
            token_hash: tokenHash,
            type: otpType,
          });
          if (verified.error && mounted) {
            setAuthCallbackError(verified.error.message);
          } else if (verified.data.session) {
            sessionData = { session: verified.data.session };
          }
          cleanAuthCallbackUrl();
        } else if (code || window.location.hash.includes('access_token=')) {
          cleanAuthCallbackUrl();
        }

        if (sessionError && mounted) {
          setAuthCallbackError(sessionError.message);
        }

        if (mounted) {
          setSession(sessionData.session ?? null);
        }
      } catch (err) {
        if (mounted) {
          setAuthCallbackError(
            err instanceof Error ? err.message : 'Unable to verify authentication session.'
          );
        }
      } finally {
        if (mounted) {
          setIsInitializing(false);
        }
      }
    }

    void bootstrapAuthSession();

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession) {
        setAuthCallbackError(null);
        cleanAuthCallbackUrl();
      }
      setIsInitializing(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function handleSignOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
  }

  return (
    <MotionConfig reducedMotion="user">
      {isInitializing ? (
        <SculptedGlassVessel mode="ambient" dashboardFillLevel={0.24}>
          <div className="flex flex-1 flex-col items-center justify-center px-6">
            <div className="rounded-2xl border border-white/25 bg-[#0B0A09]/88 px-8 py-6 text-center backdrop-blur-2xl shadow-[0_24px_64px_rgba(0,0,0,0.6)] space-y-2">
              <BrandMark size="xl" />
              <p className="text-xs font-medium text-[#D6D3D1]">Ideas का Naya Adda</p>
              <div className="pt-2 flex items-center justify-center gap-2 text-xs text-[#A8A29E]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F59E0B]" aria-hidden="true" />
                <span>Verifying session...</span>
              </div>
            </div>
          </div>
        </SculptedGlassVessel>
      ) : session?.user ? (
        <WorkspaceDashboard user={session.user} onSignOut={handleSignOut} />
      ) : (
        <LandingAuthPage
          initialAuthError={authCallbackError}
          onClearAuthError={() => setAuthCallbackError(null)}
        />
      )}
    </MotionConfig>
  );
}
