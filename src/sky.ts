// Angled night rain over the title, drawn on one canvas. Stops when off screen, hidden or reduced.
export function createRain(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, dpr = 1, raf = 0, last = 0, running = false;
  type Drop = { x: number; y: number; len: number; speed: number; alpha: number; width: number };
  let drops: Drop[] = [];
  const slant = 0.2;

  function seed(d: Partial<Drop> = {}): Drop {
    const near = Math.random();
    return {
      x: Math.random() * (w + h * slant), y: d.y ?? Math.random() * h,
      len: 14 + near * 34, speed: 700 + near * 900, alpha: 0.05 + near * 0.16, width: near > 0.85 ? 1.4 : 1,
    };
  }
  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    w = Math.max(1, r.width); h = Math.max(1, r.height);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    const count = Math.min(170, Math.round((w * h) / 8500));
    drops = Array.from({ length: count }, () => seed());
  }
  function frame(t: number) {
    if (!running || !ctx) return;
    const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round';
    for (const d of drops) {
      d.y += d.speed * dt; d.x -= d.speed * slant * dt;
      if (d.y - d.len > h || d.x < -40) Object.assign(d, seed({ y: -Math.random() * 60 }));
      ctx.strokeStyle = `rgba(170,215,255,${d.alpha})`; ctx.lineWidth = d.width;
      ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.len * slant, d.y - d.len); ctx.stroke();
    }
    raf = requestAnimationFrame(frame);
  }
  function setRunning(value: boolean) {
    if (value === running) return;
    running = value;
    if (value) { last = 0; raf = requestAnimationFrame(frame); }
    else { cancelAnimationFrame(raf); ctx?.clearRect(0, 0, canvas.width, canvas.height); }
  }
  resize();
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  return { setRunning };
}
