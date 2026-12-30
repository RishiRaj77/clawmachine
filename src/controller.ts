import { renderPrizeVoucherDataUrl } from './shared/voucher';
import { createControllerTransport, type ControllerTransport } from './shared/transport';
import type { ControllerToHostMsg, WinRecord } from './shared/protocol';

const params = new URLSearchParams(window.location.search);
const roomId = (params.get('room') || 'MAIN').toUpperCase();

const connLed = document.getElementById('conn-led') as HTMLElement;
const connText = document.getElementById('conn-text') as HTMLElement;
const roomTag = document.getElementById('room-tag') as HTMLElement;
const nameInput = document.getElementById('player-name') as HTMLInputElement;
const btnCam = document.getElementById('btn-cam') as HTMLButtonElement;
const btnAudio = document.getElementById('btn-audio') as HTMLButtonElement;
const btnCredits = document.getElementById('btn-credits') as HTMLButtonElement;
const btnQr = document.getElementById('btn-qr') as HTMLButtonElement;
const btnWallet = document.getElementById('btn-wallet') as HTMLButtonElement;
const walletCount = document.getElementById('wallet-count') as HTMLElement;

const stickZone = document.getElementById('stick-zone') as HTMLElement;
const stickCap = document.getElementById('stick-cap') as HTMLElement;
const btnUp = document.getElementById('btn-up') as HTMLButtonElement;
const btnDown = document.getElementById('btn-down') as HTMLButtonElement;
const btnGrab = document.getElementById('btn-grab') as HTMLButtonElement;
const grabLabel = document.getElementById('grab-label') as HTMLElement;
const phaseReadout = document.getElementById('phase-readout') as HTMLElement;
const subReadout = document.getElementById('sub-readout') as HTMLElement;

const winSheet = document.getElementById('win-sheet') as HTMLElement;
const sheetClose = document.getElementById('sheet-close') as HTMLButtonElement;
const sheetVoucherWrap = document.getElementById('sheet-voucher-wrap') as HTMLElement;
const sheetVoucher = document.getElementById('sheet-voucher') as HTMLImageElement;
const sheetVoTitle = document.getElementById('sheet-vo-title') as HTMLElement;
const sheetVoSub = document.getElementById('sheet-vo-sub') as HTMLElement;
const sheetPrize = document.getElementById('sheet-prize') as HTMLElement;
const sheetCode = document.getElementById('sheet-code') as HTMLElement;
const sheetPlayAgain = document.getElementById('sheet-play-again') as HTMLButtonElement;

const walletSheet = document.getElementById('wallet-sheet') as HTMLElement;
const walletClose = document.getElementById('wallet-close') as HTMLButtonElement;
const walletList = document.getElementById('wallet-list') as HTMLElement;

roomTag.textContent = roomId;

const savedName = localStorage.getItem('claw_player_name');
if (savedName) nameInput.value = savedName;

// Block pinch-zoom across iOS Safari & Android Chrome (single-tap zoom is already disabled via CSS touch-action)
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('gesturechange', (e) => e.preventDefault());
document.addEventListener('gestureend', (e) => e.preventDefault());
document.addEventListener(
  'touchmove',
  (e) => {
    if (e.touches.length > 1) e.preventDefault();
  },
  { passive: false },
);

const wins: WinRecord[] = [];
let transport: ControllerTransport | null = null;
let currentPhase = 'IDLE';

function buzz(pattern: number | number[]): void {
  if ('vibrate' in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore if unsupported
    }
  }
}

function send(msg: ControllerToHostMsg): void {
  transport?.send(msg);
}

function renderWallet(): void {
  walletCount.textContent = String(wins.length);
  if (wins.length === 0) {
    walletList.innerHTML = '<li class="wallet-empty">Win a capsule to see your claim codes here.</li>';
    return;
  }
  walletList.innerHTML = '';
  for (const w of wins) {
    const li = document.createElement('li');
    li.className = 'wallet-item';
    const left = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = w.prize.name;
    left.appendChild(title);
    const code = document.createElement('code');
    code.textContent = w.claimCode;
    li.appendChild(left);
    li.appendChild(code);
    walletList.appendChild(li);
  }
}

function openWinSheet(record: WinRecord): void {
  wins.unshift(record);
  renderWallet();
  sheetVoucherWrap.classList.toggle('has-photo', Boolean(record.prize.photoUrl));
  sheetVoucher.src = record.prize.photoUrl ?? renderPrizeVoucherDataUrl(record.prize);
  sheetVoTitle.textContent = record.prize.name;
  sheetVoSub.textContent = record.prize.subtitle;
  sheetPrize.textContent = record.prize.name;
  sheetCode.textContent = record.claimCode;
  winSheet.classList.add('visible');
  winSheet.setAttribute('aria-hidden', 'false');
  buzz([60, 40, 120]);
}

function closeWinSheet(dismissHost: boolean): void {
  winSheet.classList.remove('visible');
  winSheet.setAttribute('aria-hidden', 'true');
  if (dismissHost) send({ type: 'dismiss_reveal' });
}

function connect(): void {
  transport = createControllerTransport(roomId, {
    onOpen() {
      connLed.classList.add('online');
      connText.textContent = 'Connected';
      send({ type: 'hello', playerName: nameInput.value.trim() || 'Player' });
    },
    onMessage(msg) {
      if (msg.type === 'connected') {
        subReadout.textContent = msg.hostOnline
          ? 'Live synced with claw cabinet!'
          : 'Waiting for cabinet screen…';
        return;
      }

      if (msg.type === 'host_offline') {
        connLed.classList.remove('online');
        connText.textContent = 'Machine Offline';
        return;
      }

      if (msg.type === 'state') {
        connLed.classList.add('online');
        connText.textContent = 'Connected';
        currentPhase = msg.phase;
        phaseReadout.textContent = msg.phase === 'IDLE' ? 'READY' : msg.phase.replace('_', ' ');
        const canGrab = msg.phase === 'IDLE' || msg.phase === 'DROPPING' || msg.phase === 'REVEAL';
        btnGrab.disabled = !canGrab;
        btnUp.disabled = msg.phase !== 'IDLE';
        btnDown.disabled = msg.phase !== 'IDLE';
        grabLabel.textContent =
          msg.phase === 'IDLE'
            ? 'GRAB'
            : msg.phase === 'DROPPING'
              ? 'CLAMP'
              : msg.phase === 'REVEAL'
                ? 'AGAIN'
                : 'BUSY';
        btnCam.textContent = msg.cameraMode === 'side' ? 'View: Side' : 'View: Front';
        btnAudio.textContent = msg.muted ? 'Sound: Off' : 'Sound: On';
        subReadout.textContent =
          msg.phase === 'IDLE'
            ? `${msg.credits} plays · ${msg.wins} won · Aim, UP/DOWN & GRAB`
            : msg.phase === 'DROPPING'
              ? 'Tap CLAMP to stop early!'
              : msg.phase === 'REVEAL'
                ? 'Prize won! Tap AGAIN for next round'
                : 'Watch the cabinet screen!';
        return;
      }

      if (msg.type === 'win') {
        openWinSheet(msg.record);
        return;
      }

      if (msg.type === 'miss') {
        buzz(45);
        subReadout.textContent =
          msg.reason === 'slipped' ? 'Slipped! Try centering over a capsule!' : 'Missed! Try again!';
      }
    },
    onClose() {
      connLed.classList.remove('online');
      connText.textContent = 'Reconnecting…';
    },
  });
}

// Smooth Analog Touch Joystick (trailing-edge 30Hz throttle so fast thumb flicks always deliver final vector)
let pointerId: number | null = null;
const MAX_R = 48;
let lastSentMs = 0;
let pendingMove: { x: number; z: number } | null = null;
let moveTimer: number | null = null;

function flushMove(nx: number, nz: number): void {
  lastSentMs = performance.now();
  pendingMove = null;
  if (moveTimer !== null) {
    window.clearTimeout(moveTimer);
    moveTimer = null;
  }
  send({ type: 'move', x: Number(nx.toFixed(3)), z: Number(nz.toFixed(3)) });
}

function emitStick(nx: number, nz: number, force = false): void {
  const now = performance.now();
  const elapsed = now - lastSentMs;
  if (force || elapsed >= 32) {
    flushMove(nx, nz);
    return;
  }
  pendingMove = { x: nx, z: nz };
  if (moveTimer === null) {
    moveTimer = window.setTimeout(() => {
      moveTimer = null;
      if (pendingMove) flushMove(pendingMove.x, pendingMove.z);
    }, 32 - elapsed);
  }
}

function handleStickMove(e: PointerEvent): void {
  const base = stickZone.querySelector('.stick-base')!.getBoundingClientRect();
  const cx = base.left + base.width / 2;
  const cy = base.top + base.height / 2;
  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const d = Math.hypot(dx, dy);
  if (d > MAX_R) {
    dx = (dx / d) * MAX_R;
    dy = (dy / d) * MAX_R;
  }
  stickCap.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px)`;
  emitStick(dx / MAX_R, dy / MAX_R);
}

stickZone.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  pointerId = e.pointerId;
  stickZone.setPointerCapture(e.pointerId);
  buzz(12);
  handleStickMove(e);
});

stickZone.addEventListener('pointermove', (e) => {
  if (e.pointerId !== pointerId) return;
  handleStickMove(e);
});

const stopStick = (e: PointerEvent) => {
  if (e.pointerId !== pointerId) return;
  pointerId = null;
  stickCap.style.transform = 'translate3d(0px, 0px, 0px)';
  emitStick(0, 0, true);
};
stickZone.addEventListener('pointerup', stopStick);
stickZone.addEventListener('pointercancel', stopStick);

// Hold-to-move UP / DOWN cable winch buttons (instant release stop)
let activeWinchDir: -1 | 0 | 1 = 0;

function bindWinchPad(btn: HTMLButtonElement, dir: -1 | 1): void {
  const start = (e: PointerEvent) => {
    if (btn.disabled) return;
    e.preventDefault();
    btn.setPointerCapture(e.pointerId);
    btn.classList.add('holding');
    activeWinchDir = dir;
    buzz(14);
    send({ type: 'winch', dir });
  };
  const stop = () => {
    btn.classList.remove('holding');
    if (activeWinchDir === dir) {
      activeWinchDir = 0;
      send({ type: 'winch', dir: 0 });
    }
  };
  btn.addEventListener('pointerdown', start);
  btn.addEventListener('pointerup', stop);
  btn.addEventListener('pointercancel', stop);
}
bindWinchPad(btnUp, -1);
bindWinchPad(btnDown, 1);

window.addEventListener('blur', () => {
  if (activeWinchDir !== 0) {
    activeWinchDir = 0;
    send({ type: 'winch', dir: 0 });
  }
});

btnGrab.addEventListener('click', () => {
  buzz(35);
  if (currentPhase === 'REVEAL') {
    closeWinSheet(true);
  } else {
    send({ type: 'grab' });
  }
});

btnCam.addEventListener('click', () => {
  buzz(15);
  send({ type: 'camera_toggle' });
});

btnAudio.addEventListener('click', () => {
  buzz(15);
  send({ type: 'audio_toggle' });
});

btnCredits.addEventListener('click', () => {
  buzz(20);
  send({ type: 'add_credits' });
});

btnQr.addEventListener('click', () => {
  buzz(15);
  send({ type: 'qr_toggle' });
});

nameInput.addEventListener('change', () => {
  const clean = nameInput.value.trim().slice(0, 20) || 'Player';
  nameInput.value = clean;
  localStorage.setItem('claw_player_name', clean);
  send({ type: 'hello', playerName: clean });
});

sheetClose.addEventListener('click', () => closeWinSheet(true));
sheetPlayAgain.addEventListener('click', () => closeWinSheet(true));

btnWallet.addEventListener('click', () => {
  walletSheet.classList.add('visible');
  walletSheet.setAttribute('aria-hidden', 'false');
});
walletClose.addEventListener('click', () => {
  walletSheet.classList.remove('visible');
  walletSheet.setAttribute('aria-hidden', 'true');
});

connect();
