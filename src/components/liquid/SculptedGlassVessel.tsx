import type { ReactNode } from 'react';
import { motion, type MotionValue } from 'motion/react';
import { EffervescentCanvas } from './EffervescentCanvas';

interface SculptedGlassVesselProps {
  mode: 'scrollytelling' | 'dashboard' | 'ambient';
  scrollProgress?: MotionValue<number>;
  scrollVelocity?: MotionValue<number>;
  fillBarScaleY?: MotionValue<number>;
  fillPctRef?: React.RefObject<HTMLSpanElement | null>;
  dashboardFillLevel?: number;
  children: ReactNode;
}

interface DropletSpec {
  left?: string;
  right?: string;
  top: string;
  w: number;
  h: number;
  opacity: number;
}

// Delicate condensation beads clinging along the outer sculpted glass frame
const CONDENSATION_DROPLETS: DropletSpec[] = [
  { left: '10px', top: '12%', w: 6, h: 8, opacity: 0.42 },
  { left: '22px', top: '18%', w: 4, h: 5, opacity: 0.32 },
  { left: '12px', top: '36%', w: 5, h: 9, opacity: 0.38 },
  { left: '18px', top: '54%', w: 7, h: 10, opacity: 0.34 },
  { left: '9px', top: '74%', w: 5, h: 7, opacity: 0.4 },
  { left: '24px', top: '84%', w: 4, h: 6, opacity: 0.3 },
  { right: '11px', top: '15%', w: 6, h: 9, opacity: 0.4 },
  { right: '22px', top: '26%', w: 4, h: 5, opacity: 0.3 },
  { right: '14px', top: '46%', w: 6, h: 11, opacity: 0.36 },
  { right: '10px', top: '65%', w: 5, h: 7, opacity: 0.38 },
  { right: '20px', top: '81%', w: 7, h: 9, opacity: 0.34 },
];

/**
 * Realistic Sculpted Glass Vessel Container framing both Landing/Auth and the Dashboard.
 * Features thick translucent glass walls (backdrop-blur-2xl), crisp specular edge highlights
 * (border-white/25), inner rim reflections, vertical glass-refraction light streaks, heavy
 * crystal glass base reflection, and faint outer condensation droplets.
 */
export function SculptedGlassVessel({
  mode,
  scrollProgress,
  scrollVelocity,
  fillBarScaleY,
  fillPctRef,
  dashboardFillLevel = 0.22,
  children,
}: SculptedGlassVesselProps) {
  const isScrolly = mode === 'scrollytelling';

  return (
    <div className="relative flex h-screen w-screen overflow-hidden bg-[#050403] p-2 sm:p-3 lg:p-4 text-[#FAF8F5]">
      {/* Subtle Ambient Warm Table Halo Outside the Sculpted Glass Vessel */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(ellipse 74% 52% at 50% 96%, rgba(217, 119, 6, 0.22) 0%, rgba(180, 83, 9, 0.08) 46%, rgba(5, 4, 3, 0) 78%), radial-gradient(ellipse 52% 38% at 50% 0%, rgba(255, 251, 235, 0.06) 0%, rgba(5, 4, 3, 0) 70%)',
        }}
      />

      {/* Sculpted Glass Vessel Shell */}
      <div className="relative z-10 flex h-full w-full flex-col overflow-hidden rounded-[28px] sm:rounded-[34px] border border-white/25 bg-[#070605]/72 backdrop-blur-2xl shadow-[0_32px_90px_rgba(0,0,0,0.85),inset_0_1.5px_0_rgba(255,251,235,0.34),inset_0_-10px_28px_rgba(217,119,6,0.16),inset_1.5px_0_0_rgba(255,255,255,0.14),inset_-1.5px_0_0_rgba(255,255,255,0.12)]">
        {/* Live 60fps Golden-Amber Liquid & Foam Canvas Clipped Inside the Glass Vessel */}
        <EffervescentCanvas
          mode={mode}
          scrollProgress={scrollProgress}
          scrollVelocity={scrollVelocity}
          dashboardFillLevel={dashboardFillLevel}
          fillPctRef={fillPctRef}
        />

        {/* Inner Content Slot (Scrollable Scrollytelling Interior or Full-Height Workspace Dashboard) */}
        <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
          {children}
        </div>

        {/* === Tactile Sculpted Glass Optical Overlays (pointer-events-none) === */}

        {/* Crisp Inner Rim Specular Bevel */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[5px] sm:inset-[6px] z-20 rounded-[23px] sm:rounded-[28px] border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),inset_0_-1px_0_rgba(254,243,199,0.12)]"
        />

        {/* Top Lip Elliptical Specular Glint */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-[12%] right-[12%] z-20 h-[2px] rounded-full bg-gradient-to-r from-transparent via-[#FFFBEB]/65 to-transparent"
        />

        {/* Left & Right Soft Vertical Glass-Refraction Light Streaks */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-8 bottom-12 left-3 sm:left-4 z-20 w-2.5 sm:w-3.5 rounded-full bg-gradient-to-b from-white/22 via-[#FFFBEB]/8 to-transparent blur-[1px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-14 bottom-16 left-7 sm:left-9 z-20 w-[2px] rounded-full bg-gradient-to-b from-white/18 via-white/5 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-10 bottom-14 right-3 sm:right-4 z-20 w-1.5 sm:w-2 rounded-full bg-gradient-to-b from-[#FEF3C7]/18 via-white/6 to-transparent blur-[0.5px]"
        />

        {/* Heavy Sculpted Solid-Glass Base Optical Refraction Band */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-4 sm:h-5 bg-gradient-to-t from-[#FFFBEB]/16 via-[#F59E0B]/10 to-transparent border-t border-white/10"
        />

        {/* Faint Condensation Droplets Beaded Along the Outer Glass Walls */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 hidden sm:block">
          {CONDENSATION_DROPLETS.map((drop, idx) => (
            <span
              key={idx}
              style={{
                left: drop.left,
                right: drop.right,
                top: drop.top,
                width: `${drop.w}px`,
                height: `${drop.h}px`,
                opacity: drop.opacity,
              }}
              className="absolute rounded-full bg-[radial-gradient(circle_at_30%_28%,rgba(255,255,255,0.88)_0%,rgba(255,251,235,0.34)_48%,rgba(180,83,9,0.22)_100%)] shadow-[0_2px_4px_rgba(0,0,0,0.45),inset_0_-1px_1px_rgba(250,204,21,0.35)]"
            />
          ))}
        </div>

        {/* Subtle Vertical Vessel Fill Meter on Landing Scrollytelling Mode */}
        {isScrolly && fillBarScaleY && fillPctRef && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed right-5 sm:right-7 top-1/2 z-30 hidden md:flex -translate-y-1/2 flex-col items-center gap-2.5"
          >
            <div className="relative h-32 w-1.5 overflow-hidden rounded-full border border-white/25 bg-[#0B0A09]/70 backdrop-blur-md">
              <motion.div
                style={{ scaleY: fillBarScaleY }}
                className="h-full w-full origin-bottom rounded-full bg-gradient-to-t from-[#B45309] via-[#F59E0B] to-[#FFFBEB]"
              />
            </div>
            <span
              ref={fillPctRef}
              className="font-mono text-[10px] font-semibold tabular-nums text-[#FEF3C7]/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
            >
              00%
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
