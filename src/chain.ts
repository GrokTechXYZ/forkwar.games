// Reads the public Tezos head from TzKT. Read-only, no keys, no cookies. Falls back to a static label.
export interface Head { level: number; cycle: number; hash: string; protocol: string }

const HEAD_URL = 'https://api.tzkt.io/v1/head';

export function watchHead(onHead: (head: Head, isNew: boolean) => void, onOffline: () => void) {
  let last = 0, timer = 0, stopped = false, failures = 0;
  async function poll() {
    if (stopped) return;
    if (document.hidden) { schedule(4000); return; }
    try {
      const controller = new AbortController();
      const abort = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(HEAD_URL, { signal: controller.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
      clearTimeout(abort);
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json() as { level?: unknown; cycle?: unknown; hash?: unknown; protocol?: unknown };
      const level = Number(data.level), cycle = Number(data.cycle);
      if (!Number.isFinite(level) || level <= 0) throw new Error('bad head');
      failures = 0;
      const isNew = last > 0 && level > last;
      if (level >= last) { last = level; onHead({ level, cycle: Number.isFinite(cycle) ? cycle : 0, hash: typeof data.hash === 'string' && /^B[1-9A-HJ-NP-Za-km-z]{40,60}$/.test(data.hash) ? data.hash : '', protocol: typeof data.protocol === 'string' && /^P[1-9A-HJ-NP-Za-km-z]{40,60}$/.test(data.protocol) ? data.protocol : '' }, isNew); }
      schedule(6000);
    } catch {
      failures++;
      if (failures >= 2 || last === 0) onOffline();
      schedule(Math.min(60000, 8000 * failures));
    }
  }
  function schedule(ms: number) { clearTimeout(timer); timer = window.setTimeout(poll, ms); }
  void poll();
  return () => { stopped = true; clearTimeout(timer); };
}

