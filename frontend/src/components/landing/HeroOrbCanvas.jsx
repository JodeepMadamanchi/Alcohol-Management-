import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';

/**
 * Refined 2D-canvas civic trust globe representing responsible regulation,
 * transparent oversight, and interconnected portal monitoring.
 * Palette: dark forest green, sage, marigold gold, and warm cream.
 */
const GLOBE_HUBS = [
  { lat: 0.42, lon: -0.55, label: 'citizen' },
  { lat: -0.22, lon: 0.62, label: 'shopkeeper' },
  { lat: 0.68, lon: 0.85, label: 'admin' },
  { lat: -0.52, lon: -0.28, label: 'healthcare' },
  { lat: 0.12, lon: 0.08, label: 'core' },
  { lat: 0.18, lon: 2.05, label: 'west' },
  { lat: -0.35, lon: -1.85, label: 'south' },
];

const HUB_ARCS = [
  [0, 4],
  [1, 4],
  [2, 4],
  [3, 4],
  [0, 2],
  [1, 3],
  [2, 5],
  [0, 6],
];

function buildFibonacciPoints(count) {
  const pts = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i += 1) {
    const y = 1 - (i / (count - 1)) * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    pts.push({
      x: Math.cos(theta) * radius,
      y,
      z: Math.sin(theta) * radius,
      major: i % 11 === 0,
    });
  }
  return pts;
}

const LATTICE_POINTS = buildFibonacciPoints(185);

function latLonToVec(lat, lon) {
  const cl = Math.cos(lat);
  return { x: cl * Math.cos(lon), y: Math.sin(lat), z: cl * Math.sin(lon) };
}

function rotatePoint(p, rotY, rotX) {
  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);
  const x1 = p.x * cosY + p.z * sinY;
  const z1 = -p.x * sinY + p.z * cosY;

  const cosX = Math.cos(rotX);
  const sinX = Math.sin(rotX);
  const y2 = p.y * cosX - z1 * sinX;
  const z2 = p.y * sinX + z1 * cosX;

  return { x: x1, y: y2, z: z2 };
}

function projectArcPoints(pA, pB, segments = 24, lift = 1.06) {
  const pts = [];
  for (let i = 0; i <= segments; i += 1) {
    const u = i / segments;
    const vx = pA.x * (1 - u) + pB.x * u;
    const vy = pA.y * (1 - u) + pB.y * u;
    const vz = pA.z * (1 - u) + pB.z * u;
    const len = Math.hypot(vx, vy, vz) || 1;
    const bulge = 1 + Math.sin(u * Math.PI) * (lift - 1);
    pts.push({ x: (vx / len) * bulge, y: (vy / len) * bulge, z: (vz / len) * bulge });
  }
  return pts;
}

function buildOrbitEllipsePoint(angle, rx, ry, tiltX, tiltZ) {
  const x = Math.cos(angle) * rx;
  const z = Math.sin(angle) * ry;
  const y = 0;
  // Tilt around X
  const y1 = y * Math.cos(tiltX) - z * Math.sin(tiltX);
  const z1 = y * Math.sin(tiltX) + z * Math.cos(tiltX);
  // Tilt around Z
  const x2 = x * Math.cos(tiltZ) - y1 * Math.sin(tiltZ);
  const y2 = x * Math.sin(tiltZ) + y1 * Math.cos(tiltZ);
  return { x: x2, y: y2, z: z1 };
}

export function HeroOrbCanvas() {
  const canvasRef = useRef(null);
  const targetPtrRef = useRef({ x: 0, y: 0 });
  const smoothPtrRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    let frameId = null;
    let t = 0;

    const handleMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetPtrRef.current = {
        x: Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2)),
        y: Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2)),
      };
    };

    const drawOrbitHalf = (cx, cy, cfg, isFront, isDark) => {
      const steps = 96;
      const strokeBase =
        cfg.tone === 'gold'
          ? isDark
            ? 'rgba(240, 197, 110,'
            : 'rgba(217, 147, 38,'
          : isDark
            ? 'rgba(163, 186, 168,'
            : 'rgba(45, 106, 79,';

      ctx.lineWidth = isFront ? cfg.width : cfg.width * 0.8;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= steps; i += 1) {
        const angle = (i / steps) * Math.PI * 2;
        const p = buildOrbitEllipsePoint(angle, cfg.rx, cfg.ry, cfg.tiltX, cfg.tiltZ);
        const visible = isFront ? p.z >= 0 : p.z < 0;
        if (visible) {
          if (!started) {
            ctx.moveTo(cx + p.x, cy + p.y);
            started = true;
          } else {
            ctx.lineTo(cx + p.x, cy + p.y);
          }
        } else {
          started = false;
        }
      }
      ctx.strokeStyle = `${strokeBase}${isFront ? cfg.frontAlpha : cfg.backAlpha})`;
      ctx.stroke();

      // Draw orbiting trust nodes belonging to this depth layer
      cfg.nodes.forEach((node) => {
        const p = buildOrbitEllipsePoint(
          t * node.speed + node.offset,
          cfg.rx,
          cfg.ry,
          cfg.tiltX,
          cfg.tiltZ
        );
        const visible = isFront ? p.z >= 0 : p.z < 0;
        if (!visible) return;
        const depthScale = isFront ? 1 : 0.72;
        const nx = cx + p.x;
        const ny = cy + p.y;

        // Soft glow halo
        const glowR = node.r * 3.1 * depthScale;
        const glow = ctx.createRadialGradient(nx, ny, 0.5, nx, ny, glowR);
        if (node.gold) {
          glow.addColorStop(0, isFront ? 'rgba(240, 197, 110, 0.65)' : 'rgba(229, 169, 60, 0.25)');
          glow.addColorStop(1, 'rgba(229, 169, 60, 0)');
        } else {
          glow.addColorStop(0, isFront ? 'rgba(253, 251, 246, 0.75)' : 'rgba(199, 214, 202, 0.22)');
          glow.addColorStop(1, 'rgba(199, 214, 202, 0)');
        }
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(nx, ny, glowR, 0, Math.PI * 2);
        ctx.fill();

        // Crisp node core
        ctx.fillStyle = node.gold ? '#E5A93C' : isDark ? '#FDFBF6' : '#FBF8F1';
        ctx.beginPath();
        ctx.arc(nx, ny, node.r * depthScale, 0, Math.PI * 2);
        ctx.fill();

        if (isFront) {
          ctx.strokeStyle = node.gold ? 'rgba(19, 52, 41, 0.45)' : 'rgba(27, 67, 50, 0.4)';
          ctx.lineWidth = 0.85;
          ctx.stroke();
        }
      });
    };

    const drawDialRing = (cx, cy, radius, isDark) => {
      ctx.save();
      ctx.translate(cx, cy);

      // Subtle outer hairline circle
      ctx.strokeStyle = isDark ? 'rgba(163, 186, 168, 0.16)' : 'rgba(27, 67, 50, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();

      // Inner companion ring
      ctx.strokeStyle = isDark ? 'rgba(229, 169, 60, 0.14)' : 'rgba(184, 119, 22, 0.14)';
      ctx.setLineDash([2, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.915, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Calibrated regulatory ticks (slow drift)
      ctx.rotate(t * 0.045);
      const totalTicks = 72;
      for (let i = 0; i < totalTicks; i += 1) {
        const angle = (i / totalTicks) * Math.PI * 2;
        const isCardinal = i % 18 === 0;
        const isMajor = i % 6 === 0;
        const inner = radius * (isCardinal ? 0.93 : isMajor ? 0.955 : 0.975);
        const outer = radius * 1.005;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
        ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
        ctx.lineWidth = isCardinal ? 1.8 : isMajor ? 1.15 : 0.7;
        ctx.strokeStyle = isCardinal
          ? isDark
            ? 'rgba(240, 197, 110, 0.65)'
            : 'rgba(184, 119, 22, 0.62)'
          : isMajor
            ? isDark
              ? 'rgba(199, 214, 202, 0.42)'
              : 'rgba(36, 88, 66, 0.34)'
            : isDark
              ? 'rgba(163, 186, 168, 0.18)'
              : 'rgba(45, 106, 79, 0.16)';
        ctx.stroke();
      }
      ctx.restore();
    };

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) {
        if (!reducedMotion) frameId = window.requestAnimationFrame(draw);
        return;
      }

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      const isDark = document.documentElement.classList.contains('dark');

      // Smooth damped pointer parallax
      smoothPtrRef.current.x += (targetPtrRef.current.x - smoothPtrRef.current.x) * 0.06;
      smoothPtrRef.current.y += (targetPtrRef.current.y - smoothPtrRef.current.y) * 0.06;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const cx = width / 2 + smoothPtrRef.current.x * 7;
      const cy = height / 2 + smoothPtrRef.current.y * 7;
      const R = Math.min(width, height) * 0.305;

      // 1. Soft atmospheric backdrop glow (balanced to not compete with cards)
      const ambient = ctx.createRadialGradient(cx, cy, R * 0.35, cx, cy, R * 1.62);
      ambient.addColorStop(0, isDark ? 'rgba(64, 145, 108, 0.24)' : 'rgba(45, 106, 79, 0.18)');
      ambient.addColorStop(0.5, isDark ? 'rgba(229, 169, 60, 0.10)' : 'rgba(229, 169, 60, 0.11)');
      ambient.addColorStop(1, 'rgba(19, 52, 41, 0)');
      ctx.fillStyle = ambient;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.62, 0, Math.PI * 2);
      ctx.fill();

      // Subtle grounded drop shadow in light mode
      if (!isDark) {
        const drop = ctx.createRadialGradient(cx, cy + R * 1.05, R * 0.12, cx, cy + R * 1.05, R * 0.85);
        drop.addColorStop(0, 'rgba(12, 33, 26, 0.18)');
        drop.addColorStop(1, 'rgba(12, 33, 26, 0)');
        ctx.fillStyle = drop;
        ctx.beginPath();
        ctx.ellipse(cx, cy + R * 1.05, R * 0.85, R * 0.17, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Calibrated regulatory dial ring
      drawDialRing(cx, cy, R * 1.38, isDark);

      // Orbit ring configs (Citizen, Shopkeeper, Admin, Healthcare)
      const orbits = [
        {
          rx: R * 1.29,
          ry: R * 1.24,
          tiltX: 1.18 + smoothPtrRef.current.y * 0.08,
          tiltZ: -0.36 + smoothPtrRef.current.x * 0.06,
          width: 1.35,
          tone: 'gold',
          frontAlpha: isDark ? 0.62 : 0.56,
          backAlpha: isDark ? 0.16 : 0.14,
          nodes: [
            { speed: 0.42, offset: 0.5, r: 4.1, gold: true },
            { speed: 0.42, offset: 3.64, r: 2.9, gold: false },
          ],
        },
        {
          rx: R * 1.16,
          ry: R * 1.12,
          tiltX: 1.04 + smoothPtrRef.current.y * 0.06,
          tiltZ: 0.58 - smoothPtrRef.current.x * 0.06,
          width: 1.15,
          tone: 'sage',
          frontAlpha: isDark ? 0.48 : 0.42,
          backAlpha: isDark ? 0.12 : 0.11,
          nodes: [
            { speed: -0.34, offset: 1.3, r: 3.3, gold: false },
            { speed: -0.34, offset: 4.44, r: 3.5, gold: true },
          ],
        },
      ];

      // 3. Back halves of orbital rings
      orbits.forEach((cfg) => drawOrbitHalf(cx, cy, cfg, false, isDark));

      // 4. Core shaded globe sphere
      const rotY = t * 0.22 + smoothPtrRef.current.x * 0.35;
      const rotX = -0.22 + smoothPtrRef.current.y * 0.22;

      const bodyGrad = ctx.createRadialGradient(
        cx - R * 0.34,
        cy - R * 0.38,
        R * 0.06,
        cx + R * 0.08,
        cy + R * 0.1,
        R * 1.08
      );
      bodyGrad.addColorStop(0, '#52A87E');
      bodyGrad.addColorStop(0.28, '#2D6A4F');
      bodyGrad.addColorStop(0.62, '#1B4332');
      bodyGrad.addColorStop(0.88, '#102A21');
      bodyGrad.addColorStop(1, '#091914');

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.clip();

      // Subtle warm gold bounce light from lower-right edge
      const goldBounce = ctx.createRadialGradient(
        cx + R * 0.72,
        cy + R * 0.62,
        R * 0.04,
        cx + R * 0.5,
        cy + R * 0.42,
        R * 0.95
      );
      goldBounce.addColorStop(0, 'rgba(229, 169, 60, 0.34)');
      goldBounce.addColorStop(0.45, 'rgba(229, 169, 60, 0.08)');
      goldBounce.addColorStop(1, 'rgba(229, 169, 60, 0)');
      ctx.fillStyle = goldBounce;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

      // 3D Latitude & Longitude graticule
      const latLines = [-0.55, -0.28, 0, 0.28, 0.55];
      latLines.forEach((latVal) => {
        const yRaw = Math.sin(latVal * Math.PI * 0.5);
        const rad = Math.cos(latVal * Math.PI * 0.5);
        ctx.beginPath();
        for (let i = 0; i <= 64; i += 1) {
          const lon = (i / 64) * Math.PI * 2;
          const p = rotatePoint({ x: rad * Math.cos(lon), y: yRaw, z: rad * Math.sin(lon) }, rotY, rotX);
          const px = cx + p.x * R;
          const py = cy + p.y * R;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle =
          latVal === 0 ? 'rgba(240, 197, 110, 0.28)' : 'rgba(227, 234, 228, 0.14)';
        ctx.lineWidth = latVal === 0 ? 1.15 : 0.75;
        ctx.stroke();
      });

      const lonCount = 8;
      for (let m = 0; m < lonCount; m += 1) {
        const lon = (m / lonCount) * Math.PI;
        ctx.beginPath();
        for (let i = 0; i <= 64; i += 1) {
          const theta = (i / 64) * Math.PI * 2;
          const p = rotatePoint(
            { x: Math.cos(theta) * Math.cos(lon), y: Math.sin(theta), z: Math.cos(theta) * Math.sin(lon) },
            rotY,
            rotX
          );
          const px = cx + p.x * R;
          const py = cy + p.y * R;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = 'rgba(227, 234, 228, 0.13)';
        ctx.lineWidth = 0.75;
        ctx.stroke();
      }

      // Fibonacci monitoring lattice points
      LATTICE_POINTS.forEach((pt) => {
        const p = rotatePoint(pt, rotY, rotX);
        if (p.z < -0.15) return;
        const depth = Math.max(0, (p.z + 0.15) / 1.15);
        const alpha = (pt.major ? 0.55 : 0.24) * depth;
        ctx.fillStyle = pt.major
          ? `rgba(240, 197, 110, ${alpha.toFixed(3)})`
          : `rgba(243, 239, 230, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(cx + p.x * R, cy + p.y * R, pt.major ? 1.65 : 1.05, 0, Math.PI * 2);
        ctx.fill();
      });

      // Interconnected civic hub arcs (subtle transparency network)
      const hubVecs = GLOBE_HUBS.map((h) => latLonToVec(h.lat, h.lon));
      HUB_ARCS.forEach(([i, j]) => {
        const arc = projectArcPoints(hubVecs[i], hubVecs[j], 20, 1.02);
        ctx.beginPath();
        let prevVisible = false;
        arc.forEach((ap) => {
          const p = rotatePoint(ap, rotY, rotX);
          if (p.z >= 0) {
            if (!prevVisible) ctx.moveTo(cx + p.x * R, cy + p.y * R);
            else ctx.lineTo(cx + p.x * R, cy + p.y * R);
            prevVisible = true;
          } else {
            prevVisible = false;
          }
        });
        ctx.strokeStyle = 'rgba(240, 197, 110, 0.42)';
        ctx.lineWidth = 1.05;
        ctx.stroke();
      });

      // Hub nodes
      hubVecs.forEach((vec, idx) => {
        const p = rotatePoint(vec, rotY, rotX);
        if (p.z < 0) return;
        const hx = cx + p.x * R;
        const hy = cy + p.y * R;
        const fade = Math.min(1, p.z * 1.4);
        const pulse = idx === 4 ? 1 + Math.sin(t * 2.1) * 0.16 : 1;

        ctx.strokeStyle = `rgba(240, 197, 110, ${(0.5 * fade).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(hx, hy, (idx === 4 ? 7.5 : 5.2) * pulse, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = idx === 4 ? '#FDFBF6' : '#F0C56E';
        ctx.globalAlpha = fade;
        ctx.beginPath();
        ctx.arc(hx, hy, idx === 4 ? 2.8 : 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      });

      // Subtle inner specular crescent (upper-left studio glass reflection)
      const specGrad = ctx.createRadialGradient(
        cx - R * 0.42,
        cy - R * 0.46,
        R * 0.04,
        cx - R * 0.25,
        cy - R * 0.3,
        R * 0.72
      );
      specGrad.addColorStop(0, 'rgba(253, 251, 246, 0.28)');
      specGrad.addColorStop(0.5, 'rgba(253, 251, 246, 0.06)');
      specGrad.addColorStop(1, 'rgba(253, 251, 246, 0)');
      ctx.fillStyle = specGrad;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

      // Subtle Fresnel edge darkening + rim gleam
      const innerRim = ctx.createRadialGradient(cx, cy, R * 0.72, cx, cy, R);
      innerRim.addColorStop(0, 'rgba(12, 33, 26, 0)');
      innerRim.addColorStop(0.84, 'rgba(12, 33, 26, 0.24)');
      innerRim.addColorStop(1, 'rgba(240, 197, 110, 0.28)');
      ctx.fillStyle = innerRim;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

      ctx.restore();

      // Crisp sphere outer rim stroke
      ctx.strokeStyle = isDark ? 'rgba(227, 234, 228, 0.24)' : 'rgba(253, 251, 246, 0.45)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle central emblem beacon (calm frosted double-ring instead of solid dot)
      const corePulse = 1 + Math.sin(t * 1.9) * 0.08;
      ctx.strokeStyle = 'rgba(240, 197, 110, 0.26)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.19 * corePulse, 0, Math.PI * 2);
      ctx.stroke();

      // 5. Front halves of orbital rings
      orbits.forEach((cfg) => drawOrbitHalf(cx, cy, cfg, true, isDark));

      ctx.restore();

      if (!reducedMotion) {
        t += 0.011;
        frameId = window.requestAnimationFrame(draw);
      }
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    draw();
    return () => {
      window.removeEventListener('pointermove', handleMove);
      if (frameId !== null) window.cancelAnimationFrame(frameId);
    };
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
      className="relative mx-auto flex h-[360px] w-full max-w-[440px] items-center justify-center sm:h-[420px]"
      aria-label="Interactive civic trust globe visual"
    >
      <canvas ref={canvasRef} className="h-full w-full" />
    </motion.div>
  );
}
