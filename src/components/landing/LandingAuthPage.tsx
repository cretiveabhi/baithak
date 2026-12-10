import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AnimatePresence,
  motion,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
} from 'motion/react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  Eye,
  EyeOff,
  FileJson2,
  Layers,
  Loader2,
  MailCheck,
} from 'lucide-react';
import { BrandMark } from '../BrandMark';
import { VerifyEmailCard } from './VerifyEmailCard';
import { SculptedGlassVessel } from '../liquid/SculptedGlassVessel';
import { MagneticButton } from '../kinetic/MagneticButton';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

type AuthMode = 'signin' | 'signup';

interface LandingAuthPageProps {
  initialAuthError?: string | null;
  onClearAuthError?: () => void;
}

const CAPABILITIES = [
  {
    index: '01.',
    icon: Layers,
    accent: 'text-[#FACC15]',
    span: 'md:col-span-2',
    title: 'Isolated Team Workspaces',
    description:
      'Spin up dedicated rooms with instant owner roles, clean member rosters, and effortless workspace switching—each team keeps its own calm table.',
  },
  {
    index: '02.',
    icon: MailCheck,
    accent: 'text-[#F59E0B]',
    span: 'md:col-span-1',
    title: 'Verified Inbox Access',
    description:
      'Collaborators join through verified email links with one-click resend and instant callback sign-in.',
  },
  {
    index: '03.',
    icon: FileJson2,
    accent: 'text-[#FEF3C7]',
    span: 'md:col-span-3',
    title: 'Structured Live Pages Built for Speed',
    description:
      'Draft product specifications, meeting notes, and shared team briefs stored as clean structured JSON with real-time autosave and instant quick-switching.',
  },
] as const;

export function LandingAuthPage({
  initialAuthError = null,
  onClearAuthError,
}: LandingAuthPageProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(initialAuthError);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);

  const vesselScrollRef = useRef<HTMLDivElement>(null);
  const heroSectionRef = useRef<HTMLElement>(null);
  const craftSectionRef = useRef<HTMLElement>(null);
  const authSectionRef = useRef<HTMLElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const fillPctRef = useRef<HTMLSpanElement>(null);

  // Scroll inside the sculpted glass vessel drives the golden-amber liquid rise (0% -> 100%) and slosh velocity
  const { scrollYProgress } = useScroll({ container: vesselScrollRef });
  const smoothScroll = useSpring(scrollYProgress, {
    stiffness: 118,
    damping: 24,
    restDelta: 0.001,
  });
  const scrollVelocity = useVelocity(smoothScroll);

  const heroFloatY = useTransform(smoothScroll, [0, 0.36], [0, -48]);
  const heroOpacity = useTransform(smoothScroll, [0, 0.28, 0.44], [1, 0.94, 0.25]);
  const vesselFillBarScaleY = useTransform(smoothScroll, [0, 1], [0.05, 1]);

  useEffect(() => {
    if (initialAuthError) {
      window.setTimeout(() => {
        authSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 240);
    }
  }, [initialAuthError]);

  function scrollToSection(ref: React.RefObject<HTMLElement | null>) {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function scrollToAuth(targetMode: AuthMode) {
    setPendingVerificationEmail(null);
    setMode(targetMode);
    setFormError(null);
    setUnconfirmedEmail(null);
    onClearAuthError?.();
    authSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      emailInputRef.current?.focus();
    }, 480);
  }

  function handleSwitchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setFormError(null);
    setUnconfirmedEmail(null);
    onClearAuthError?.();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setUnconfirmedEmail(null);
    onClearAuthError?.();

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFormError('Enter a valid email address to continue.');
      return;
    }

    if (password.length < 6) {
      setFormError('Password must be at least 6 characters long.');
      return;
    }

    if (!supabase || !isSupabaseConfigured) {
      setFormError(
        'Supabase environment variables (VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY) are not configured yet.'
      );
      return;
    }

    setIsSubmitting(true);

    try {
      if (mode === 'signup') {
        const trimmedName = fullName.trim();
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            ...(trimmedName ? { data: { full_name: trimmedName } } : {}),
          },
        });

        if (error) {
          setFormError(error.message);
          return;
        }

        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setFormError('An account with this email already exists. Try signing in instead.');
          setMode('signin');
          return;
        }

        if (!data.session) {
          setPendingVerificationEmail(trimmedEmail);
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (error) {
          const normalizedMsg = error.message.toLowerCase();
          if (normalizedMsg.includes('email not confirmed')) {
            setUnconfirmedEmail(trimmedEmail);
            setFormError('Your email address has not been verified yet.');
          } else {
            setFormError(error.message);
          }
        }
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Authentication request failed.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <SculptedGlassVessel
      mode="scrollytelling"
      scrollProgress={smoothScroll}
      scrollVelocity={scrollVelocity}
      fillBarScaleY={vesselFillBarScaleY}
      fillPctRef={fillPctRef}
    >
      {/* Top Hairline Golden Pour Progress Indicator */}
      <motion.div
        style={{ scaleX: smoothScroll }}
        className="pointer-events-none absolute top-0 left-0 right-0 z-30 h-[2px] origin-left bg-gradient-to-r from-[#B45309] via-[#F59E0B] to-[#FFFBEB]"
        aria-hidden="true"
      />

      {/* Scrollable Scrollytelling Interior Inside the Sculpted Glass Vessel */}
      <div
        ref={vesselScrollRef}
        className="relative flex-1 overflow-y-auto overflow-x-clip scroll-smooth"
      >
        {/* Sticky Floating 3-Zone Glass Pill Navbar */}
        <header className="sticky top-4 z-30 mx-auto w-[min(92%,880px)] px-2">
          <div className="flex items-center justify-between gap-6 sm:gap-8 rounded-full border border-white/25 bg-[#0B0A09]/84 px-4 sm:px-5 py-2 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,251,235,0.22),0_14px_40px_rgba(0,0,0,0.58)]">
            <button
              type="button"
              onClick={() => scrollToSection(heroSectionRef)}
              className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FACC15] rounded-full shrink-0 cursor-pointer"
              aria-label="बैTHAK Home"
            >
              <BrandMark size="md" />
            </button>

            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-7 text-sm font-medium text-[#E7E5E4]"
            >
              <button
                type="button"
                onClick={() => scrollToSection(heroSectionRef)}
                className="transition-colors duration-150 hover:text-[#FEF3C7] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => scrollToSection(craftSectionRef)}
                className="transition-colors duration-150 hover:text-[#FEF3C7] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Workspaces
              </button>
              <button
                type="button"
                onClick={() => scrollToAuth('signin')}
                className="transition-colors duration-150 hover:text-[#FEF3C7] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In
              </button>
            </nav>

            <MagneticButton
              onClick={() => scrollToAuth('signup')}
              className="inline-flex items-center justify-center rounded-full bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#FACC15] px-4 py-1.5 text-xs sm:text-sm font-bold text-[#0B0A09] shadow-[0_0_22px_rgba(245,158,11,0.4)] transition-all duration-200 hover:brightness-110 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Enter the Adda
            </MagneticButton>
          </div>
        </header>

        <main className="relative z-10">
          {/* STAGE 1 (0–35%): Bold White बैTHAK & Ideas का Naya Adda Carried Upward by the Rising Golden Lager */}
          <section
            ref={heroSectionRef}
            className="mx-auto flex min-h-[82vh] max-w-[960px] flex-col items-center justify-center px-6 sm:px-10 pt-10 pb-16 text-center"
          >
            <motion.div
              style={{ y: heroFloatY, opacity: heroOpacity }}
              className="max-w-2xl space-y-6 rounded-3xl border border-white/25 bg-[#0B0A09]/72 px-6 py-10 sm:px-10 sm:py-12 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,251,235,0.22),0_28px_70px_rgba(0,0,0,0.58)]"
            >
              <motion.div
                initial={{ opacity: 0, y: 18, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 220, damping: 24 }}
                className="space-y-2.5"
              >
                <div className="flex justify-center drop-shadow-[0_10px_30px_rgba(0,0,0,0.75)]">
                  <BrandMark size="hero" />
                </div>
                <p className="font-[var(--font-display)] text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white">
                  Ideas{' '}
                  <span className="bg-gradient-to-r from-[#FFFBEB] via-[#FACC15] to-[#F59E0B] bg-clip-text text-transparent">
                    का
                  </span>{' '}
                  Naya Adda
                </p>
              </motion.div>

              <motion.p
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
                className="mx-auto max-w-xl text-sm sm:text-base lg:text-lg leading-relaxed text-[#F5F5F4]"
                style={{ textWrap: 'balance' }}
              >
                A warm, focused collaborative workspace built for isolated team rooms, verified
                email access, and structured real-time pages.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-wrap items-center justify-center gap-3.5 pt-1"
              >
                <MagneticButton
                  onClick={() => scrollToAuth('signup')}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#FACC15] px-6 py-3 text-sm font-bold text-[#0B0A09] shadow-[0_10px_32px_rgba(245,158,11,0.35)] transition-all duration-200 hover:brightness-110 whitespace-nowrap cursor-pointer"
                >
                  <span>Enter the Adda</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </MagneticButton>
                <button
                  type="button"
                  onClick={() => scrollToSection(craftSectionRef)}
                  className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-[#0B0A09]/78 px-6 py-3 text-sm font-medium text-[#FFFBEB] backdrop-blur-xl transition-colors duration-200 hover:border-[#F59E0B]/60 hover:bg-[#0B0A09]/90 whitespace-nowrap cursor-pointer"
                >
                  <span>Explore Workspaces</span>
                  <ArrowDown className="h-4 w-4 text-[#FACC15]" aria-hidden="true" />
                </button>
              </motion.div>
            </motion.div>
          </section>

          {/* STAGE 2 (35–75%): Asymmetric Smoked-Glass Capability Bento Over the Rising Golden-Amber Lager */}
          <section
            ref={craftSectionRef}
            className="mx-auto flex min-h-[80vh] max-w-[1000px] flex-col items-center justify-center px-6 sm:px-10 py-16"
          >
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ type: 'spring', stiffness: 220, damping: 26 }}
              className="mb-10 max-w-2xl rounded-2xl border border-white/25 bg-[#0B0A09]/82 px-6 py-5 text-center backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,251,235,0.18)] space-y-2"
            >
              <h2
                className="font-[var(--font-display)] text-2xl sm:text-4xl font-bold tracking-tight text-white"
                style={{ textWrap: 'balance' }}
              >
                Every team thought, poured into one shared table.
              </h2>
              <p className="text-sm sm:text-base text-[#E7E5E4]">
                Scroll deeper to watch the golden lager rise to the brim while your team stays
                organized across workspaces and live documents.
              </p>
            </motion.div>

            <div className="grid w-full grid-cols-1 gap-4 md:grid-cols-3">
              {CAPABILITIES.map((item, index) => {
                const Icon = item.icon;
                return (
                  <motion.article
                    key={item.title}
                    initial={{ opacity: 0, y: 24 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{
                      type: 'spring',
                      stiffness: 230,
                      damping: 26,
                      delay: index * 0.08,
                    }}
                    whileHover={{ y: -4 }}
                    className={`amber-glass-card ${item.span} rounded-2xl border border-white/25 bg-[#0B0A09]/86 p-6 backdrop-blur-2xl transition-colors hover:border-[#F59E0B]/60`}
                  >
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#FACC15]">
                        {item.index}
                      </span>
                      <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/[0.06]">
                        <Icon className={`h-4 w-4 ${item.accent}`} aria-hidden="true" />
                      </div>
                    </div>
                    <h3 className="text-base sm:text-lg font-semibold tracking-tight text-white">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#D6D3D1]">
                      {item.description}
                    </p>
                  </motion.article>
                );
              })}
            </div>
          </section>

          {/* STAGE 3 (80–100% Full Brim): Glassmorphic Sign In / Sign Up / Verify Email Portal */}
          <section
            ref={authSectionRef}
            className="mx-auto flex min-h-[86vh] max-w-[1000px] flex-col items-center justify-center px-6 sm:px-10 py-16"
          >
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ type: 'spring', stiffness: 230, damping: 26 }}
              className="mb-6 max-w-lg rounded-2xl border border-white/25 bg-[#0B0A09]/82 px-6 py-4 text-center backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,251,235,0.18)] space-y-1.5"
            >
              <h2
                className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold tracking-tight text-white"
                style={{ textWrap: 'balance' }}
              >
                Full brim. Pull up a seat at बैTHAK.
              </h2>
              <p className="text-xs sm:text-sm text-[#E7E5E4]">
                Sign in or verify your email to enter your team workspaces.
              </p>
            </motion.div>

            {/* Rotating Golden-Amber & Ivory Specular Rim around Smoked-Glass Auth Card */}
            <motion.div
              initial={{ opacity: 0, y: 22, scale: 0.96 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ type: 'spring', stiffness: 240, damping: 26 }}
              className="auth-beam-shell w-full max-w-[460px]"
            >
              <div className="auth-beam-spinner" aria-hidden="true" />
              <div className="relative z-10 rounded-[calc(1.75rem-1.5px)] bg-[#0B0A09]/92 p-6 sm:p-7 backdrop-blur-2xl">
                <AnimatePresence mode="wait">
                  {pendingVerificationEmail ? (
                    <VerifyEmailCard
                      email={pendingVerificationEmail}
                      onBackToSignIn={() => {
                        setPendingVerificationEmail(null);
                        setMode('signin');
                        setFormError(null);
                      }}
                      onChangeEmail={() => {
                        setPendingVerificationEmail(null);
                        setMode('signup');
                        setFormError(null);
                      }}
                    />
                  ) : (
                    <motion.div
                      key="auth-form-card"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                      className="space-y-5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-3">
                          <BrandMark size="md" />
                          <span className="text-xs font-medium text-[#D6D3D1]">
                            Ideas का Naya Adda
                          </span>
                        </div>
                        <h3 className="pt-1.5 text-xl font-semibold tracking-tight text-white">
                          {mode === 'signin' ? 'Sign in to बैTHAK' : 'Create your बैTHAK account'}
                        </h3>
                        <p className="text-sm text-[#A8A29E]">
                          {mode === 'signin'
                            ? 'Enter your credentials to open your workspaces.'
                            : 'Verify your email once and spin up your team workspace.'}
                        </p>
                      </div>

                      {/* Gliding Spring Segmented Auth Switcher */}
                      <div
                        role="tablist"
                        aria-label="Authentication mode"
                        className="relative grid grid-cols-2 gap-1 rounded-full border border-white/20 bg-[#070605]/90 p-1"
                      >
                        {(['signin', 'signup'] as const).map((tab) => {
                          const active = mode === tab;
                          return (
                            <button
                              key={tab}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => handleSwitchMode(tab)}
                              className={`relative z-10 rounded-full py-2 px-3 text-sm font-semibold transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                                active ? 'text-[#0B0A09]' : 'text-[#A8A29E] hover:text-white'
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="authPortalPill"
                                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                                  className="absolute inset-0 -z-10 rounded-full bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#FACC15] shadow-[0_0_18px_rgba(245,158,11,0.35)]"
                                />
                              )}
                              {tab === 'signin' ? 'Sign In' : 'Sign Up'}
                            </button>
                          );
                        })}
                      </div>

                      {!isSupabaseConfigured && (
                        <div className="rounded-2xl border border-[#F59E0B]/40 bg-[#B45309]/20 p-3.5 text-xs leading-relaxed text-[#FEF3C7]">
                          <p className="font-semibold text-[#FFFBEB]">
                            Supabase connection pending
                          </p>
                          <p className="mt-1">
                            Set <code className="font-mono text-white">VITE_SUPABASE_URL</code> and{' '}
                            <code className="font-mono text-white">VITE_SUPABASE_ANON_KEY</code> in
                            your environment secrets to activate sign up and workspace persistence.
                          </p>
                        </div>
                      )}

                      {formError && (
                        <motion.div
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          role="alert"
                          className="flex items-start gap-2.5 rounded-xl border border-[#EA580C]/45 bg-[#EA580C]/15 px-3.5 py-2.5 text-sm text-[#FED7AA]"
                        >
                          <AlertCircle
                            className="h-4 w-4 shrink-0 mt-0.5 text-[#FB923C]"
                            aria-hidden="true"
                          />
                          <div className="space-y-1.5">
                            <p>{formError}</p>
                            {unconfirmedEmail && (
                              <button
                                type="button"
                                onClick={() => setPendingVerificationEmail(unconfirmedEmail)}
                                className="text-xs font-medium text-[#FACC15] underline underline-offset-4 hover:text-[#FEF3C7] cursor-pointer"
                              >
                                Resend verification link for {unconfirmedEmail}
                              </button>
                            )}
                          </div>
                        </motion.div>
                      )}

                      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
                        {mode === 'signup' && (
                          <div className="space-y-1.5">
                            <label
                              htmlFor="auth-fullname"
                              className="block text-xs font-medium text-[#E7E5E4]"
                            >
                              Full name
                            </label>
                            <input
                              id="auth-fullname"
                              type="text"
                              autoComplete="name"
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              placeholder="Aarav Mehta"
                              className="w-full rounded-xl border border-white/15 bg-[#070605]/85 px-3.5 py-2.5 text-sm text-white placeholder-[#57534E] transition-colors focus:border-[#F59E0B] focus:outline-none"
                            />
                          </div>
                        )}

                        <div className="space-y-1.5">
                          <label
                            htmlFor="auth-email"
                            className="block text-xs font-medium text-[#E7E5E4]"
                          >
                            Work email
                          </label>
                          <input
                            ref={emailInputRef}
                            id="auth-email"
                            type="email"
                            required
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="name@company.com"
                            className="w-full rounded-xl border border-white/15 bg-[#070605]/85 px-3.5 py-2.5 text-sm text-white placeholder-[#57534E] transition-colors focus:border-[#F59E0B] focus:outline-none"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="auth-password"
                            className="block text-xs font-medium text-[#E7E5E4]"
                          >
                            Password
                          </label>
                          <div className="relative">
                            <input
                              id="auth-password"
                              type={showPassword ? 'text' : 'password'}
                              required
                              minLength={6}
                              autoComplete={
                                mode === 'signin' ? 'current-password' : 'new-password'
                              }
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder={
                                mode === 'signin' ? 'Enter your password' : 'Minimum 6 characters'
                              }
                              className="w-full rounded-xl border border-white/15 bg-[#070605]/85 pl-3.5 pr-10 py-2.5 text-sm text-white placeholder-[#57534E] transition-colors focus:border-[#F59E0B] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((prev) => !prev)}
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#78716C] transition-colors hover:text-[#FEF3C7] cursor-pointer"
                            >
                              {showPassword ? (
                                <EyeOff className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <Eye className="h-4 w-4" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={isSubmitting}
                          className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#FACC15] px-5 py-2.5 text-sm font-bold text-[#0B0A09] shadow-[0_0_26px_rgba(245,158,11,0.38)] transition-all duration-200 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FACC15] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap cursor-pointer"
                        >
                          {isSubmitting ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                              <span>
                                {mode === 'signin' ? 'Signing in...' : 'Creating account...'}
                              </span>
                            </>
                          ) : (
                            <>
                              <span>{mode === 'signin' ? 'Sign In' : 'Create Account'}</span>
                              <ArrowRight className="h-4 w-4" aria-hidden="true" />
                            </>
                          )}
                        </button>
                      </form>

                      <div className="pt-3 border-t border-white/12 text-xs text-[#A8A29E] flex items-center justify-between gap-4">
                        <span>
                          {mode === 'signin' ? 'New to बैTHAK?' : 'Already have an account?'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleSwitchMode(mode === 'signin' ? 'signup' : 'signin')
                          }
                          className="font-medium text-[#FACC15] transition-colors hover:text-[#FEF3C7] whitespace-nowrap cursor-pointer"
                        >
                          {mode === 'signin' ? 'Create an account' : 'Sign in instead'}
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          </section>
        </main>

        {/* Quiet Smoked-Glass Footer Inside the Sculpted Glass Vessel */}
        <footer className="relative z-10 border-t border-white/15 bg-[#0B0A09]/84 backdrop-blur-2xl">
          <div className="mx-auto flex max-w-[1000px] flex-col sm:flex-row items-center justify-between gap-4 px-6 sm:px-10 py-6 text-xs text-[#A8A29E]">
            <div className="flex flex-wrap items-center gap-3">
              <BrandMark size="sm" />
              <span aria-hidden="true">·</span>
              <span className="text-[#E7E5E4]">Ideas का Naya Adda</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#78716C]">© 2026 बैTHAK</span>
            </div>
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => scrollToSection(heroSectionRef)}
                className="hover:text-[#FEF3C7] transition-colors cursor-pointer"
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => scrollToSection(craftSectionRef)}
                className="hover:text-[#FEF3C7] transition-colors cursor-pointer"
              >
                Workspaces
              </button>
              <button
                type="button"
                onClick={() => scrollToAuth('signin')}
                className="hover:text-[#FEF3C7] transition-colors cursor-pointer"
              >
                Sign In
              </button>
            </div>
          </div>
        </footer>
      </div>
    </SculptedGlassVessel>
  );
}
