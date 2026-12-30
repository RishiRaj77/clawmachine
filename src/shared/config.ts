import { PRIZES, type PrizeDef } from './prizes';
import { CABINET } from '../game/constants';

export interface MachineConfig {
  prizeWeights: Record<string, number>;
  prizeNames: Record<string, string>;
  prizePhotos: Record<string, string>;
  ballCount: number;
  ballRadius: number;
  gripStrength: number; // 0..100 (100 = guaranteed hold once gripped)
  freePlay: boolean;
  touchMode: boolean;
}

const STORAGE_KEY = 'cyber_claw_admin_config_v1';

export function createDefaultConfig(): MachineConfig {
  const prizeWeights: Record<string, number> = {};
  const prizeNames: Record<string, string> = {};
  for (const p of PRIZES) {
    prizeWeights[p.id] = p.weight;
    prizeNames[p.id] = p.name;
  }
  return {
    prizeWeights,
    prizeNames,
    prizePhotos: {},
    ballCount: CABINET.capsuleCount,
    ballRadius: CABINET.capsuleRadius,
    gripStrength: 82,
    freePlay: true,
    touchMode: false,
  };
}

export function loadConfig(): MachineConfig {
  const def = createDefaultConfig();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<MachineConfig>;
    const mergedWeights = { ...def.prizeWeights };
    if (parsed.prizeWeights && typeof parsed.prizeWeights === 'object') {
      for (const p of PRIZES) {
        const v = Number(parsed.prizeWeights[p.id]);
        if (Number.isFinite(v)) mergedWeights[p.id] = Math.max(0, Math.min(100, Math.round(v)));
      }
    }
    const mergedNames = { ...def.prizeNames };
    if (parsed.prizeNames && typeof parsed.prizeNames === 'object') {
      for (const p of PRIZES) {
        const s = parsed.prizeNames[p.id];
        if (typeof s === 'string' && s.trim()) mergedNames[p.id] = s.trim().slice(0, 32);
      }
    }
    const mergedPhotos: Record<string, string> = {};
    if (parsed.prizePhotos && typeof parsed.prizePhotos === 'object') {
      for (const p of PRIZES) {
        const u = parsed.prizePhotos[p.id];
        if (typeof u === 'string' && (u.startsWith('data:image/') || u.startsWith('/'))) {
          mergedPhotos[p.id] = u;
        }
      }
    }
    return {
      prizeWeights: mergedWeights,
      prizeNames: mergedNames,
      prizePhotos: mergedPhotos,
      ballCount: clampNum(parsed.ballCount, 20, 70, def.ballCount),
      ballRadius: clampNum(parsed.ballRadius, 0.19, 0.27, def.ballRadius),
      gripStrength: clampNum(parsed.gripStrength, 0, 100, def.gripStrength),
      freePlay: typeof parsed.freePlay === 'boolean' ? parsed.freePlay : def.freePlay,
      touchMode: typeof parsed.touchMode === 'boolean' ? parsed.touchMode : def.touchMode,
    };
  } catch {
    return def;
  }
}

export function saveConfig(cfg: MachineConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore quota/private-mode errors
  }
}

export function getEffectivePrizes(cfg: MachineConfig): PrizeDef[] {
  const list = PRIZES.map((p) => ({
    ...p,
    name: cfg.prizeNames[p.id]?.trim() || p.name,
    photoUrl: cfg.prizePhotos[p.id] || p.photoUrl,
    weight: Math.max(0, Math.round(cfg.prizeWeights[p.id] ?? p.weight)),
  }));
  const total = list.reduce((acc, p) => acc + p.weight, 0);
  if (total <= 0) {
    // Safe fallback: equal weights so the machine never spawns an empty catalog
    return list.map((p) => ({ ...p, weight: 10 }));
  }
  return list;
}

export function pickWeightedFromList(prizes: readonly PrizeDef[], rng: () => number = Math.random): PrizeDef {
  const active = prizes.filter((p) => p.weight > 0);
  const pool = active.length > 0 ? active : prizes;
  const total = pool.reduce((acc, p) => acc + p.weight, 0);
  let r = rng() * total;
  for (const p of pool) {
    r -= p.weight;
    if (r <= 0) return p;
  }
  return pool[0];
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}
