import { PRIZES } from './shared/prizes';
import { createDefaultConfig, loadConfig, saveConfig, type MachineConfig } from './shared/config';
import { createControllerTransport, type ControllerTransport } from './shared/transport';

const giftListEl = document.getElementById('admin-gift-list') as HTMLElement;
const ballCountInput = document.getElementById('adm-ball-count') as HTMLInputElement;
const ballCountVal = document.getElementById('adm-ball-count-val') as HTMLElement;
const ballSizeInput = document.getElementById('adm-ball-size') as HTMLInputElement;
const ballSizeVal = document.getElementById('adm-ball-size-val') as HTMLElement;
const gripInput = document.getElementById('adm-grip') as HTMLInputElement;
const gripVal = document.getElementById('adm-grip-val') as HTMLElement;
const freePlayCheck = document.getElementById('adm-freeplay') as HTMLInputElement;
const saveStatusEl = document.getElementById('save-status') as HTMLElement;

const roomInput = document.getElementById('room-input') as HTMLInputElement;
const btnConnectRoom = document.getElementById('btn-connect-room') as HTMLButtonElement;
const syncDot = document.getElementById('sync-dot') as HTMLElement;
const syncDesc = document.getElementById('sync-desc') as HTMLElement;

let draft: MachineConfig = loadConfig();
let remoteTransport: ControllerTransport | null = null;
const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('cyber-claw-config') : null;

const rowEls = new Map<
  string,
  {
    row: HTMLElement;
    thumb: HTMLImageElement;
    nameInput: HTMLInputElement;
    weightInput: HTMLInputElement;
    uploadLabel: HTMLLabelElement;
    uploadText: HTMLSpanElement;
    pctBadge: HTMLElement;
  }
>();

function formatSizeLabel(r: number): string {
  if (r <= 0.205) return `Small (${r.toFixed(2)})`;
  if (r >= 0.255) return `Large (${r.toFixed(2)})`;
  return `Normal (${r.toFixed(2)})`;
}

function setStatus(text: string, ok = false): void {
  saveStatusEl.textContent = text;
  saveStatusEl.classList.toggle('ok', ok);
}

function updatePercentages(): void {
  let total = 0;
  for (const p of PRIZES) total += Math.max(0, draft.prizeWeights[p.id] ?? 0);

  for (const p of PRIZES) {
    const entry = rowEls.get(p.id);
    if (!entry) continue;
    const w = Math.max(0, draft.prizeWeights[p.id] ?? 0);
    const pct = total > 0 ? Math.round((w / total) * 100) : 0;
    entry.pctBadge.textContent = w === 0 ? 'OFF' : `${pct}%`;
    entry.row.classList.toggle('disabled', w === 0);
  }
}

function syncUiFromDraft(): void {
  ballCountInput.value = String(draft.ballCount);
  ballCountVal.textContent = `${draft.ballCount} balls`;

  ballSizeInput.value = draft.ballRadius.toFixed(3);
  ballSizeVal.textContent = formatSizeLabel(draft.ballRadius);

  gripInput.value = String(draft.gripStrength);
  gripVal.textContent = draft.gripStrength >= 99 ? '100% (No Slip)' : `${draft.gripStrength}%`;

  freePlayCheck.checked = draft.freePlay;

  for (const p of PRIZES) {
    const entry = rowEls.get(p.id);
    if (!entry) continue;
    entry.nameInput.value = draft.prizeNames[p.id] ?? p.name;
    entry.weightInput.value = String(draft.prizeWeights[p.id] ?? p.weight);
    const customUrl = draft.prizePhotos[p.id];
    entry.thumb.src = customUrl || p.photoUrl || '';
    entry.uploadText.textContent = customUrl ? 'Custom ✓' : 'Card Img';
    entry.uploadLabel.classList.toggle('has-custom', Boolean(customUrl));
  }
  updatePercentages();
}

function buildGiftRows(): void {
  giftListEl.innerHTML = '';
  for (const prize of PRIZES) {
    const row = document.createElement('div');
    row.className = 'gift-row';

    const thumb = document.createElement('img');
    thumb.className = 'gift-thumb';
    thumb.alt = prize.name;
    thumb.src = draft.prizePhotos[prize.id] || prize.photoUrl || '';

    const main = document.createElement('div');
    main.className = 'gift-main';

    const top = document.createElement('div');
    top.className = 'gift-top';

    const dot = document.createElement('span');
    dot.className = 'gift-dot';
    dot.style.background = prize.capsuleCss;

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'text-input gift-name';
    nameInput.maxLength = 32;
    nameInput.value = draft.prizeNames[prize.id] ?? prize.name;
    nameInput.ariaLabel = `${prize.name} display name`;
    nameInput.addEventListener('input', () => {
      draft.prizeNames[prize.id] = nameInput.value;
      setStatus('Unsaved changes');
    });

    const uploadLabel = document.createElement('label');
    uploadLabel.className = 'upload-btn';
    uploadLabel.title = 'Upload custom card image';
    const uploadText = document.createElement('span');
    uploadText.textContent = draft.prizePhotos[prize.id] ? 'Custom ✓' : 'Card Img';
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.hidden = true;
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      const dataUrl = await compressCardImage(file);
      if (dataUrl) {
        draft.prizePhotos[prize.id] = dataUrl;
        thumb.src = dataUrl;
        uploadText.textContent = 'Custom ✓';
        uploadLabel.classList.add('has-custom');
        setStatus('Custom card image ready — click Apply');
      }
      fileInput.value = '';
    });
    uploadLabel.append(uploadText, fileInput);
    if (draft.prizePhotos[prize.id]) uploadLabel.classList.add('has-custom');

    const pctBadge = document.createElement('span');
    pctBadge.className = 'gift-pct';

    top.append(dot, nameInput, uploadLabel, pctBadge);

    const weightInput = document.createElement('input');
    weightInput.type = 'range';
    weightInput.className = 'slider';
    weightInput.min = '0';
    weightInput.max = '100';
    weightInput.step = '1';
    weightInput.value = String(draft.prizeWeights[prize.id] ?? prize.weight);
    weightInput.addEventListener('input', () => {
      draft.prizeWeights[prize.id] = Number(weightInput.value);
      updatePercentages();
      setStatus('Unsaved changes');
    });

    main.append(top, weightInput);
    row.append(thumb, main);
    giftListEl.appendChild(row);
    rowEls.set(prize.id, {
      row,
      thumb,
      nameInput,
      weightInput,
      uploadLabel,
      uploadText,
      pctBadge,
    });
  }
}

function commitConfig(respawnPit: boolean, label: string): void {
  const snapshot: MachineConfig = {
    ...draft,
    prizeWeights: { ...draft.prizeWeights },
    prizeNames: { ...draft.prizeNames },
    prizePhotos: { ...draft.prizePhotos },
  };
  saveConfig(snapshot);
  bc?.postMessage({ type: 'config_update', config: snapshot, respawnPit });
  remoteTransport?.send({ type: 'apply_config', config: snapshot, respawnPit });
  setStatus(label, true);
}

// Remote Room Connection (optional live sync to another device's cabinet screen)
function connectRoom(code: string): void {
  const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!clean) return;
  roomInput.value = clean;
  remoteTransport?.close();
  syncDot.classList.remove('online');
  syncDesc.textContent = `Connecting to Room ${clean}…`;

  remoteTransport = createControllerTransport(clean, {
    onOpen() {
      syncDot.classList.add('online');
      syncDesc.textContent = `Live paired to Room ${clean} — Apply pushes straight to the cabinet.`;
    },
    onMessage() {
      // Admin only sends config updates
    },
    onClose() {
      syncDot.classList.remove('online');
      syncDesc.textContent = `Disconnected from Room ${clean} — retrying…`;
    },
  });
}

btnConnectRoom.addEventListener('click', () => connectRoom(roomInput.value));
const roomParam = new URLSearchParams(window.location.search).get('room');
if (roomParam) connectRoom(roomParam);

ballCountInput.addEventListener('input', () => {
  draft.ballCount = Number(ballCountInput.value);
  ballCountVal.textContent = `${draft.ballCount} balls`;
  setStatus('Unsaved changes');
});

ballSizeInput.addEventListener('input', () => {
  draft.ballRadius = Number(ballSizeInput.value);
  ballSizeVal.textContent = formatSizeLabel(draft.ballRadius);
  setStatus('Unsaved changes');
});

gripInput.addEventListener('input', () => {
  draft.gripStrength = Number(gripInput.value);
  gripVal.textContent = draft.gripStrength >= 99 ? '100% (No Slip)' : `${draft.gripStrength}%`;
  setStatus('Unsaved changes');
});

freePlayCheck.addEventListener('change', () => {
  draft.freePlay = freePlayCheck.checked;
  setStatus('Unsaved changes');
});

document.getElementById('adm-preset-balanced')!.addEventListener('click', () => {
  for (const p of PRIZES) draft.prizeWeights[p.id] = p.weight;
  syncUiFromDraft();
  setStatus('Balanced preset loaded');
});

document.getElementById('adm-preset-equal')!.addEventListener('click', () => {
  for (const p of PRIZES) draft.prizeWeights[p.id] = 25;
  syncUiFromDraft();
  setStatus('Equal probability preset loaded');
});

document.getElementById('adm-preset-jackpot')!.addEventListener('click', () => {
  for (const p of PRIZES) {
    draft.prizeWeights[p.id] = p.rarity === 'legendary' || p.rarity === 'epic' ? 40 : 10;
  }
  syncUiFromDraft();
  setStatus('VIP boost preset loaded');
});

document.getElementById('adm-apply')!.addEventListener('click', () => {
  commitConfig(true, `Applied & synced (${draft.ballCount} balls · ${draft.gripStrength}% grip)`);
});

document.getElementById('adm-shuffle')!.addEventListener('click', () => {
  commitConfig(true, 'Pit shuffled & respawned');
});

document.getElementById('adm-reset')!.addEventListener('click', () => {
  draft = createDefaultConfig();
  syncUiFromDraft();
  commitConfig(true, 'Reset to factory defaults');
});

async function compressCardImage(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 640;
        const maxH = 380;
        const scale = Math.min(1, maxW / img.width, maxH / img.height);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => resolve(null);
      img.src = String(reader.result);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

buildGiftRows();
syncUiFromDraft();
