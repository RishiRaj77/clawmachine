import { ClawMachineApp } from './game/clawMachine';
import type { DisplayMode } from './game/types';
import { PrizeRevealOverlay } from './game/reveal';
import { loadConfig, type MachineConfig } from './shared/config';
import type { MachinePhase } from './shared/protocol';

const stage = document.getElementById('stage') as HTMLElement;
const toastEl = document.getElementById('toast') as HTMLElement;
const btnFullscreen = document.getElementById('btn-fullscreen') as HTMLButtonElement;
const fsIconEnter = document.getElementById('fs-icon-enter') as HTMLElement;
const fsIconExit = document.getElementById('fs-icon-exit') as HTMLElement;

const tStickZone = document.getElementById('t-stick-zone') as HTMLElement;
const tStickKnob = document.getElementById('t-stick-knob') as HTMLElement;
const tBtnUp = document.getElementById('t-btn-up') as HTMLButtonElement;
const tBtnDown = document.getElementById('t-btn-down') as HTMLButtonElement;
const tBtnCam = document.getElementById('t-btn-cam') as HTMLButtonElement;
const tBtnGrab = document.getElementById('t-btn-grab') as HTMLButtonElement;
const tGrabText = document.getElementById('t-grab-text') as HTMLElement;
const revealRoot = document.getElementById('reveal-overlay') as HTMLElement;

const config = loadConfig();
const touchModeParam = new URLSearchParams(window.location.search).get('mode');
const displayMode: DisplayMode = touchModeParam === 'holotube' ? 'holotube' : 'holobox';
document.body.classList.toggle('display-holotube', displayMode === 'holotube');

// Block pinch-zoom on dedicated touch-screen devices
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('gesturechange', (e) => e.preventDefault());
document.addEventListener('gestureend', (e) => e.preventDefault());

let toastTimer: number | null = null;
function showToast(msg: string, duration = 2200): void {
  toastEl.textContent = msg;
  toastEl.classList.add('visible');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.remove('visible');
  }, duration);
}

function updateTouchDeckState(phase: MachinePhase): void {
  const canGrab = phase === 'IDLE' || phase === 'DROPPING' || phase === 'CARRYING';
  const canWinch = phase === 'IDLE' || phase === 'CARRYING';
  tBtnGrab.disabled = !canGrab;
  tBtnGrab.classList.toggle('is-drop', phase === 'CARRYING');
  tBtnUp.disabled = !canWinch;
  tBtnDown.disabled = !canWinch;
  tGrabText.textContent =
    phase === 'IDLE'
      ? 'GRAB'
      : phase === 'DROPPING'
        ? 'CLAMP'
        : phase === 'CARRYING'
          ? 'DROP'
          : phase === 'REVEAL'
            ? 'WON'
            : 'WAIT';
}

const reveal = new PrizeRevealOverlay(
  revealRoot,
  () => app.dismissReveal(),
  () => app.audio.playCapsuleCrack(),
);

const app = new ClawMachineApp(
  stage,
  {
    onPhaseChange(phase) {
      updateTouchDeckState(phase);
    },
    onWin(record) {
      reveal.show(record, false);
    },
    onMiss(reason) {
      showToast(reason === 'slipped' ? 'Slipped' : 'Missed');
    },
  },
  displayMode,
);

if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  app.setReduceMotion(true);
}

// --- Full Screen Button ---
function syncFullscreenIcon(): void {
  const isFs = Boolean(document.fullscreenElement);
  fsIconEnter.hidden = isFs;
  fsIconExit.hidden = !isFs;
  btnFullscreen.setAttribute('aria-pressed', String(isFs));
}

async function toggleFullscreen(): Promise<void> {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  } catch {
    showToast('Fullscreen unavailable in this browser');
  }
}
btnFullscreen.addEventListener('click', () => void toggleFullscreen());
document.addEventListener('fullscreenchange', syncFullscreenIcon);

// --- Live Admin Sync ---
if (typeof BroadcastChannel !== 'undefined') {
  const bc = new BroadcastChannel('cyber-claw-config');
  bc.addEventListener('message', (ev) => {
    const data = ev.data as { type?: string; config?: MachineConfig; respawnPit?: boolean };
    if (data?.type === 'config_update' && data.config) {
      app.applyConfig(data.config, Boolean(data.respawnPit));
      showToast(`Updated: ${data.config.ballCount} balls · ${data.config.gripStrength}% grip`);
    }
  });
}
window.addEventListener('storage', (e) => {
  if (e.key === 'cyber_claw_admin_config_v1') {
    app.applyConfig(loadConfig(), true);
  }
});

// --- Multi-Touch Joystick + UP/DOWN + GRAB + Keyboard ---
const keysDown = new Set<string>();
let stickVec = { x: 0, z: 0 };
let winchDir = 0;

function syncInputs(): void {
  let kx = 0;
  let kz = 0;
  if (keysDown.has('ArrowLeft') || keysDown.has('KeyA')) kx -= 1;
  if (keysDown.has('ArrowRight') || keysDown.has('KeyD')) kx += 1;
  if (keysDown.has('ArrowUp') || keysDown.has('KeyW')) kz -= 1;
  if (keysDown.has('ArrowDown') || keysDown.has('KeyS')) kz += 1;

  let kw = 0;
  if (keysDown.has('KeyQ') || keysDown.has('PageUp')) kw -= 1;
  if (keysDown.has('KeyE') || keysDown.has('PageDown')) kw += 1;

  const hasStick = Math.hypot(stickVec.x, stickVec.z) > 0.05;
  app.setLocalInput(hasStick ? stickVec.x : kx, hasStick ? stickVec.z : kz);
  app.setLocalWinch(winchDir !== 0 ? winchDir : kw);
}

let stickPointerId: number | null = null;
const MAX_STICK_R = 32;

function moveStick(e: PointerEvent): void {
  const rect = tStickZone.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const d = Math.hypot(dx, dy);
  if (d > MAX_STICK_R) {
    dx = (dx / d) * MAX_STICK_R;
    dy = (dy / d) * MAX_STICK_R;
  }
  tStickKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px)`;
  stickVec.x = dx / MAX_STICK_R;
  stickVec.z = dy / MAX_STICK_R;
  syncInputs();
}

tStickZone.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  app.audio.unlock();
  stickPointerId = e.pointerId;
  tStickZone.setPointerCapture(e.pointerId);
  moveStick(e);
});
tStickZone.addEventListener('pointermove', (e) => {
  if (e.pointerId !== stickPointerId) return;
  moveStick(e);
});
const stopStick = (e: PointerEvent) => {
  if (e.pointerId !== stickPointerId) return;
  stickPointerId = null;
  stickVec = { x: 0, z: 0 };
  tStickKnob.style.transform = 'translate3d(0px, 0px, 0px)';
  syncInputs();
};
tStickZone.addEventListener('pointerup', stopStick);
tStickZone.addEventListener('pointercancel', stopStick);

function bindWinch(btn: HTMLButtonElement, dir: -1 | 1): void {
  const start = (e: PointerEvent) => {
    if (btn.disabled) return;
    e.preventDefault();
    app.audio.unlock();
    btn.setPointerCapture(e.pointerId);
    btn.classList.add('holding');
    winchDir = dir;
    syncInputs();
  };
  const stop = () => {
    btn.classList.remove('holding');
    if (winchDir === dir) {
      winchDir = 0;
      syncInputs();
    }
  };
  btn.addEventListener('pointerdown', start);
  btn.addEventListener('pointerup', stop);
  btn.addEventListener('pointercancel', stop);
}
bindWinch(tBtnUp, -1);
bindWinch(tBtnDown, 1);

tBtnGrab.addEventListener('click', () => {
  app.triggerGrab();
});

tBtnCam.addEventListener('click', () => {
  const mode = app.toggleCameraMode();
  tBtnCam.textContent = mode === 'front' ? 'Side' : 'Front';
});

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  app.audio.unlock();
  if (e.repeat) return;
  if (e.code === 'Space' || e.code === 'Enter') {
    if (reveal.isVisible()) reveal.hide();
    else app.triggerGrab();
    return;
  }
  if (e.code === 'KeyC') {
    const mode = app.toggleCameraMode();
    tBtnCam.textContent = mode === 'front' ? 'Side' : 'Front';
    return;
  }
  if (e.code === 'KeyF') {
    void toggleFullscreen();
    return;
  }
  keysDown.add(e.code);
  syncInputs();
});
window.addEventListener('keyup', (e) => {
  keysDown.delete(e.code);
  syncInputs();
});

app
  .init(config)
  .then(() => {
    if (import.meta.env.DEV || new URLSearchParams(window.location.search).has('test')) {
      Object.assign(window, { renderer: app.renderer, scene: app.scene, __clawApp: app });
    }
  })
  .catch((err) => {
    console.error('Failed to initialize Touch Claw:', err);
    showToast('WebGL / Physics failed to start', 5000);
  });
