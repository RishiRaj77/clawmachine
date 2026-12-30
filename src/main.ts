import QRCode from 'qrcode';
import { ClawMachineApp } from './game/clawMachine';
import type { DisplayMode } from './game/types';
import { PrizeRevealOverlay } from './game/reveal';
import { loadConfig, saveConfig, type MachineConfig } from './shared/config';
import { createHostTransport, isLocalNetworkHost, type HostTransport } from './shared/transport';

const stage = document.getElementById('stage') as HTMLElement;
const toastEl = document.getElementById('toast') as HTMLElement;
const btnFullscreen = document.getElementById('btn-fullscreen') as HTMLButtonElement;
const fsIconEnter = document.getElementById('fs-icon-enter') as HTMLElement;
const fsIconExit = document.getElementById('fs-icon-exit') as HTMLElement;

const qrModal = document.getElementById('qr-modal') as HTMLElement;
const qrClose = document.getElementById('qr-close') as HTMLButtonElement;
const qrImg = document.getElementById('qr-img') as HTMLImageElement;
const qrRoomEl = document.getElementById('qr-room') as HTMLElement;
const qrStatusEl = document.getElementById('qr-status') as HTMLElement;
const qrDirectLink = document.getElementById('qr-direct-link') as HTMLAnchorElement;
const revealRoot = document.getElementById('reveal-overlay') as HTMLElement;

let config = loadConfig();

let toastTimer: number | null = null;
function showToast(msg: string, duration = 2400): void {
  toastEl.textContent = msg;
  toastEl.classList.add('visible');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.remove('visible');
  }, duration);
}

const urlParams = new URLSearchParams(window.location.search);
const displayMode: DisplayMode =
  document.body.dataset.display === 'holotube' || urlParams.get('mode') === 'holotube'
    ? 'holotube'
    : 'holobox';
document.body.classList.toggle('display-holotube', displayMode === 'holotube');
document.body.classList.toggle('display-holobox', displayMode === 'holobox');

const roomId = (urlParams.get('room') || randomRoomCode()).toUpperCase();
let connectedPhones = 0;
let transport: HostTransport | null = null;

function randomRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function broadcastState(): void {
  const snap = app.getSnapshot();
  transport?.broadcast({
    type: 'state',
    phase: snap.phase,
    credits: snap.credits,
    wins: snap.wins,
    playerName: app.getPlayerName(),
    cameraMode: snap.cameraMode,
    muted: app.audio.isMuted(),
  });
}

const reveal = new PrizeRevealOverlay(
  revealRoot,
  () => app.dismissReveal(),
  () => app.audio.playCapsuleCrack(),
);

const app = new ClawMachineApp(
  stage,
  {
    onPhaseChange() {
      broadcastState();
    },
    onStatsChange() {
      broadcastState();
    },
    onWin(record) {
      reveal.show(record, connectedPhones > 0);
      transport?.broadcast({ type: 'win', record });
    },
    onMiss(reason) {
      transport?.broadcast({ type: 'miss', reason });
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
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch {
    showToast('Fullscreen unavailable in this browser');
  }
}

btnFullscreen.addEventListener('click', () => void toggleFullscreen());
document.addEventListener('fullscreenchange', syncFullscreenIcon);

// Unlock cabinet audio on first interaction
window.addEventListener('pointerdown', () => app.audio.unlock(), { once: true });

// --- Live Sync from /admin route (same-browser BroadcastChannel + localStorage) ---
function applyExternalConfig(next: MachineConfig, respawnPit: boolean): void {
  config = next;
  app.applyConfig(next, respawnPit);
  showToast(`Admin updated: ${next.ballCount} balls · ${next.gripStrength}% grip`);
}

if (typeof BroadcastChannel !== 'undefined') {
  const bc = new BroadcastChannel('cyber-claw-config');
  bc.addEventListener('message', (ev) => {
    const data = ev.data as { type?: string; config?: MachineConfig; respawnPit?: boolean };
    if (data?.type === 'config_update' && data.config) {
      applyExternalConfig(data.config, Boolean(data.respawnPit));
    }
  });
}

window.addEventListener('storage', (e) => {
  if (e.key === 'cyber_claw_admin_config_v1') {
    applyExternalConfig(loadConfig(), true);
  }
});

// --- Silent Keyboard Backup Shortcuts ---
const keysDown = new Set<string>();

function syncKeyboardInput(): void {
  let kx = 0;
  let kz = 0;
  if (keysDown.has('ArrowLeft') || keysDown.has('KeyA')) kx -= 1;
  if (keysDown.has('ArrowRight') || keysDown.has('KeyD')) kx += 1;
  if (keysDown.has('ArrowUp') || keysDown.has('KeyW')) kz -= 1;
  if (keysDown.has('ArrowDown') || keysDown.has('KeyS')) kz += 1;

  let kw = 0;
  if (keysDown.has('KeyQ') || keysDown.has('PageUp')) kw -= 1;
  if (keysDown.has('KeyE') || keysDown.has('PageDown')) kw += 1;

  app.setLocalInput(kx, kz);
  app.setLocalWinch(kw);
}

function toggleMute(): void {
  app.audio.unlock();
  app.audio.setMuted(!app.audio.isMuted());
  broadcastState();
}

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  app.audio.unlock();
  if (e.repeat) return;

  if (e.code === 'Space' || e.code === 'Enter') {
    if (reveal.isVisible()) reveal.hide();
    else if (!qrModal.classList.contains('visible')) app.triggerGrab();
    return;
  }
  if (e.code === 'KeyC') {
    app.toggleCameraMode();
    broadcastState();
    return;
  }
  if (e.code === 'KeyM') {
    toggleMute();
    return;
  }
  if (e.code === 'KeyF') {
    void toggleFullscreen();
    return;
  }
  if (e.code === 'KeyR') {
    if (qrModal.classList.contains('visible')) closeQrModal();
    else void openQrModal();
    return;
  }
  if (e.code === 'Escape' && qrModal.classList.contains('visible')) {
    closeQrModal();
    return;
  }

  keysDown.add(e.code);
  syncKeyboardInput();
});

window.addEventListener('keyup', (e) => {
  keysDown.delete(e.code);
  syncKeyboardInput();
});

window.addEventListener('blur', () => {
  keysDown.clear();
  syncKeyboardInput();
});

// --- QR Modal ---
async function openQrModal(): Promise<void> {
  qrRoomEl.textContent = roomId;
  qrModal.classList.add('visible');
  qrModal.setAttribute('aria-hidden', 'false');

  let controllerUrl = `${window.location.origin}/controller?room=${encodeURIComponent(roomId)}`;
  if (isLocalNetworkHost()) {
    try {
      const res = await fetch('/api/net-info');
      if (res.ok) {
        const info = (await res.json()) as { ip: string; port: number };
        if (info.ip && info.ip !== '127.0.0.1') {
          controllerUrl = `${window.location.protocol}//${info.ip}:${info.port}/controller?room=${encodeURIComponent(roomId)}`;
        }
      }
    } catch {
      // Fallback to current origin
    }
  }

  qrDirectLink.href = `/controller?room=${encodeURIComponent(roomId)}`;
  qrImg.src = await QRCode.toDataURL(controllerUrl, {
    width: 240,
    margin: 1,
    color: { dark: '#09090b', light: '#ffffff' },
  });
}

function closeQrModal(): void {
  qrModal.classList.remove('visible');
  qrModal.setAttribute('aria-hidden', 'true');
}

qrClose.addEventListener('click', closeQrModal);
qrModal.addEventListener('click', (e) => {
  if (e.target === qrModal) closeQrModal();
});

function updatePhoneCount(count: number): void {
  connectedPhones = count;
  qrStatusEl.textContent = count > 0 ? 'Connected' : 'Waiting…';
  if (count > 0 && qrModal.classList.contains('visible')) {
    closeQrModal();
  }
}

// --- Dual-Mode Realtime Host Link (Local WS / Netlify WebRTC PeerJS) ---
function startTransport(): void {
  transport = createHostTransport(roomId, (msg) => {
    if (msg.type === 'room_ready' || msg.type === 'controller_count') {
      updatePhoneCount(Number(msg.count ?? 0));
      if (Number(msg.count ?? 0) === 0) {
        app.setRemoteInput(0, 0);
        app.setRemoteWinch(0);
      }
      return;
    }

    if (msg.type === 'player_joined') {
      updatePhoneCount(Number(msg.count ?? 1));
      if (typeof msg.playerName === 'string') {
        app.setPlayerName(msg.playerName);
        showToast(`Connected: ${msg.playerName}`);
      }
      closeQrModal();
      broadcastState();
      return;
    }

    switch (msg.type) {
      case 'move':
        app.setRemoteInput(Number(msg.x) || 0, Number(msg.z) || 0);
        break;
      case 'winch':
        app.setRemoteWinch(Number(msg.dir) || 0);
        break;
      case 'grab':
        if (reveal.isVisible()) reveal.hide();
        else app.triggerGrab();
        break;
      case 'dismiss_reveal':
        reveal.hide();
        break;
      case 'camera_toggle':
        app.toggleCameraMode();
        broadcastState();
        break;
      case 'audio_toggle':
        toggleMute();
        break;
      case 'add_credits':
        app.addCredits(5);
        break;
      case 'qr_toggle':
        if (qrModal.classList.contains('visible')) closeQrModal();
        else void openQrModal();
        break;
      case 'apply_config':
        if (msg.config) {
          saveConfig(msg.config);
          applyExternalConfig(msg.config, Boolean(msg.respawnPit));
        }
        break;
    }
  });
}

app
  .init(config)
  .then(() => {
    startTransport();
    if (!urlParams.has('noqr') && !urlParams.has('test')) {
      void openQrModal();
    }
    if (import.meta.env.DEV || urlParams.has('test')) {
      Object.assign(window, {
        renderer: app.renderer,
        scene: app.scene,
        __clawApp: app,
      });
    }
  })
  .catch((err) => {
    console.error('Failed to initialize Cyber Claw 3D:', err);
    showToast('WebGL / Physics failed to start — check console', 6000);
  });
