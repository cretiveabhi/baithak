import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';

interface LiveAddaFillGaugeProps {
  variant: 'card' | 'pill';
  activeCollaborators: number;
  documentCount: number;
  activeWordCount: number;
  activityTick: number;
}

/**
 * Interactive "Adda Fill Gauge":
 * - 'pill' (Top Floating Glass Pill Bar): Compact, properly proportioned mini sculpted beer-glass
 *   mug with a curved side handle, live sloshing golden-amber lager, ivory foam head, and % readout
 *   that fills and sloshes dynamically as you type.
 * - 'card' (Sidebar Footer): Compact translucent amber glass vessel readout showing live collaborators,
 *   page count, and active word count.
 */
export function LiveAddaFillGauge({
  variant,
  activeCollaborators,
  documentCount,
  activeWordCount,
  activityTick,
}: LiveAddaFillGaugeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sloshBoostRef = useRef(0);
  const [hovered, setHovered] = useState(false);

  const fillPercent = Math.min(
    96,
    Math.max(
      28,
      Math.round(
        24 +
          Math.min(activeCollaborators, 5) * 11 +
          Math.min(documentCount, 8) * 3.5 +
          Math.min(activeWordCount, 400) * 0.065
      )
    )
  );

  const targetFillRef = useRef(fillPercent / 100);
  targetFillRef.current = fillPercent / 100;

  useEffect(() => {
    if (activityTick > 0) {
      sloshBoostRef.current = Math.min(1.6, sloshBoostRef.current + 0.8);
    }
  }, [activityTick]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isPill = variant === 'pill';
    // Properly proportioned tall mini beer-glass dimensions for the top pill bar
    const cssW = isPill ? 20 : 232;
    const cssH = isPill ? 28 : 56;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);

    const bubbles = Array.from({ length: isPill ? 6 : 20 }, () => ({
      x: Math.random() * cssW,
      y: cssH * (0.4 + Math.random() * 0.6),
      vy: -(16 + Math.random() * 24),
      r: isPill ? 0.75 + Math.random() * 0.85 : 1.0 + Math.random() * 1.8,
      phase: Math.random() * Math.PI * 2,
    }));

    let smoothFill = targetFillRef.current;
    let elapsed = 0;
    let lastTime = performance.now();
    let rafId = 0;

    function tick(now: number) {
      if (!ctx) return;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (!prefersReducedMotion) {
        elapsed += dt;
      }

      smoothFill += (targetFillRef.current - smoothFill) * (1 - Math.exp(-4.8 * dt));
      sloshBoostRef.current *= Math.exp(-2.8 * dt);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const surfaceY = cssH * (1 - smoothFill);
      const amp = (isPill ? 1.4 : 2.8) + sloshBoostRef.current * (isPill ? 1.8 : 3.8);

      // Sloshing golden-amber lager body (#FACC15 -> #F59E0B -> #D97706 -> #B45309)
      ctx.beginPath();
      ctx.moveTo(0, cssH);
      for (let x = 0; x <= cssW; x += 2) {
        const nx = x / cssW;
        const y =
          surfaceY +
          Math.sin(nx * Math.PI * 2.4 + elapsed * 3.2) * amp +
          Math.cos(nx * Math.PI * 4.2 - elapsed * 2.2) * (amp * 0.3);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(cssW, cssH);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, Math.max(0, surfaceY - 3), 0, cssH);
      grad.addColorStop(0, 'rgba(250, 204, 21, 0.96)');
      grad.addColorStop(0.36, 'rgba(245, 158, 11, 0.95)');
      grad.addColorStop(0.74, 'rgba(217, 119, 6, 0.96)');
      grad.addColorStop(1, 'rgba(180, 83, 9, 0.98)');
      ctx.fillStyle = grad;
      ctx.fill();

      // Thick ivory-white foam head band (#FFFBEB)
      ctx.beginPath();
      for (let x = 0; x <= cssW; x += 2) {
        const nx = x / cssW;
        const y =
          surfaceY -
          (isPill ? 1.2 : 2.0) +
          Math.sin(nx * Math.PI * 2.4 + elapsed * 3.2) * amp +
          Math.cos(nx * Math.PI * 4.2 - elapsed * 2.2) * (amp * 0.3);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(255, 251, 235, 0.98)';
      ctx.lineWidth = isPill ? 3.2 : 4.2;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Rising golden-white carbonation bubbles
      for (const b of bubbles) {
        if (!prefersReducedMotion) {
          b.y += b.vy * dt;
          b.x += Math.sin(elapsed * 2.8 + b.phase) * 4 * dt;
          if (b.y < surfaceY + 2) {
            b.y = cssH + 2;
            b.x = Math.random() * cssW;
          }
        }
        if (b.y > surfaceY + 2) {
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 251, 235, 0.84)';
          ctx.fill();
        }
      }

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(tick);
      }
    }

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [variant]);

  function triggerInteractiveSlosh() {
    sloshBoostRef.current = 1.45;
  }

  if (variant === 'pill') {
    return (
      <motion.button
        type="button"
        onClick={triggerInteractiveSlosh}
        onMouseEnter={triggerInteractiveSlosh}
        whileTap={{ scale: 0.96 }}
        title={`Adda Fill Gauge: ${fillPercent}% (${activeCollaborators} active · ${documentCount} pages · ${activeWordCount} words)`}
        aria-label={`Adda Fill Gauge at ${fillPercent} percent`}
        className="hidden md:inline-flex items-center gap-2 rounded-full border border-white/25 bg-[#0B0A09]/85 pl-2.5 pr-3 py-1 shadow-[inset_0_1px_0_rgba(255,251,235,0.2)] transition-colors hover:border-[#F59E0B]/65 cursor-pointer"
      >
        {/* Sculpted Mini Glass Vessel Gauge */}
        <span
          className="relative h-[24px] w-[18px] overflow-hidden rounded-[5px] border border-white/35 bg-[#070605] shadow-[inset_0_1px_3px_rgba(0,0,0,0.75)]"
          aria-hidden="true"
        >
          <canvas ref={canvasRef} className="h-full w-full block" />
          <span className="pointer-events-none absolute inset-y-0.5 left-0.5 w-[2px] rounded-full bg-white/40" />
        </span>
        <span className="hidden xl:inline text-[11px] font-medium text-[#D6D3D1] whitespace-nowrap">
          Adda Fill
        </span>
        <span className="font-mono text-[11px] font-semibold tabular-nums text-[#FACC15] whitespace-nowrap">
          {fillPercent}%
        </span>
      </motion.button>
    );
  }

  return (
    <div
      onMouseEnter={() => {
        setHovered(true);
        triggerInteractiveSlosh();
      }}
      onMouseLeave={() => setHovered(false)}
      onClick={triggerInteractiveSlosh}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          triggerInteractiveSlosh();
        }
      }}
      aria-label={`Adda Fill Gauge: ${fillPercent} percent`}
      className="mx-3 mb-3 overflow-hidden rounded-xl border border-amber-500/20 bg-[#070605]/85 p-3 shadow-[inset_0_1px_0_rgba(255,251,235,0.12)] transition-colors hover:border-[#F59E0B]/50 cursor-pointer"
    >
      <div className="mb-2 flex items-center justify-between text-[11px]">
        <span className="font-medium text-[#FEF3C7]">Adda Fill Gauge</span>
        <span className="font-mono font-semibold tabular-nums text-[#FACC15]">
          {fillPercent}%
        </span>
      </div>

      <div className="relative h-[56px] w-full overflow-hidden rounded-lg border border-white/20 bg-[#070605] shadow-[inset_0_2px_8px_rgba(0,0,0,0.7)]">
        <canvas ref={canvasRef} className="h-full w-full block" aria-hidden="true" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1 left-2 w-1.5 rounded-full bg-gradient-to-b from-white/35 via-white/12 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-2 right-2 w-[2px] rounded-full bg-gradient-to-b from-[#FEF3C7]/30 to-transparent"
        />
      </div>

      <div className="mt-2 flex items-center justify-between font-mono text-[10px] tabular-nums text-[#A8A29E]">
        <span>
          {activeCollaborators} active · {documentCount} {documentCount === 1 ? 'page' : 'pages'}
        </span>
        <span className={hovered ? 'text-[#FACC15]' : 'text-[#D6D3D1]'}>{activeWordCount}w</span>
      </div>
    </div>
  );
}
