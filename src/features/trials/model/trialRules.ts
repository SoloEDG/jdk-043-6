import type { AtelierDocument, ColorCandidate, GlassStock, LightCondition, Shard, TrialState } from '@/shared/types';
import { isAdjacent } from '@/shared/geometry';
import { parseRgb } from '@/features/light/lib/projectionPalette';
import { projectedEnergy } from '@/features/light/model/lightRules';
import { LIGHT_CONDITIONS } from '../lib/lightConditions';

/** 低于该投影色差（0–100）即认为相邻玻璃在地面投影上几乎融为一体。 */
export const VANISHING_CONTRAST = 10;
/** 单块投影能量低于该值（0–100）时列入过暗位置。 */
export const DIM_ENERGY = 20;

export function candidateList(trials: TrialState): ColorCandidate[] {
  return trials.candidateIds.map((id) => trials.candidates[id]).filter(Boolean);
}

export function isLocked(trials: TrialState, shardId: string) {
  return trials.lockedShardIds.includes(shardId);
}

/** 候选只保存改动表：未命中的碎片继续沿用当前作品的玻璃（结构共享）。 */
export function shardStockId(shard: Shard, candidate: ColorCandidate | null): string {
  return candidate?.overrides[shard.id] ?? shard.stockId;
}

export function stockForShard(document: AtelierDocument, shard: Shard, candidate: ColorCandidate | null): GlassStock | undefined {
  return document.glass.find((item) => item.id === shardStockId(shard, candidate));
}

/** 套用候选后的碎片：几何完全一致，仅替换 stockId；库存数字保持原样不动。 */
export function effectiveShards(document: AtelierDocument, candidate: ColorCandidate | null): Shard[] {
  if (!candidate) return document.shards.map((shard) => ({ ...shard }));
  return document.shards.map((shard) => ({ ...shard, stockId: shardStockId(shard, candidate) }));
}

/** 用某档光照渲染候选时使用的临时文档，绝不写回真实库存。 */
export function candidateDocument(document: AtelierDocument, candidate: ColorCandidate | null, condition: LightCondition): AtelierDocument {
  return { ...document, shards: effectiveShards(document, candidate), light: { ...condition.light } };
}

export function locationLabel(shard: Shard) {
  return `第 ${shard.x + 1} 列 · 第 ${shard.y + 1} 行`;
}

/** RGB 欧氏色差，归一到 0–100；先按投影能量压暗，再比较。 */
export function projectedContrast(colorA: string, energyA: number, colorB: string, energyB: number) {
  const a = parseRgb(colorA);
  const b = parseRgb(colorB);
  const fa = Math.max(0, Math.min(1, energyA / 100));
  const fb = Math.max(0, Math.min(1, energyB / 100));
  const distance = Math.hypot(a.r * fa - b.r * fb, a.g * fa - b.g * fb, a.b * fa - b.b * fb);
  return Math.round((distance / Math.sqrt(3 * 255 * 255)) * 1000) / 10;
}

export type StockUsage = { stockId: string; name: string; color: string; needed: number; remaining: number; feasible: boolean };
export type PairContrast = { aShardId: string; bShardId: string; location: string; contrast: number; aName: string; bName: string };
export type DimSpot = { shardId: string; location: string; energy: number; stockName: string };
export type ConditionReport = {
  conditionId: string;
  conditionName: string;
  period: LightCondition['period'];
  totalEnergy: number;
  averageEnergy: number;
  dimmest: DimSpot | null;
  minContrast: number;
  minPair: PairContrast | null;
  contrasts: PairContrast[];
  dimSpots: DimSpot[];
  vanishing: boolean;
};
export type CandidateEvaluation = {
  candidateId: string;
  conditions: ConditionReport[];
  worst: ConditionReport;
  stockUsage: StockUsage[];
  stockFeasible: boolean;
  changedShardCount: number;
  sharedShardCount: number;
};

function adjacentPairs(shards: Shard[]): [Shard, Shard][] {
  const pairs: [Shard, Shard][] = [];
  for (let i = 0; i < shards.length; i++) {
    for (let j = i + 1; j < shards.length; j++) {
      if (isAdjacent(shards[i], shards[j])) pairs.push([shards[i], shards[j]]);
    }
  }
  return pairs;
}

function evaluateCondition(document: AtelierDocument, candidate: ColorCandidate | null, condition: LightCondition): ConditionReport {
  const shards = effectiveShards(document, candidate);
  const energyOf = new Map<string, number>();
  const stockOf = new Map<string, GlassStock>();
  let totalEnergy = 0;
  for (const shard of shards) {
    const stock = document.glass.find((item) => item.id === shard.stockId);
    if (stock) stockOf.set(shard.id, stock);
    const energy = projectedEnergy(stock?.transmission ?? .5, condition.light.intensity, condition.light.elevation);
    energyOf.set(shard.id, energy);
    totalEnergy += energy;
  }
  const contrasts: PairContrast[] = adjacentPairs(shards).map(([a, b]) => ({
    aShardId: a.id,
    bShardId: b.id,
    location: `${locationLabel(a)} ↔ ${locationLabel(b)}`,
    contrast: projectedContrast(stockOf.get(a.id)?.color ?? '#999999', energyOf.get(a.id) ?? 0, stockOf.get(b.id)?.color ?? '#999999', energyOf.get(b.id) ?? 0),
    aName: stockOf.get(a.id)?.name ?? '未知玻璃',
    bName: stockOf.get(b.id)?.name ?? '未知玻璃',
  })).sort((a, b) => a.contrast - b.contrast);
  const dimSpots: DimSpot[] = shards
    .map((shard) => ({ shardId: shard.id, location: locationLabel(shard), energy: energyOf.get(shard.id) ?? 0, stockName: stockOf.get(shard.id)?.name ?? '未知玻璃' }))
    .filter((spot) => spot.energy < DIM_ENERGY)
    .sort((a, b) => a.energy - b.energy);
  const dimmest = shards
    .map((shard) => ({ shardId: shard.id, location: locationLabel(shard), energy: energyOf.get(shard.id) ?? 0, stockName: stockOf.get(shard.id)?.name ?? '未知玻璃' }))
    .sort((a, b) => a.energy - b.energy)[0] ?? null;
  const minPair = contrasts[0] ?? null;
  const minContrast = minPair?.contrast ?? 0;
  return {
    conditionId: condition.id,
    conditionName: condition.name,
    period: condition.period,
    totalEnergy,
    averageEnergy: shards.length ? Math.round((totalEnergy / shards.length) * 10) / 10 : 0,
    dimmest,
    minContrast,
    minPair,
    contrasts,
    dimSpots,
    vanishing: minPair !== null && minContrast < VANISHING_CONTRAST,
  };
}

function evaluateStock(document: AtelierDocument, candidate: ColorCandidate | null): StockUsage[] {
  const needed = new Map<string, number>();
  if (candidate) {
    for (const stockId of Object.values(candidate.overrides)) {
      needed.set(stockId, (needed.get(stockId) ?? 0) + 1);
    }
  }
  return [...needed.entries()].map(([stockId, count]) => {
    const stock = document.glass.find((item) => item.id === stockId);
    return {
      stockId,
      name: stock?.name ?? '已下架玻璃',
      color: stock?.color ?? '#b7afa0',
      needed: count,
      remaining: stock?.remaining ?? 0,
      feasible: (stock?.remaining ?? 0) >= count,
    };
  }).sort((a, b) => Number(a.feasible) - Number(b.feasible) || b.needed - a.needed);
}

export function evaluateCandidate(document: AtelierDocument, candidate: ColorCandidate | null): CandidateEvaluation {
  const conditions = LIGHT_CONDITIONS.map((condition) => evaluateCondition(document, candidate, condition));
  const worst = [...conditions].sort((a, b) => a.minContrast - b.minContrast || a.averageEnergy - b.averageEnergy)[0];
  const stockUsage = evaluateStock(document, candidate);
  const changedShardCount = candidate ? Object.keys(candidate.overrides).length : 0;
  return {
    candidateId: candidate?.id ?? 'baseline',
    conditions,
    worst,
    stockUsage,
    stockFeasible: stockUsage.every((usage) => usage.feasible),
    changedShardCount,
    sharedShardCount: document.shards.length - changedShardCount,
  };
}

let candidateSeq = 0;
export function createCandidate(trials: TrialState): { trials: TrialState; candidate: ColorCandidate } {
  const candidate: ColorCandidate = {
    id: `c${Date.now()}-${candidateSeq++}`,
    name: `候选 ${candidateList(trials).length + 1}`,
    overrides: {},
    createdAt: new Date().toISOString(),
  };
  return {
    trials: { ...trials, candidateIds: [...trials.candidateIds, candidate.id], candidates: { ...trials.candidates, [candidate.id]: candidate } },
    candidate,
  };
}

export function renameCandidate(trials: TrialState, candidateId: string, name: string): TrialState {
  const current = trials.candidates[candidateId];
  if (!current) return trials;
  const candidate = { ...current, name: name.trim() || current.name };
  return { ...trials, candidates: { ...trials.candidates, [candidateId]: candidate } };
}

export function recolorCandidate(trials: TrialState, candidateId: string, shardId: string, stockId: string | null): TrialState {
  const current = trials.candidates[candidateId];
  if (!current || isLocked(trials, shardId)) return trials;
  const overrides = { ...current.overrides };
  if (stockId === null) delete overrides[shardId];
  else overrides[shardId] = stockId;
  return { ...trials, candidates: { ...trials.candidates, [candidateId]: { ...current, overrides } } };
}

export function deleteCandidate(trials: TrialState, candidateId: string): TrialState {
  const candidates = { ...trials.candidates };
  delete candidates[candidateId];
  return { ...trials, candidateIds: trials.candidateIds.filter((id) => id !== candidateId), candidates };
}

export function toggleLock(trials: TrialState, shardId: string): TrialState {
  const locked = trials.lockedShardIds.includes(shardId);
  const lockedShardIds = locked ? trials.lockedShardIds.filter((id) => id !== shardId) : [...trials.lockedShardIds, shardId];
  // 锁定/解锁后，其余候选要剔除对该碎片的改动并整体重算。
  const candidates: TrialState['candidates'] = {};
  for (const [id, candidate] of Object.entries(trials.candidates)) {
    if (!locked) {
      const overrides = { ...candidate.overrides };
      delete overrides[shardId];
      candidates[id] = { ...candidate, overrides };
    } else {
      candidates[id] = candidate;
    }
  }
  return { lockedShardIds, candidateIds: trials.candidateIds, candidates };
}

/** 布局被恢复/替换后，清掉指向已不存在碎片的锁定与改动，避免悬空引用。 */
export function sanitizeTrials(document: AtelierDocument): TrialState {
  const liveIds = new Set(document.shards.map((shard) => shard.id));
  const candidates: TrialState['candidates'] = {};
  for (const [id, candidate] of Object.entries(document.trials.candidates)) {
    const overrides = Object.fromEntries(Object.entries(candidate.overrides).filter(([shardId, stockId]) => liveIds.has(shardId) && document.glass.some((stock) => stock.id === stockId)));
    candidates[id] = { ...candidate, overrides };
  }
  return {
    lockedShardIds: document.trials.lockedShardIds.filter((id) => liveIds.has(id)),
    candidateIds: document.trials.candidateIds.filter((id) => candidates[id]),
    candidates,
  };
}

export function emptyTrials(): TrialState {
  return { lockedShardIds: [], candidateIds: [], candidates: {} };
}

/** 只有显式采用候选时，库存与当前作品才会被真正改写；模拟数据一律不落地。 */
export function applyCandidate(document: AtelierDocument, candidateId: string): AtelierDocument {
  const candidate = document.trials.candidates[candidateId];
  if (!candidate) return document;
  const evaluation = evaluateCandidate(document, candidate);
  if (!evaluation.stockFeasible) return document;
  const delta = new Map<string, number>();
  for (const [shardId, nextStockId] of Object.entries(candidate.overrides)) {
    const shard = document.shards.find((item) => item.id === shardId);
    if (!shard) continue;
    delta.set(shard.stockId, (delta.get(shard.stockId) ?? 0) + 1);
    delta.set(nextStockId, (delta.get(nextStockId) ?? 0) - 1);
  }
  const overdrawn = [...delta.entries()].some(([stockId, change]) => (document.glass.find((item) => item.id === stockId)?.remaining ?? 0) + change < 0);
  if (overdrawn) return document;
  const glass = document.glass.map((stock) => delta.has(stock.id) ? { ...stock, remaining: stock.remaining + (delta.get(stock.id) ?? 0) } : stock);
  return {
    ...document,
    glass,
    shards: effectiveShards(document, candidate),
    selectedShard: document.selectedShard && document.shards.some((shard) => shard.id === document.selectedShard) ? document.selectedShard : null,
    trials: emptyTrials(),
  };
}
