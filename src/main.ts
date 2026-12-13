import './style.css';
import { watchHead, type Head } from './chain';
import { createRain } from './sky';
import { createSound } from './sound';
import type { City } from './city';

// One line per block. The chain picks it: line = block level mod the number of lines.
const LINES = [
  'The chain has rewritten itself again and again. It has never split.',
  'Two thirds attest. Two blocks later, nothing can undo it.',
  'Sign twice, and the accusers will find you.',
  'Athens. Babylon. Carthage. Every upgrade a city. Every city a new law.',
  'The vote passed. You stayed up for the upgrade.',
  'What the rollups carry, the chain remembers.',
  'Some data only needs to be seen, not kept.',
  'Shielded, a sapling grows unseen.',
  'The chain has never split. The city is not so lucky.',
  'No one saw you bring the baker back online. The city did.',
  'For every block you baked in the dark, a window lights up.',
  'Every fork is a war.',
];

const GLYPHS = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const body = document.body;

// Text that resolves out of base58 noise.
const running = new WeakMap<HTMLElement, number>();
function decode(el: HTMLElement, text: string, ms = 1100) {
  cancelAnimationFrame(running.get(el) ?? 0);
  if (reduced.matches) { el.textContent = text; return; }
  const at = [...text].map((_, i) => (i / Math.max(1, text.length)) * 0.72 + Math.random() * 0.28);
  const start = performance.now(); let tick = 0;
  const step = (now: number) => {
    const t = (now - start) / ms;
    if (t >= 1) { el.textContent = text; return; }
    if (now - tick > 45) { tick = now; el.textContent = [...text].map((c, i) => (c === ' ' || t >= at[i] ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join(''); }
    running.set(el, requestAnimationFrame(step));
  };
  running.set(el, requestAnimationFrame(step));
}
const later = (ms: number, fn: () => void) => window.setTimeout(fn, reduced.matches ? 0 : ms);

function showLine(index: number) {
  const line = LINES[((index % LINES.length) + LINES.length) % LINES.length];
  $('tx-text').textContent = line; decode($('tx-glyphs'), line, 1400);
}

// ── Sound: off until asked ───────────────────────────────────────────
const sound = createSound();
$('sound').addEventListener('click', async () => {
  const on = await sound.setEnabled(!sound.enabled);
  $('sound').setAttribute('aria-pressed', String(on)); $('sound-label').textContent = on ? 'Sound on' : 'Sound off';
});

// ── The scene, or the still city when WebGL isn't there ──────────────
let city: City | null = null;
let fbFlash: () => void = () => {};
function webgl2() { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } }
function fallback() {
  body.classList.add('still'); $('fallback').hidden = false;
  const rain = createRain($<HTMLCanvasElement>('rain')); const sync = () => rain.setRunning(!document.hidden && !reduced.matches); sync(); document.addEventListener('visibilitychange', sync);
  fbFlash = () => { if (reduced.matches) return; const f = $('fb-flash'); f.classList.remove('strike'); void f.offsetWidth; f.classList.add('strike'); };
}
async function start() {
  if (!webgl2()) { fallback(); return; }
  try {
    await Promise.race([document.fonts.load('700 44px Display'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
    const { createCity } = await import('./city');
    city = createCity($<HTMLCanvasElement>('scene'), { calm: reduced.matches });
    body.classList.add('live');
  } catch (e) { console.warn('3D city unavailable', e); fallback(); }
}

// ── Opening transmission: the night shift, the signal, the city ──
const prologue = $('prologue'), skip = $<HTMLButtonElement>('skip');
const beats = [
  ['01 / NIGHT SHIFT', 'Everyone else went to sleep.'],
  ['02 / TEZOS', 'You stayed for the next block.'],
  ['03 / SIGNAL RESTORED', 'You kept the chain alive.'],
] as const;
const introTimers: number[] = [];
let revealed = false;
function reveal(skipMotion: boolean, moveFocus = false) {
  if (revealed) return;
  revealed = true;
  introTimers.forEach(window.clearTimeout);
  if (skipMotion) city?.skipIntro();
  body.classList.remove('opening', 'booting');
  body.classList.add('shown');
  prologue.hidden = true;
  showLine(shown >= 0 ? shown : 0);
  if (!skipMotion && !reduced.matches) {
    for (const el of document.querySelectorAll<HTMLElement>('.title [data-text]')) decode(el, el.dataset.text!, 770);
    decode($('tag'), 'It never forgot you.', 760);
    fbFlash();
    sound.toll();
  }
  if (moveFocus) $('fork').focus({preventScroll:true});
}
function opening() {
  if (revealed || reduced.matches) { reveal(true); return; }
  prologue.hidden = false;
  body.classList.add('opening');
  city?.intro();
  const play = (n: number) => {
    prologue.dataset.beat = String(n + 1);
    $('prologue-mark').textContent = beats[n][0];
    const line = $('prologue-line'); line.textContent = beats[n][1];
    line.classList.remove('in'); void line.offsetWidth; line.classList.add('in');
  };
  play(0);
  introTimers.push(window.setTimeout(() => play(1), 1700), window.setTimeout(() => play(2), 3400),
    window.setTimeout(() => reveal(false), 5300));
}
skip.addEventListener('click', () => reveal(true, true));
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !prologue.hidden) reveal(true, true);
});
reduced.addEventListener('change', () => { if (reduced.matches && !revealed) reveal(true); });

// ── The chain ────────────────────────────────────────────────────────
let shown = -1, offlineTimer = 0, offlineIndex = 0, proto = '';
const head: Head = { level: 0, cycle: 0, hash: '', protocol: '' };
const holo = () => city?.setHolo([head.level ? `BLOCK ${head.level.toLocaleString('en-US')}` : 'TEZOS MAINNET', head.cycle ? `CYCLE ${head.cycle}` : 'FORK WAR', proto ? `PROTOCOL ${proto.slice(0, 8)}` : 'TEZOS MAINNET', 'EVERY FORK IS A WAR']);
function onHead(h: Head, isNew: boolean) {
  clearInterval(offlineTimer); offlineTimer = 0; Object.assign(head, h);
  $('hud-state').textContent = 'Live · Tezos mainnet'; body.classList.add('signal');
  const lv = $<HTMLAnchorElement>('hud-level'); lv.textContent = h.level.toLocaleString('en-US'); lv.href = `https://tzkt.io/${h.level}`;
  $('hud-cycle').textContent = String(h.cycle);
  if (h.protocol && h.protocol !== proto) { proto = h.protocol; decode($('hud-proto'), `${h.protocol.slice(0, 8)}…`, 800); }
  if (h.hash) decode($('hud-hash'), `${h.hash.slice(0, 8)}…${h.hash.slice(-5)}`, 700);
  if (h.level !== shown) { shown = h.level; if (body.classList.contains('shown')) showLine(h.level); holo(); }
  if (isNew) {
    const res = city?.onBlock(h) ?? { lightning: Math.random() < 0.4 };
    sound.toll(); if (res.lightning) fbFlash();
    const hud = $('hud'); hud.classList.remove('tick'); void hud.offsetWidth; hud.classList.add('tick');
  }
}
watchHead(onHead, () => {
  $('hud-state').textContent = 'Listening'; body.classList.remove('signal');
  if (shown < 0 && !offlineTimer) offlineTimer = window.setInterval(() => showLine(++offlineIndex), 9000);
});

// ── Hold to fork ─────────────────────────────────────────────────────
const ring = $('fork-ring'), forkBtn = $('fork'), alert = $('alert'), big = $('alert-big'), small = $('alert-small');
const votes = [...$('votes').querySelectorAll('i')];
const voteFill = (n: number) => votes.forEach((v, i) => v.classList.toggle('filled', i < n));
const RING = 2 * Math.PI * 44;
let holding = false, level = 0, lockUntil = 0, msgTimer = 0, lastT = performance.now();
function say(b: string, s: string, ms: number, kind: string) {
  window.clearTimeout(msgTimer);
  big.textContent = b; big.dataset.text = b; small.textContent = s;
  $('verdict-label').textContent = kind === 'is-reject' ? 'FORK REJECTED / FINALITY HOLDS' : 'SIMULATED QUORUM';
  $('alert-live').textContent = b + '. ' + s;
  alert.className = `alert on ${kind}`;
  if (ms) msgTimer = window.setTimeout(() => { alert.className = 'alert'; }, ms);
}
function begin() { if (holding || performance.now() < lockUntil || !body.classList.contains('shown')) return; holding = true; voteFill(0); body.classList.add('forking'); say('CITY DIVIDED', 'Can the bakers bring it back?', 0, 'is-fork'); }
function release() {
  if (!holding) return; holding = false; body.classList.remove('forking');
  if (level > 0.15) say('CONSENSUS HOLDS', 'The fork found no stake. It dies here.', 2200, 'is-hold'); else alert.className = 'alert';
}
function loop(now: number) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  const was = level;
  level = holding ? Math.min(1, level + dt / 1.9) : Math.max(0, level - dt * 2.6);
  if (level !== was || level > 0) {
    city?.setFork(reduced.matches ? level * 0.5 : level); sound.fork(level);
    ring.style.strokeDashoffset = String(RING * (1 - level)); body.style.setProperty('--fork', level.toFixed(3));
    if (holding) voteFill(Math.floor(level * 8));
  }
  if (holding && level >= 1) {
    holding = false; level = 0; lockUntil = now + 2200; body.classList.remove('forking'); sound.fork(0);
    city?.snap(); sound.snap(); fbFlash(); body.classList.add('snapped'); window.setTimeout(() => body.classList.remove('snapped'), 900);
    voteFill(8);
    say('THE LIGHTS STAY ON', 'Two thirds attested. You kept it alive.', 3900, 'is-reject');
  }
}
requestAnimationFrame(loop);
forkBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); forkBtn.setPointerCapture(e.pointerId); begin(); });
forkBtn.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); begin(); } });
forkBtn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') release(); });
forkBtn.addEventListener('click', (e) => e.preventDefault());
$('scene').addEventListener('pointerdown', (e) => { if (e.button === 0) begin(); });
for (const ev of ['pointerup', 'pointercancel', 'blur'] as const) window.addEventListener(ev, release);
forkBtn.addEventListener('contextmenu', (e) => e.preventDefault());

// ── Pointer, visibility, motion ──────────────────────────────────────
window.addEventListener('pointermove', (e) => city?.setPointer((e.clientX / innerWidth - 0.5) * 2, (e.clientY / innerHeight - 0.5) * 2), { passive: true });
document.addEventListener('visibilitychange', () => { city?.setPaused(document.hidden); if (document.hidden) sound.suspend(); else sound.resume(); });
reduced.addEventListener('change', () => city?.setCalm(reduced.matches));

void start().then(opening);
