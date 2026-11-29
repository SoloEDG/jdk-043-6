import type { AtelierDocument } from './types';
const KEY = 'cxh003-glass-atelier';
const EMPTY_TRIALS = { lockedShardIds: [], candidateIds: [], candidates: {} };
export function readDocument(fallback: AtelierDocument): AtelierDocument {
  try {
    const value = localStorage.getItem(KEY);
    if (!value) return fallback;
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed === 'object' && parsed !== null && 'glass' in parsed && 'shards' in parsed) {
      const document = parsed as AtelierDocument;
      if (!document.trials) document.trials = { ...EMPTY_TRIALS };
      if (!Array.isArray(document.trials.lockedShardIds)) document.trials.lockedShardIds = [];
      if (!Array.isArray(document.trials.candidateIds)) document.trials.candidateIds = [];
      if (!document.trials.candidates || typeof document.trials.candidates !== 'object') document.trials.candidates = {};
      return document;
    }
  } catch { /* Invalid local data is ignored and replaced by the starter work. */ }
  return fallback;
}
export function writeDocument(document: AtelierDocument) {
  try { localStorage.setItem(KEY, JSON.stringify(document)); } catch { /* Browser storage may be unavailable. */ }
}
