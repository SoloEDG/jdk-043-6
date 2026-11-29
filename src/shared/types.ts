export type ModuleKey = 'glass' | 'layout' | 'leads' | 'light' | 'trials' | 'showcase';
export type Texture = 'cathedral' | 'ripple' | 'granite';
export type GlassStock = { id: string; name: string; color: string; texture: Texture; transmission: number; remaining: number; size: 'small' | 'medium' | 'large' };
export type Shard = { id: string; stockId: string; x: number; y: number; rotation: number; shape: 'triangle' | 'diamond' | 'square' };
export type LeadJoint = { id: string; a: string; b: string; style: 'H came' | 'foil' };
export type LightState = { azimuth: number; elevation: number; intensity: number; room: 'chapel' | 'studio' | 'atrium' };
export type Observation = {
  id: string;
  name: string;
  createdAt: string;
  light: LightState;
  shardIds: string[];
  glass?: GlassStock[];
  shards?: Shard[];
  leads?: LeadJoint[];
};
export type LightCondition = { id: string; name: string; period: 'day' | 'afternoon' | 'dusk'; light: LightState; note: string };
export type ColorCandidate = { id: string; name: string; overrides: Record<string, string>; createdAt: string };
export type TrialState = { lockedShardIds: string[]; candidateIds: string[]; candidates: Record<string, ColorCandidate> };
export type AtelierDocument = { title: string; glass: GlassStock[]; shards: Shard[]; leads: LeadJoint[]; light: LightState; observations: Observation[]; activeModule: ModuleKey; selectedShard: string | null; trials: TrialState };
export type AtelierAction =
  | { type: 'select-module'; module: ModuleKey }
  | { type: 'place-shard'; stockId: string }
  | { type: 'move-shard'; shardId: string; x: number; y: number }
  | { type: 'rotate-shard'; shardId: string }
  | { type: 'select-shard'; shardId: string | null }
  | { type: 'connect-nearest' }
  | { type: 'toggle-lead-style'; leadId: string }
  | { type: 'set-light'; patch: Partial<LightState> }
  | { type: 'save-observation'; name: string }
  | { type: 'restore-observation'; observationId: string }
  | { type: 'rename-work'; title: string }
  | { type: 'trial-create' }
  | { type: 'trial-rename'; candidateId: string; name: string }
  | { type: 'trial-recolor'; candidateId: string; shardId: string; stockId: string | null }
  | { type: 'trial-delete'; candidateId: string }
  | { type: 'trial-toggle-lock'; shardId: string }
  | { type: 'trial-discard-all' }
  | { type: 'trial-apply'; candidateId: string };
