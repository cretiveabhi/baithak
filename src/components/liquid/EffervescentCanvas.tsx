import { useEffect, useRef } from 'react';
import type { MotionValue } from 'motion/react';

export interface EffervescentCanvasProps {
  /**
   * - 'scrollytelling': Landing/Auth view — liquid rises from 0% -> 100% inside the sculpted
   *   glass vessel as the user scrolls, sloshing dynamically with scroll velocity.
   * - 'dashboard': Logged-in workspace — gentle, low-opacity golden liquid tide along the lower
   *   glass base with soft rising micro-bubbles so white editor text stays razor-sharp.
   * - 'ambient': Initializing screen — calm golden tide with rising micro-bubbles.
   */
  mode: 'scrollytelling' | 'dashboard' | 'ambient';
  scrollProgress?: MotionValue<number>;
  scrollVelocity?: MotionValue<number>;
  dashboardFillLevel?: number;
  fillPctRef?: React.RefObject<HTMLSpanElement | null>;
}

const BUBBLE_COUNT_SCROLL = 165;
const BUBBLE_COUNT_DASHBOARD = 76;
const FIZZ_POOL_SIZE = 180;
const FOAM_CELLS = 72;

/**
 * 60fps HTML5 Canvas Golden-Amber Lager Fluid & Effervescence Simulation.
 * - Rich translucent golden-amber gradient (#B45309 & #D97706 base -> #F59E0B body -> #FACC15 top)
 * - Undulating internal caustic light waves for luminous depth
 * - Thick, bubbly ivory-white foam head (#FFFBEB / #FEF3C7) atop a multi-frequency sloshing wave
 * - Rising golden-white carbonation bubbles that wobble upward and pop into fine sparkling fizz
 */
export function EffervescentCanvas({
  mode,
  scrollProgress,
  scrollVelocity,
  dashboardFillLevel = 0.22,
  fillPctRef,
}: EffervescentCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progressRef = useRef(scrollProgress);
  const velocityRef = useRef(scrollVelocity);
  const dashFillRef = useRef(dashboardFillLevel);
  const labelRef = useRef(fillPctRef);

  progressRef.current = scrollProgress;
  velocityRef.current = scrollVelocity;
  dashFillRef.current = dashboardFillLevel;
  labelRef.current = fillPctRef;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = canvas.parentElement?.clientWidth || window.innerWidth;
    let height = canvas.parentElement?.clientHeight || window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resize() {
      if (!canvas) return;
      const parent = canvas.parentElement;
      width = parent ? parent.clientWidth : window.innerWidth;
      height = parent ? parent.clientHeight : window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }

    resize();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(canvas.parentElement);
    }
    window.addEventListener('resize', resize, { passive: true });

    const isScrolly = mode === 'scrollytelling';
    const isDashboard = mode === 'dashboard';
    const bubbleCount = isScrolly ? BUBBLE_COUNT_SCROLL : BUBBLE_COUNT_DASHBOARD;

    // Carbonation bubbles
    const bX = new Float32Array(bubbleCount);
    const bY = new Float32Array(bubbleCount);
    const bVX = new Float32Array(bubbleCount);
    const bVY = new Float32Array(bubbleCount);
    const bRadius = new Float32Array(bubbleCount);
    const bPhase = new Float32Array(bubbleCount);
    const bWobble = new Float32Array(bubbleCount);
    const bTint = new Uint8Array(bubbleCount); // 0: sunlit yellow, 1: ivory white, 2: pale cream

    function spawnBubble(i: number, initial: boolean, waterTopY: number) {
      bX[i] = Math.random() * width;
      const submergedSpan = Math.max(36, height - waterTopY);
      bY[i] = initial
        ? isScrolly
          ? height - Math.random() * Math.min(height, submergedSpan + 80)
          : height - Math.random() * height * 0.72
        : height + 6 + Math.random() * 28;
      bVX[i] = 0;
      bVY[i] = isScrolly ? -(42 + Math.random() * 96) : -(24 + Math.random() * 48);
      bRadius[i] = isScrolly ? 1.1 + Math.random() * 3.1 : 0.9 + Math.random() * 2.1;
      bPhase[i] = Math.random() * Math.PI * 2;
      bWobble[i] = 1.4 + Math.random() * 2.5;
      const roll = Math.random();
      bTint[i] = roll < 0.52 ? 1 : roll < 0.84 ? 2 : 0;
    }

    for (let i = 0; i < bubbleCount; i++) {
      spawnBubble(i, true, isScrolly ? height * 0.9 : height * 0.78);
    }

    // Sparkling fizz droplets spraying above the foam when bubbles pop
    const fX = new Float32Array(FIZZ_POOL_SIZE);
    const fY = new Float32Array(FIZZ_POOL_SIZE);
    const fVX = new Float32Array(FIZZ_POOL_SIZE);
    const fVY = new Float32Array(FIZZ_POOL_SIZE);
    const fLife = new Float32Array(FIZZ_POOL_SIZE);
    const fMaxLife = new Float32Array(FIZZ_POOL_SIZE);
    const fSize = new Float32Array(FIZZ_POOL_SIZE);
    const fTint = new Uint8Array(FIZZ_POOL_SIZE);
    let fizzCursor = 0;

    function emitFizzBurst(x: number, y: number, count: number) {
      for (let k = 0; k < count; k++) {
        const idx = fizzCursor;
        fizzCursor = (fizzCursor + 1) % FIZZ_POOL_SIZE;
        const angle = -Math.PI * (0.16 + Math.random() * 0.68);
        const speed = 28 + Math.random() * 88;
        fX[idx] = x + (Math.random() - 0.5) * 10;
        fY[idx] = y - 6 - Math.random() * 6;
        fVX[idx] = Math.cos(angle) * speed;
        fVY[idx] = Math.sin(angle) * speed;
        fMaxLife[idx] = 0.38 + Math.random() * 0.48;
        fLife[idx] = fMaxLife[idx];
        fSize[idx] = 0.85 + Math.random() * 1.85;
        fTint[idx] = Math.random() < 0.62 ? 1 : 0;
      }
    }

    // Bubbly creamy foam head lobes riding the wave crest
    const foamNormX = new Float32Array(FOAM_CELLS);
    const foamRadius = new Float32Array(FOAM_CELLS);
    const foamOffsetY = new Float32Array(FOAM_CELLS);
    const foamPhase = new Float32Array(FOAM_CELLS);
    const foamCrown = new Uint8Array(FOAM_CELLS);
    for (let i = 0; i < FOAM_CELLS; i++) {
      foamNormX[i] = (i + Math.random() * 0.72) / FOAM_CELLS;
      foamCrown[i] = i % 3 === 0 ? 1 : 0;
      foamRadius[i] = foamCrown[i] ? 8 + Math.random() * 12 : 11 + Math.random() * 15;
      foamOffsetY[i] = foamCrown[i] ? -16 + Math.random() * 8 : -5 + Math.random() * 13;
      foamPhase[i] = Math.random() * Math.PI * 2;
    }

    // Pointer interaction to stir bubbles subtly inside the glass
    let mouseX = -999;
    let mouseY = -999;
    let mouseActive = false;

    function handlePointerMove(e: PointerEvent) {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      mouseX = e.clientX - rect.left;
      mouseY = e.clientY - rect.top;
      mouseActive = mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height;
    }
    function handlePointerLeave() {
      mouseActive = false;
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave, { passive: true });

    let smoothFill = isScrolly ? 0.04 : dashFillRef.current;
    let sloshEnergy = 0;
    let sloshTilt = 0;
    let elapsed = 0;
    let lastReportedPct = -1;
    let lastTime = performance.now();
    let rafId = 0;

    function computeWaveY(
      x: number,
      baseSurfaceY: number,
      amp: number,
      tilt: number,
      time: number,
      phaseShift: number
    ): number {
      const nx = x / Math.max(1, width);
      const tiltOffset = (nx - 0.5) * tilt;
      const w1 = Math.sin(nx * Math.PI * 2.4 + time * 1.9 + phaseShift) * amp;
      const w2 = Math.sin(nx * Math.PI * 5.2 - time * 2.7 + phaseShift * 1.3) * (amp * 0.36);
      const w3 = Math.cos(nx * Math.PI * 8.6 + time * 3.4 + phaseShift) * (amp * 0.14);
      return baseSurfaceY + tiltOffset + w1 + w2 + w3;
    }

    function renderFrame(now: number) {
      if (!ctx) return;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (!prefersReducedMotion) {
        elapsed += dt;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;

      // Deep warm obsidian vessel void (#070605)
      ctx.fillStyle = '#070605';
      ctx.fillRect(0, 0, width, height);

      // Compute fill level & slosh dynamics
      let targetFill: number;
      if (isScrolly) {
        const rawProgress = Math.max(0, Math.min(1, progressRef.current?.get() ?? 0));
        // Smooth 0% -> 100% fill rise inside the sculpted glass vessel
        targetFill = rawProgress;
        const rawVel = velocityRef.current?.get() ?? 0;
        const absVel = Math.min(2.6, Math.abs(rawVel) * 0.95);
        sloshEnergy += (absVel - sloshEnergy) * (1 - Math.exp(-5.6 * dt));
        const targetTilt = Math.max(-34, Math.min(34, rawVel * 24));
        sloshTilt += (targetTilt - sloshTilt) * (1 - Math.exp(-5.0 * dt));
      } else {
        targetFill = dashFillRef.current;
        sloshEnergy += (0 - sloshEnergy) * (1 - Math.exp(-4.0 * dt));
        sloshTilt += (Math.sin(elapsed * 0.55) * 4.5 - sloshTilt) * (1 - Math.exp(-3.0 * dt));
      }

      smoothFill += (targetFill - smoothFill) * (1 - Math.exp(-6.2 * dt));

      const labelEl = labelRef.current?.current;
      if (labelEl) {
        const pct = Math.round(smoothFill * 100);
        if (pct !== lastReportedPct) {
          lastReportedPct = pct;
          labelEl.textContent = `${String(pct).padStart(2, '0')}%`;
        }
      }

      // Base surface Y inside the glass container (0% starts with a glowing golden pool at the base,
      // rising seamlessly all the way up to 100% full brim)
      const effectiveVisualFill = isScrolly
        ? 0.05 + smoothFill * 0.95
        : Math.max(0.16, Math.min(0.28, smoothFill));
      const baseSurfaceY = height * (1 - effectiveVisualFill);
      const waveAmp = isScrolly ? 7.5 + sloshEnergy * 15.5 : 5.2;

      // Ambient warm backlight aura inside the glass above the liquid
      const auraAlpha = isDashboard ? 0.14 : 0.18 + smoothFill * 0.14;
      const auraGrad = ctx.createRadialGradient(
        width * 0.5,
        Math.min(height * 0.85, baseSurfaceY + 60),
        10,
        width * 0.5,
        Math.min(height * 0.85, baseSurfaceY + 60),
        Math.max(width, height) * 0.65
      );
      auraGrad.addColorStop(0, `rgba(245, 158, 11, ${auraAlpha})`);
      auraGrad.addColorStop(0.5, `rgba(180, 83, 9, ${auraAlpha * 0.45})`);
      auraGrad.addColorStop(1, 'rgba(7, 6, 5, 0)');
      ctx.fillStyle = auraGrad;
      ctx.fillRect(0, 0, width, height);

      // Overall liquid opacity (rich translucent lager on landing; gentle calm low-opacity tide in dashboard)
      const liquidAlpha = isDashboard ? 0.34 : isScrolly ? 0.92 : 0.44;
      const stepX = Math.max(10, Math.floor(width / 84));

      // 1) Back depth wave layer for parallax sloshing
      ctx.save();
      ctx.globalAlpha = liquidAlpha * 0.42;
      ctx.beginPath();
      ctx.moveTo(0, height + 4);
      for (let x = 0; x <= width + stepX; x += stepX) {
        const sy = computeWaveY(
          x,
          baseSurfaceY - 7,
          waveAmp * 0.82,
          -sloshTilt * 0.6,
          elapsed * 0.82,
          1.6
        );
        ctx.lineTo(x, sy);
      }
      ctx.lineTo(width, height + 4);
      ctx.closePath();
      const rearGrad = ctx.createLinearGradient(0, Math.max(0, baseSurfaceY - 24), 0, height);
      rearGrad.addColorStop(0, '#FACC15');
      rearGrad.addColorStop(0.55, '#D97706');
      rearGrad.addColorStop(1, '#B45309');
      ctx.fillStyle = rearGrad;
      ctx.fill();
      ctx.restore();

      // 2) Primary Golden-Amber Lager Liquid Body
      //    Base: deep honey-orange (#B45309 & #D97706) -> Middle: glowing golden lager (#F59E0B) -> Top: sunlit yellow (#FACC15)
      ctx.save();
      ctx.globalAlpha = liquidAlpha;
      ctx.beginPath();
      ctx.moveTo(0, height + 4);
      for (let x = 0; x <= width + stepX; x += stepX) {
        const sy = computeWaveY(x, baseSurfaceY, waveAmp, sloshTilt, elapsed, 0);
        ctx.lineTo(x, sy);
      }
      ctx.lineTo(width, height + 4);
      ctx.closePath();

      const liquidTopY = Math.max(0, baseSurfaceY - waveAmp);
      const beerGrad = ctx.createLinearGradient(0, liquidTopY, 0, height);
      beerGrad.addColorStop(0, '#FACC15');
      beerGrad.addColorStop(0.26, '#F59E0B');
      beerGrad.addColorStop(0.68, '#D97706');
      beerGrad.addColorStop(1, '#B45309');
      ctx.fillStyle = beerGrad;
      ctx.fill();

      // Clip inside liquid body for internal caustic light waves & glass-wall cylindrical shading
      ctx.clip();

      // Luminous internal caustic light ribbons
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const liquidHeight = Math.max(120, height - baseSurfaceY);
      const causticBands = isDashboard ? 2 : 4;
      for (let b = 0; b < causticBands; b++) {
        const frac = (b + 0.45) / (causticBands + 0.3);
        const bandY = baseSurfaceY + liquidHeight * frac;
        ctx.beginPath();
        for (let x = 0; x <= width + 24; x += 24) {
          const nx = x / Math.max(1, width);
          const cy =
            bandY +
            Math.sin(nx * Math.PI * (2.6 + b * 0.7) + elapsed * (1.1 + b * 0.25) + b * 1.9) *
              (18 + sloshEnergy * 9) +
            Math.cos(nx * Math.PI * 4.5 - elapsed * 0.9 + b) * 8;
          if (x === 0) ctx.moveTo(x, cy);
          else ctx.lineTo(x, cy);
        }
        ctx.strokeStyle =
          b % 2 === 0 ? 'rgba(254, 240, 138, 0.20)' : 'rgba(255, 251, 235, 0.14)';
        ctx.lineWidth = isDashboard ? 32 : 46;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      // Warm backlit amber core glow centered in the glass vessel
      const coreGlow = ctx.createRadialGradient(
        width * 0.5,
        baseSurfaceY + liquidHeight * 0.44,
        16,
        width * 0.5,
        baseSurfaceY + liquidHeight * 0.44,
        Math.max(width * 0.42, liquidHeight * 0.58)
      );
      coreGlow.addColorStop(0, 'rgba(254, 240, 138, 0.34)');
      coreGlow.addColorStop(0.52, 'rgba(250, 204, 21, 0.12)');
      coreGlow.addColorStop(1, 'rgba(180, 83, 9, 0)');
      ctx.fillStyle = coreGlow;
      ctx.fillRect(0, liquidTopY - 20, width, height - liquidTopY + 30);
      ctx.restore();

      // Subtle cylindrical edge depth along left and right glass walls
      const wallShadow = ctx.createLinearGradient(0, 0, width, 0);
      wallShadow.addColorStop(0, 'rgba(67, 20, 7, 0.46)');
      wallShadow.addColorStop(0.1, 'rgba(120, 53, 15, 0.14)');
      wallShadow.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
      wallShadow.addColorStop(0.9, 'rgba(120, 53, 15, 0.14)');
      wallShadow.addColorStop(1, 'rgba(67, 20, 7, 0.46)');
      ctx.fillStyle = wallShadow;
      ctx.fillRect(0, liquidTopY - 20, width, height - liquidTopY + 30);

      ctx.restore(); // end liquid body clip

      // 3) Thick Creamy Ivory-White Foam Head (#FFFBEB / #FEF3C7) atop the sloshing wave
      const foamVisible = baseSurfaceY > -28;
      if (foamVisible) {
        const foamThickness = isDashboard ? 14 : 26 + sloshEnergy * 7;
        ctx.save();
        ctx.globalAlpha = isDashboard ? 0.44 : 0.96;

        ctx.beginPath();
        for (let x = 0; x <= width + stepX; x += stepX) {
          const sy = computeWaveY(x, baseSurfaceY - foamThickness * 0.62, waveAmp, sloshTilt, elapsed, 0);
          if (x === 0) ctx.moveTo(x, sy);
          else ctx.lineTo(x, sy);
        }
        for (let x = width + stepX; x >= 0; x -= stepX) {
          const sy = computeWaveY(
            x,
            baseSurfaceY + foamThickness * 0.46,
            waveAmp * 0.92,
            sloshTilt,
            elapsed,
            0.12
          );
          ctx.lineTo(x, sy);
        }
        ctx.closePath();

        const foamGrad = ctx.createLinearGradient(
          0,
          baseSurfaceY - foamThickness,
          0,
          baseSurfaceY + foamThickness * 0.6
        );
        foamGrad.addColorStop(0, '#FFFBEB');
        foamGrad.addColorStop(0.58, '#FEF3C7');
        foamGrad.addColorStop(1, 'rgba(250, 204, 21, 0.18)');
        ctx.fillStyle = foamGrad;
        ctx.fill();

        // Bubbly sculpted ivory foam lobes along the crest
        const activeFoamCount = isDashboard ? Math.floor(FOAM_CELLS * 0.55) : FOAM_CELLS;
        for (let i = 0; i < activeFoamCount; i++) {
          const fx =
            ((foamNormX[i] + elapsed * 0.009 + Math.sin(elapsed * 0.7 + foamPhase[i]) * 0.006) % 1) *
            width;
          const fy =
            computeWaveY(fx, baseSurfaceY, waveAmp, sloshTilt, elapsed, 0) +
            foamOffsetY[i] * (isDashboard ? 0.52 : 1.0) +
            Math.sin(elapsed * 2.1 + foamPhase[i]) * 1.8;
          const fr =
            foamRadius[i] *
            (isDashboard ? 0.58 : 1.0) *
            (0.9 + 0.14 * Math.sin(elapsed * 1.8 + foamPhase[i]));

          const cg = ctx.createRadialGradient(
            fx - fr * 0.22,
            fy - fr * 0.22,
            fr * 0.1,
            fx,
            fy,
            fr
          );
          if (foamCrown[i]) {
            cg.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
            cg.addColorStop(0.62, 'rgba(255, 251, 235, 0.86)');
            cg.addColorStop(1, 'rgba(254, 243, 199, 0)');
          } else {
            cg.addColorStop(0, 'rgba(255, 251, 235, 0.90)');
            cg.addColorStop(0.62, 'rgba(254, 243, 199, 0.65)');
            cg.addColorStop(1, 'rgba(253, 230, 138, 0)');
          }
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(fx, fy, fr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 4) Continuously Spawning Golden-White Carbonation Bubbles (wobbling upward & popping)
      for (let i = 0; i < bubbleCount; i++) {
        if (!prefersReducedMotion) {
          bY[i] += bVY[i] * dt;
          bX[i] += (Math.sin(elapsed * bWobble[i] + bPhase[i]) * 14 + bVX[i]) * dt;
          bVX[i] *= 0.92;

          if (mouseActive && isScrolly) {
            const dx = bX[i] - mouseX;
            const dy = bY[i] - mouseY;
            const dSq = dx * dx + dy * dy;
            if (dSq < 11000 && dSq > 4) {
              const dist = Math.sqrt(dSq);
              bVX[i] += ((-dy / dist) * (1 - dist / 105) * 95) * dt * 2.0;
            }
          }

          if (bX[i] < 6) bX[i] = width - 6;
          if (bX[i] > width - 6) bX[i] = 6;
        }

        const localWaterY = computeWaveY(bX[i], baseSurfaceY, waveAmp, sloshTilt, elapsed, 0);

        if (isScrolly) {
          // Pop at the foam crest into sparkling fizz droplets spraying above the surface
          if (bY[i] <= localWaterY + 3) {
            if (localWaterY > 12 && localWaterY < height - 12) {
              emitFizzBurst(bX[i], localWaterY, bRadius[i] > 2.3 ? 3 : 1);
            }
            spawnBubble(i, false, baseSurfaceY);
            continue;
          }
        } else {
          // In dashboard mode: bubbles rise through the lower golden tide and fade softly upward
          if (bY[i] < height * 0.25) {
            spawnBubble(i, false, baseSurfaceY);
            continue;
          }
          if (bY[i] <= localWaterY + 2 && bY[i] >= localWaterY - 4 && Math.random() < 0.08) {
            emitFizzBurst(bX[i], localWaterY, 1);
          }
        }

        const r = bRadius[i];
        const tint = bTint[i];
        const aboveWater = bY[i] < localWaterY;
        const alpha = isDashboard
          ? aboveWater
            ? Math.max(0, ((bY[i] - height * 0.25) / Math.max(1, localWaterY - height * 0.25)) * 0.28)
            : 0.56
          : 0.86;

        if (alpha <= 0.02) continue;

        ctx.beginPath();
        ctx.arc(bX[i], bY[i], r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 251, 235, ${alpha * 0.22})`;
        ctx.fill();
        ctx.strokeStyle =
          tint === 1
            ? `rgba(255, 251, 235, ${alpha})`
            : tint === 2
              ? `rgba(254, 243, 199, ${alpha * 0.92})`
              : `rgba(250, 204, 21, ${alpha * 0.88})`;
        ctx.lineWidth = 0.95;
        ctx.stroke();

        // Crisp micro specular glint on each bubble
        ctx.beginPath();
        ctx.arc(bX[i] - r * 0.28, bY[i] - r * 0.28, Math.max(0.45, r * 0.28), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, alpha * 1.1)})`;
        ctx.fill();
      }

      // 5) Fine Sparkling Fizz Droplets Spraying Slightly Above the Foam
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < FIZZ_POOL_SIZE; i++) {
        if (fLife[i] <= 0) continue;
        if (!prefersReducedMotion) {
          fLife[i] -= dt;
          fVY[i] += 185 * dt;
          fX[i] += fVX[i] * dt;
          fY[i] += fVY[i] * dt;
        }
        if (fLife[i] <= 0) continue;
        const lifeFrac = Math.max(0, fLife[i] / fMaxLife[i]);
        const fizzAlpha = lifeFrac * (isDashboard ? 0.45 : 0.95);
        ctx.fillStyle =
          fTint[i] === 0
            ? `rgba(250, 204, 21, ${fizzAlpha})`
            : `rgba(255, 251, 235, ${fizzAlpha})`;
        ctx.beginPath();
        ctx.arc(fX[i], fY[i], fSize[i] * (0.45 + lifeFrac * 0.65), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    }

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [mode]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 h-full w-full"
    />
  );
}
