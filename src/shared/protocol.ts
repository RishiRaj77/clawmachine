import type { PrizeDef } from './prizes';
import type { MachineConfig } from './config';

export type MachinePhase =
  | 'IDLE'
  | 'DROPPING'
  | 'CLOSING'
  | 'LIFTING'
  | 'CARRYING'
  | 'RELEASING'
  | 'CHUTE_WAIT'
  | 'REVEAL'
  | 'RETURNING';

export interface WinRecord {
  prize: PrizeDef;
  claimCode: string;
  playerName: string;
  timestamp: number;
}

export type ControllerToHostMsg =
  | { type: 'hello'; playerName: string }
  | { type: 'move'; x: number; z: number }
  | { type: 'winch'; dir: -1 | 0 | 1 }
  | { type: 'grab' }
  | { type: 'dismiss_reveal' }
  | { type: 'camera_toggle' }
  | { type: 'audio_toggle' }
  | { type: 'add_credits' }
  | { type: 'qr_toggle' }
  | { type: 'apply_config'; config: MachineConfig; respawnPit: boolean };

export type HostInboundMsg =
  | ControllerToHostMsg
  | { type: 'room_ready'; roomId: string; count: number }
  | { type: 'controller_count'; count: number }
  | { type: 'player_joined'; playerName: string; count: number };

export type HostToControllerMsg =
  | {
      type: 'state';
      phase: MachinePhase;
      credits: number;
      wins: number;
      playerName: string;
      cameraMode: 'front' | 'side';
      muted: boolean;
    }
  | { type: 'win'; record: WinRecord }
  | { type: 'miss'; reason: 'empty' | 'slipped' }
  | { type: 'host_offline' };

export type ControllerInboundMsg =
  | HostToControllerMsg
  | { type: 'connected'; roomId: string; hostOnline: boolean };
