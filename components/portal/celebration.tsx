"use client";

import { useEffect, useRef } from "react";

const COLORS = ["#6366f1", "#38bdf8", "#f472b6", "#facc15", "#34d399", "#fb923c", "#a78bfa", "#f43f5e"];

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  w: number;
  h: number;
  color: string;
  shape: "rect" | "circle" | "strip";
  wobble: number;
}

/**
 * Party-popper confetti: two bursts from the bottom corners, then the pieces flutter down.
 * Plays once each time `fireKey` changes. Skipped for reduced-motion users.
 */
export function Celebration({ fireKey }: { fireKey: string | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!fireKey || !canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.scale(dpr, dpr);

    const pieces: Piece[] = [];
    const perSide = W < 640 ? 90 : 140;
    const burst = (fromLeft: boolean) => {
      for (let i = 0; i < perSide; i++) {
        // Aim up and towards the centre, with spread.
        const angle = (fromLeft ? -60 : -120) * (Math.PI / 180) + (Math.random() - 0.5) * 0.9;
        const speed = (W < 640 ? 11 : 15) + Math.random() * 9;
        const shapes = ["rect", "circle", "strip"] as const;
        pieces.push({
          x: fromLeft ? -10 : W + 10,
          y: H + 10,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          rot: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 0.35,
          w: 6 + Math.random() * 6,
          h: 4 + Math.random() * 5,
          color: COLORS[(Math.random() * COLORS.length) | 0],
          shape: shapes[(Math.random() * shapes.length) | 0],
          wobble: Math.random() * Math.PI * 2,
        });
      }
    };
    burst(true);
    burst(false);
    // A second, smaller pop a moment later.
    const second = window.setTimeout(() => {
      burst(true);
      burst(false);
      pieces.splice(0, Math.max(0, pieces.length - perSide * 3));
    }, 450);

    const start = performance.now();
    const DURATION = 4200;
    let raf = 0;
    const frame = (now: number) => {
      const t = now - start;
      ctx.clearRect(0, 0, W, H);
      const fade = t > DURATION - 900 ? Math.max(0, (DURATION - t) / 900) : 1;
      for (const p of pieces) {
        p.vy += 0.32; // gravity
        p.vx *= 0.985; // air drag
        p.vy *= 0.985;
        p.wobble += 0.12;
        p.x += p.vx + Math.sin(p.wobble) * 0.6;
        p.y += p.vy;
        p.rot += p.vr;
        if (p.y > H + 40) continue;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === "circle") {
          ctx.beginPath();
          ctx.arc(0, 0, p.h / 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === "strip") {
          ctx.fillRect(-p.w / 2, -1.5, p.w * 1.6, 3 * Math.abs(Math.cos(p.wobble)) + 1);
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.wobble)) + 1);
        }
        ctx.restore();
      }
      if (t < DURATION) raf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      window.clearTimeout(second);
      cancelAnimationFrame(raf);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [fireKey]);

  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 z-[60] h-full w-full" />;
}
