import { Pet, CLOCK_HZ, bootCommands, githubLink, keyCode } from './emulator.js';
import { phosphor } from './glyphs.js';
import links from './links.js';

const canvas = document.querySelector('#screen');
const terminal = document.querySelector('#terminal');
const paint = phosphor(canvas);
const connection = document.querySelector('#connection');
const fallback = document.querySelector('#archive-fallback');
const fallbackLink = fallback.querySelector('a');
const crt = document.querySelector('#crt-toggle');
const power = document.querySelector('#power');
const bootError = document.querySelector('#boot-error');
let machine;
let frame = 0;
let lastFrame = 0;
let powerCycle;
let ready = false;

function openArchive(id) {
  const url = githubLink(links, id);
  if (!url) return;
  fallback.hidden = true;
  // Run during the original pointer/key gesture to retain popup permission.
  const popup = window.open('about:blank', '_blank');
  if (popup) {
    popup.opener = null;
    popup.location.replace(url);
  } else {
    fallbackLink.href = url;
    fallback.hidden = false;
  }
}

function draw() {
  if (!machine.dirty) return;
  paint(machine.screen, terminal.classList.contains('crt'));
  machine.dirty = false;
}

function tick(now) {
  frame = 0;
  const elapsed = lastFrame ? Math.min(now - lastFrame, 25) : 16;
  lastFrame = now;
  const idle = machine.run(Math.round(elapsed * CLOCK_HZ / 1000));
  draw();
  if (!idle) frame = requestAnimationFrame(tick);
  else lastFrame = 0;
}

function press(code, repaint = true) {
  if (!machine || !code) return;
  machine.press(code);
  // A normal PET input uses only a small fraction of this budget. Keeping the
  // first slice synchronous also keeps archive requests in the user gesture.
  const idle = machine.run(CLOCK_HZ / 60 | 0);
  if (repaint) draw();
  if (!idle && !frame) frame = requestAnimationFrame(tick);
}

function operatorKey(code) {
  if (ready) press(code);
}

document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
      (event.repeat && !event.key.startsWith('Arrow')) ||
      event.target.closest('a, input, textarea, select, [contenteditable]')) return;
  if (event.target.closest('button, summary') &&
      (!terminal.contains(event.target) || event.key === 'Enter' || event.key === ' ')) return;
  const code = keyCode(event.key);
  if (!code || !ready) return;
  event.preventDefault();
  operatorKey(code);
});

document.querySelectorAll('[data-key]').forEach(button => {
  button.addEventListener('click', () => operatorKey(keyCode(button.dataset.key)));
});

function screenPosition(event) {
  const box = canvas.getBoundingClientRect();
  return {
    row: (event.clientY - box.top) * 25 / box.height,
    column: Math.floor((event.clientX - box.left) * 40 / box.width)
  };
}

function pointerKey(event) {
  if (!ready) return 0;
  const { row, column } = screenPosition(event);
  if (column < 1 || column > 38) return 0;
  const line = Math.floor(row);
  const nearest = row - line < .5 ? line - 1 : line + 1;
  return machine.hitKeys[line] || machine.hitKeys[nearest] || 0;
}

canvas.addEventListener('pointermove', event => {
  canvas.classList.toggle('selectable', Boolean(pointerKey(event)));
});
canvas.addEventListener('click', event => {
  canvas.focus({ preventScroll: true });
  operatorKey(pointerKey(event));
});

function setCrt(enabled) {
  terminal.classList.toggle('crt', enabled);
  crt.setAttribute('aria-pressed', String(enabled));
  if (machine) paint(machine.screen, enabled);
}
try { setCrt(localStorage.getItem('syndicate-crt') !== 'off'); } catch { setCrt(true); }
crt.addEventListener('click', () => {
  const enabled = crt.getAttribute('aria-pressed') !== 'true';
  setCrt(enabled);
  try { localStorage.setItem('syndicate-crt', enabled ? 'on' : 'off'); } catch { /* Optional preference. */ }
});

const keyboard = document.querySelector('#letters');
for (const row of ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']) {
  const group = document.createElement('div');
  for (const letter of row) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'key';
    button.textContent = letter;
    button.addEventListener('click', () => operatorKey(keyCode(letter)));
    group.append(button);
  }
  keyboard.append(group);
}
const space = document.createElement('button');
space.className = 'key space-key';
space.type = 'button';
space.textContent = 'Space';
space.addEventListener('click', () => operatorKey(keyCode(' ')));
keyboard.append(space);

const guestButtons = terminal.querySelectorAll('[data-key], #letters button');
function setStatus(status, enabled = false) {
  ready = enabled;
  connection.textContent = status;
  connection.classList.toggle('online', enabled);
  guestButtons.forEach(button => { button.disabled = !enabled; });
}
function powerOff() {
  powerCycle?.abort();
  powerCycle = undefined;
  cancelAnimationFrame(frame);
  frame = 0;
  lastFrame = 0;
  machine = undefined;
  canvas.classList.remove('selectable');
  terminal.classList.remove('powered');
  power.setAttribute('aria-pressed', 'false');
  fallback.hidden = true;
  bootError.hidden = true;
  setStatus('Powered off');
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function readBinary(name, signal) {
  const response = await fetch(new URL(name, import.meta.url), { signal });
  if (!response.ok) throw new Error(`${name} returned HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

async function powerOn(initial = false) {
  powerCycle = new AbortController();
  const { signal } = powerCycle;
  power.setAttribute('aria-pressed', 'true');
  bootError.hidden = true;
  setStatus('Starting');
  try {
    const [prg, firmware] = await Promise.all([
      readBinary('./syndicate.prg', signal), readBinary('./firmware.bin', signal)
    ]);
    signal.throwIfAborted();
    machine = new Pet(prg, openArchive, firmware);
    terminal.classList.add('powered');
    tick(performance.now());
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const quickBoot = initial || reducedMotion;
    if (!quickBoot) await pause(340);
    for (const command of bootCommands) {
      for (const key of command + '\r') {
        signal.throwIfAborted();
        press(key.charCodeAt(0), !quickBoot);
        if (!quickBoot) await pause(55);
      }
      if (!quickBoot) await pause(280);
    }
    draw();
    if (!reducedMotion) await pause(initial ? 600 : 1450);
    signal.throwIfAborted();
    press(keyCode('Enter'));
    setStatus('Online', true);
  } catch (error) {
    if (signal.aborted) return;
    powerOff();
    setStatus('Boot error');
    bootError.hidden = false;
    console.error(error);
  }
}
power.addEventListener('click', () => {
  if (powerCycle) powerOff();
  else void powerOn();
});
void powerOn(true);
