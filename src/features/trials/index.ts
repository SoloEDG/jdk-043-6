export { TrialsPanel } from './ui/TrialsPanel';
export { TrialWindow, ConditionReportCard, LockBoard, RecolorRows } from './ui/TrialParts';
export { LIGHT_CONDITIONS } from './lib/lightConditions';
export {
  applyCandidate,
  candidateList,
  createCandidate,
  deleteCandidate,
  effectiveShards,
  evaluateCandidate,
  isLocked,
  projectedContrast,
  recolorCandidate,
  renameCandidate,
  sanitizeTrials,
  toggleLock,
  VANISHING_CONTRAST,
} from './model/trialRules';
