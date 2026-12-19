import { useRef, useEffect } from "react";
export default function NightConstellation({ dark }: { dark: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!dark || !ref.current) return;
    const canvas = ref.current,
      ctx = canvas.getContext("2d")!;
    if (!ctx) return;
    let rafId: number | null = null;
    let nodes: { x: number; y: number; vx: number; vy: number; r: number }[] =
      [];

    function initNodes() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const count = window.innerWidth < 768 ? 16 : 28;
      nodes = Array.from({ length: count }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 0.22,
        vy: (Math.random() - 0.5) * 0.22,
        r: 1.4 + Math.random() * 1.6,
      }));
    }

    let lastFrame = 0;
    function drawConstellation(ts: number) {
      if (document.hidden) {
        rafId = null;
        return;
      }
      const minDelta = window.innerWidth < 768 ? 1000 / 30 : 1000 / 60; // ~30fps mobile cap
      if (ts - lastFrame >= minDelta) {
        lastFrame = ts;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < 0 || n.x > canvas.width) n.vx *= -1;
          if (n.y < 0 || n.y > canvas.height) n.vy *= -1;

          for (let j = i + 1; j < nodes.length; j++) {
            const m = nodes[j];
            const dist = Math.hypot(n.x - m.x, n.y - m.y);
            if (dist < 170) {
              ctx.strokeStyle = `rgba(217, 154, 43, ${(1 - dist / 170) * 0.16})`;
              ctx.lineWidth = 0.8;
              ctx.beginPath();
              ctx.moveTo(n.x, n.y);
              ctx.lineTo(m.x, m.y);
              ctx.stroke();
            }
          }
          const glow = ctx.createRadialGradient(
            n.x,
            n.y,
            0,
            n.x,
            n.y,
            n.r * 4.5,
          );
          glow.addColorStop(0, "rgba(245, 178, 66, 0.55)");
          glow.addColorStop(1, "rgba(245, 178, 66, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r * 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      rafId = requestAnimationFrame(drawConstellation);
    }

    function startConstellation() {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      if (nodes.length === 0) initNodes();
      if (!rafId) rafId = requestAnimationFrame(drawConstellation);
    }
    function stopConstellation() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      if (
        document.hidden ||
        motion.matches ||
        document.documentElement.dataset.lowData === "true"
      )
        stopConstellation();
      else startConstellation();
    };
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-low-data"],
    });
    sync();
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    window.addEventListener("resize", initNodes);
    return () => {
      observer.disconnect();
      stopConstellation();
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
      window.removeEventListener("resize", initNodes);
    };
  }, [dark]);
  return <canvas ref={ref} id="night-constellation" aria-hidden />;
}
