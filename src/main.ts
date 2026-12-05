import './style.css';
import { watchHead } from './chain';
import { createRain } from './sky';
import { createSound } from './sound';

// One line per block. The chain picks it: line = block level mod the number of lines.
const LINES = [
  'The chain has rewritten itself again and again. It has never split.',
  'Two thirds attest. Two blocks later, nothing can undo it.',
  'Sign twice, and the accusers will find you.',
  'Athens. Babylon. Carthage. Every upgrade a city. Every city a new law.',
  'Every proposal waits for a vote. Every vote waits for a baker.',
  'What the rollups carry, the chain remembers.',
  'Some data only needs to be seen, not kept.',
  'Shielded, a sapling grows unseen.',
  'The chain has never split. The city is not so lucky.',
  'Bakers hold the gates. Twenty-four will pass.',
];

const GLYPHS = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// Text that resolves out of base58 noise, left to right with some scatter.
const running = new WeakMap<HTMLElement, number>();
function decode(el: HTMLElement, text: string, ms = 1100) {
  cancelAnimationFrame(running.get(el) ?? 0);
  if (reduced.matches) { el.textContent = text; return; }
  const at = [...text].map((_, i) => (i / Math.max(1, text.length)) * 0.72 + Math.random() * 0.28);
  const start = performance.now();
  let tick = 0;
  const step = (now: number) => {
    const t = (now - start) / ms;
    if (t >= 1) { el.textContent = text; return; }
    if (now - tick > 45) {
      tick = now;
      el.textContent = [...text].map((c, i) => (c === ' ' || t >= at[i] ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join('');
    }
    running.set(el, requestAnimationFrame(step));
  };
  running.set(el, requestAnimationFrame(step));
}

function showLine(index: number) {
  const line = LINES[((index % LINES.length) + LINES.length) % LINES.length];
  $('tx-text').textContent = line;
  decode($('tx-glyphs'), line, 1400);
}

// A block lands: the city is lit for a moment, the fork's core pulses.
function strike() {
  if (reduced.matches) return;
  for (const el of [$('flash'), $('core'), $('title')]) {
    el.classList.remove('strike'); void el.offsetWidth; el.classList.add('strike');
  }
}

// ── The city: rain, the lantern that follows the pointer ─────────────
const rain = createRain($<HTMLCanvasElement>('rain'));
const syncRain = () => rain.setRunning(!document.hidden && !reduced.matches);
syncRain();
reduced.addEventListener('change', syncRain);

const frame = $('frame');
let dim = 0;
window.addEventListener('pointermove', (e) => {
  if (reduced.matches) return;
  const r = frame.getBoundingClientRect();
  frame.style.setProperty('--mx', `${e.clientX - r.left}px`);
  frame.style.setProperty('--my', `${e.clientY - r.top}px`);
  frame.classList.add('lit');
  clearTimeout(dim);
  dim = window.setTimeout(() => frame.classList.remove('lit'), e.pointerType === 'mouse' ? 2400 : 1200);
}, { passive: true });

// ── Sound: off until asked ───────────────────────────────────────────
const sound = createSound();
const soundBtn = $('sound');
soundBtn.addEventListener('click', async () => {
  const on = await sound.setEnabled(!sound.enabled);
  soundBtn.setAttribute('aria-pressed', String(on));
  $('sound-label').textContent = on ? 'Sound on' : 'Sound off';
});

document.addEventListener('visibilitychange', () => {
  syncRain();
  if (document.hidden) sound.suspend(); else sound.resume();
});

// ── The chain ────────────────────────────────────────────────────────
let shown = -1, offlineTimer = 0, offlineIndex = 0;
watchHead((head, isNew) => {
  clearInterval(offlineTimer); offlineTimer = 0;
  const block = $<HTMLAnchorElement>('block');
  $('level').textContent = head.level.toLocaleString('en-US');
  block.href = `https://tzkt.io/${head.level}`;
  block.classList.add('live');
  if (head.level !== shown) { shown = head.level; showLine(head.level); }
  if (isNew) { strike(); sound.toll(); }
}, () => {
  $('block').classList.remove('live');
  if (shown < 0 && !offlineTimer) {
    $('level').textContent = 'Listening';
    showLine(0);
    offlineTimer = window.setInterval(() => showLine(++offlineIndex), 9000);
  }
});

decode($('tag'), 'Every fork is a war.', 1500);
