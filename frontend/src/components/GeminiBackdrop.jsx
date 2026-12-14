import { useEffect, useRef } from "react";

const MODE_PALETTES = {
  ideation: {
    primary: [132, 108, 255],   // Gemini Iris
    secondary: [66, 133, 244],  // Gemini Blue
    accent: [217, 119, 242],    // Soft Magenta
  },
  search: {
    primary: [56, 189, 248],    // Cyan
    secondary: [66, 133, 244],  // Gemini Blue
    accent: [129, 140, 248],    // Indigo
  },
  workbench: {
    primary: [168, 85, 247],    // Royal Violet
    secondary: [236, 72, 153],  // Rose
    accent: [96, 165, 250],     // Sky Blue
  },
};

function drawFourPointSparkle(ctx, x, y, size, rotation, alpha, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  const inner = size * 0.24;
  ctx.moveTo(0, -size);
  ctx.quadraticCurveTo(inner, -inner, size, 0);
  ctx.quadraticCurveTo(inner, inner, 0, size);
  ctx.quadraticCurveTo(-inner, inner, -size, 0);
  ctx.quadraticCurveTo(-inner, -inner, 0, -size);
  ctx.closePath();

  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
  grad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, alpha * 1.25)})`);
  grad.addColorStop(0.45, `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${alpha})`);
  grad.addColorStop(1, `rgba(${color[0]}, ${color[1]}, ${color[2]}, 0)`);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
}

export default function GeminiBackdrop({ mode = "ideation" }) {
  const canvasRef = useRef(null);
  const modeRef = useRef(mode);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;

    const pointer = {
      x: window.innerWidth * 0.5,
      y: window.innerHeight * 0.4,
      targetX: window.innerWidth * 0.5,
      targetY: window.innerHeight * 0.4,
      active: false,
    };

    const particles = Array.from({ length: 54 }, (_, index) => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.00018,
      vy: (Math.random() - 0.5) * 0.00016 - 0.00004,
      size: index % 6 === 0 ? 5.5 + Math.random() * 5.5 : 1.1 + Math.random() * 2.1,
      isSparkle: index % 6 === 0,
      phase: Math.random() * Math.PI * 2,
      speed: 0.008 + Math.random() * 0.015,
      rotation: Math.random() * Math.PI,
      rotSpeed: (Math.random() - 0.5) * 0.008,
      colorSlot: index % 3,
    }));

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function onPointerMove(event) {
      pointer.targetX = event.clientX;
      pointer.targetY = event.clientY;
      pointer.active = true;
    }

    function onPointerLeave() {
      pointer.active = false;
    }

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave);

    let time = 0;

    function render() {
      if (document.hidden) {
        rafId = window.requestAnimationFrame(render);
        return;
      }

      time += 0.008;
      const palette = MODE_PALETTES[modeRef.current] || MODE_PALETTES.ideation;
      const colors = [palette.primary, palette.secondary, palette.accent];

      pointer.x += (pointer.targetX - pointer.x) * 0.045;
      pointer.y += (pointer.targetY - pointer.y) * 0.045;

      ctx.clearRect(0, 0, width, height);

      // Soft interactive Gemini cursor aura
      const auraRadius = Math.min(width, height) * 0.42;
      const aura = ctx.createRadialGradient(
        pointer.x,
        pointer.y,
        0,
        pointer.x,
        pointer.y,
        auraRadius
      );
      const [pr, pg, pb] = palette.primary;
      const [sr, sg, sb] = palette.secondary;
      aura.addColorStop(0, `rgba(${pr}, ${pg}, ${pb}, ${pointer.active ? 0.14 : 0.08})`);
      aura.addColorStop(0.45, `rgba(${sr}, ${sg}, ${sb}, ${pointer.active ? 0.07 : 0.04})`);
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, width, height);

      // Flowing Gemini silk wave ribbons
      for (let w = 0; w < 3; w += 1) {
        const col = colors[w];
        ctx.beginPath();
        const baseY = height * (0.28 + w * 0.22);
        const amplitude = 36 + w * 14;
        for (let x = -20; x <= width + 20; x += 28) {
          const y =
            baseY +
            Math.sin(x * 0.0032 + time * (1.1 + w * 0.25) + w * 1.6) * amplitude +
            Math.cos(x * 0.0018 - time * 0.7 + w) * (amplitude * 0.45);
          if (x === -20) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${0.09 - w * 0.015})`;
        ctx.lineWidth = 1.6 - w * 0.25;
        ctx.stroke();
      }

      // Starlight & 4-point Gemini sparkles
      for (const p of particles) {
        if (!reducedMotion) {
          p.x += p.vx;
          p.y += p.vy;
          p.phase += p.speed;
          p.rotation += p.rotSpeed;

          if (p.x < -0.05) p.x = 1.05;
          if (p.x > 1.05) p.x = -0.05;
          if (p.y < -0.05) p.y = 1.05;
          if (p.y > 1.05) p.y = -0.05;
        }

        const px = p.x * width;
        const py = p.y * height;

        // Subtle cursor proximity boost
        const dx = pointer.x - px;
        const dy = pointer.y - py;
        const dist = Math.hypot(dx, dy);
        const proximity = Math.max(0, 1 - dist / 260);

        const twinkle = 0.32 + 0.45 * (0.5 + 0.5 * Math.sin(p.phase)) + proximity * 0.35;
        const col = colors[p.colorSlot];

        if (p.isSparkle) {
          drawFourPointSparkle(
            ctx,
            px,
            py,
            p.size * (1 + proximity * 0.35),
            p.rotation,
            Math.min(0.85, twinkle),
            col
          );
        } else {
          ctx.beginPath();
          ctx.arc(px, py, p.size * (1 + proximity * 0.45), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${Math.min(0.75, twinkle)})`;
          ctx.fill();
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    }

    render();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
    };
  }, []);

  return (
    <div className="gemini-backdrop" aria-hidden="true">
      <div className="gemini-aurora gemini-aurora-blue" />
      <div className="gemini-aurora gemini-aurora-violet" />
      <div className="gemini-aurora gemini-aurora-cyan" />
      <div className="gemini-aurora gemini-aurora-rose" />
      <div className="gemini-grid-glow" />
      <canvas ref={canvasRef} className="gemini-canvas" />
    </div>
  );
}
