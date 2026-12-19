import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';

/**
 * Lightweight interactive SVG/Canvas orbital visual representing trust,
 * transparency, and interconnected civic regulation without heavy WebGL.
 */
export function HeroOrbCanvas() {
  const canvasRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let frameId;
    let t = 0;

    const handleMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      pointerRef.current = {
        x: ((e.clientX - rect.left) / rect.width - 0.5) * 18,
        y: ((e.clientY - rect.top) / rect.height - 0.5) * 18,
      };
    };

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const cx = width / 2 + pointerRef.current.x * 0.45;
      const cy = height / 2 + pointerRef.current.y * 0.45;
      const baseR = Math.min(width, height) * 0.34;

      // Ambient forest-green radial halo
      const halo = ctx.createRadialGradient(cx, cy, baseR * 0.15, cx, cy, baseR * 1.38);
      halo.addColorStop(0, 'rgba(229, 169, 60, 0.22)');
      halo.addColorStop(0.45, 'rgba(45, 106, 79, 0.22)');
      halo.addColorStop(1, 'rgba(19, 52, 41, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 1.38, 0, Math.PI * 2);
      ctx.fill();

      // Core layered rings
      const rings = [
        { rx: baseR * 1.08, ry: baseR * 0.46, rot: 0.35 + t * 0.12, alpha: 0.45, color: '#C7D6CA' },
        { rx: baseR * 1.08, ry: baseR * 0.46, rot: -0.58 - t * 0.09, alpha: 0.35, color: '#E5A93C' },
        { rx: baseR * 0.88, ry: baseR * 0.88, rot: t * 0.05, alpha: 0.3, color: '#A3BAA8' },
      ];

      rings.forEach((r) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(r.rot);
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = r.alpha;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(0, 0, r.rx, r.ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Orbiting trust node
        const angle = t * 0.65 + r.rot * 2.2;
        const nx = Math.cos(angle) * r.rx;
        const ny = Math.sin(angle) * r.ry;
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = r.color === '#E5A93C' ? '#E5A93C' : '#FBF8F1';
        ctx.beginPath();
        ctx.arc(nx, ny, r.color === '#E5A93C' ? 4.5 : 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Central geometric sphere shell
      const sphereGrad = ctx.createRadialGradient(
        cx - baseR * 0.22,
        cy - baseR * 0.25,
        baseR * 0.08,
        cx,
        cy,
        baseR * 0.68
      );
      sphereGrad.addColorStop(0, '#40916C');
      sphereGrad.addColorStop(0.55, '#1B4332');
      sphereGrad.addColorStop(1, '#0C211A');
      ctx.fillStyle = sphereGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 0.66, 0, Math.PI * 2);
      ctx.fill();

      // Subtle latitude arcs across sphere
      ctx.strokeStyle = 'rgba(227, 234, 228, 0.22)';
      ctx.lineWidth = 1;
      for (let i = -2; i <= 2; i += 1) {
        const yOff = i * baseR * 0.2;
        const chord = Math.sqrt(Math.max(0, (baseR * 0.66) ** 2 - yOff ** 2));
        ctx.beginPath();
        ctx.ellipse(cx, cy + yOff, chord, chord * 0.16, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Inner marigold beacon
      const pulse = 1 + Math.sin(t * 2.2) * 0.12;
      ctx.fillStyle = '#E5A93C';
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(cx, cy, 8.5 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(229, 169, 60, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 18 * pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
      t += 0.012;
      frameId = window.requestAnimationFrame(draw);
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    frameId = window.requestAnimationFrame(draw);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.cancelAnimationFrame(frameId);
    };
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
      className="relative mx-auto flex h-[360px] w-full max-w-[440px] items-center justify-center sm:h-[420px]"
      aria-label="Abstract interactive civic trust sphere visual"
    >
      <canvas ref={canvasRef} className="h-full w-full" />
    </motion.div>
  );
}
