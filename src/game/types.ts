import type { MachinePhase, WinRecord } from '../shared/protocol';
import type { PrizeDef } from '../shared/prizes';

export type CameraViewMode = 'front' | 'side';
export type DisplayMode = 'holobox' | 'holotube';

export interface MachineSnapshot {
  phase: MachinePhase;
  credits: number;
  wins: number;
  attempts: number;
  clawX: number;
  clawZ: number;
  cableLength: number;
  cameraMode: CameraViewMode;
  grabbedPrize: PrizeDef | null;
  lastWin: WinRecord | null;
  activeCapsules: number;
}

export interface MachineCallbacks {
  onPhaseChange?: (phase: MachinePhase) => void;
  onWin?: (record: WinRecord) => void;
  onMiss?: (reason: 'empty' | 'slipped') => void;
  onStatsChange?: (credits: number, wins: number, attempts: number) => void;
}
