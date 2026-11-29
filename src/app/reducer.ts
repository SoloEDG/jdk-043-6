import type { AtelierAction, AtelierDocument } from '@/shared/types';
import { addShard, moveShard, rotateShard } from '@/features/layout';
import { connectAdjacent, toggleLeadStyle } from '@/features/leads';
import { restoreObservation, saveObservation } from '@/features/showcase';
import { applyCandidate, createCandidate, deleteCandidate, recolorCandidate, renameCandidate, sanitizeTrials, toggleLock } from '@/features/trials/model/trialRules';

export function atelierReducer(document: AtelierDocument, action: AtelierAction): AtelierDocument {
  switch (action.type) {
    case 'select-module': return { ...document, activeModule: action.module };
    case 'place-shard': return addShard(document, action.stockId);
    case 'move-shard': return moveShard(document, action.shardId, action.x, action.y);
    case 'rotate-shard': return rotateShard(document, action.shardId);
    case 'select-shard': return { ...document, selectedShard: action.shardId };
    case 'connect-nearest': return connectAdjacent(document);
    case 'toggle-lead-style': return toggleLead(document, action.leadId);
    case 'set-light': return { ...document, light: { ...document.light, ...action.patch } };
    case 'save-observation': return saveObservation(document, action.name);
    case 'restore-observation': {
      const restored = restoreObservation(document, action.observationId);
      return restored === document ? document : { ...restored, trials: sanitizeTrials(restored) };
    }
    case 'rename-work': return { ...document, title: action.title };
    case 'trial-create': {
      const { trials } = createCandidate(document.trials);
      return { ...document, trials };
    }
    case 'trial-rename': return { ...document, trials: renameCandidate(document.trials, action.candidateId, action.name) };
    case 'trial-recolor': return { ...document, trials: recolorCandidate(document.trials, action.candidateId, action.shardId, action.stockId) };
    case 'trial-delete': return { ...document, trials: deleteCandidate(document.trials, action.candidateId) };
    case 'trial-toggle-lock': return { ...document, trials: toggleLock(document.trials, action.shardId) };
    case 'trial-discard-all': return { ...document, trials: { lockedShardIds: document.trials.lockedShardIds, candidateIds: [], candidates: {} } };
    case 'trial-apply': return applyCandidate(document, action.candidateId);
    default: return document;
  }
}

export function toggleLead(document: AtelierDocument, id: string) { return toggleLeadStyle(document, id); }
