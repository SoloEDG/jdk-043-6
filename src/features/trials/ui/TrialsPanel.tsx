import { useMemo, useState } from 'react';
import { AlertTriangle, Check, FlaskConical, Lock, Plus, Trash2, X } from 'lucide-react';
import type { AtelierDocument } from '@/shared/types';
import { candidateList, evaluateCandidate, isLocked, type CandidateEvaluation } from '../model/trialRules';
import { LIGHT_CONDITIONS } from '../lib/lightConditions';
import { ConditionReportCard, LockBoard, RecolorRows, TrialWindow } from './TrialParts';

type TrialAction =
  | { type: 'trial-create' }
  | { type: 'trial-rename'; candidateId: string; name: string }
  | { type: 'trial-recolor'; candidateId: string; shardId: string; stockId: string | null }
  | { type: 'trial-delete'; candidateId: string }
  | { type: 'trial-toggle-lock'; shardId: string }
  | { type: 'trial-discard-all' }
  | { type: 'trial-apply'; candidateId: string };

function StockStrip({ evaluation }: { evaluation: CandidateEvaluation }) {
  if (evaluation.stockUsage.length === 0) return <p className="stock-sim empty">尚未改动任何玻璃，暂不产生库存消耗。</p>;
  return <div className="stock-sim">
    <div className="stock-sim-head"><span>模拟库存消耗（采用时才真正扣减）</span><strong className={evaluation.stockFeasible ? 'tone-good' : 'tone-danger'}>{evaluation.stockFeasible ? '库存充足' : '库存不足'}</strong></div>
    <div className="stock-sim-grid">
      {evaluation.stockUsage.map((usage) => <div key={usage.stockId} className={`stock-sim-item ${usage.feasible ? '' : 'short'}`}>
        <i style={{ background: usage.color }} />
        <span>{usage.name}</span>
        <strong>需 {usage.needed} / 余 {usage.remaining}</strong>
      </div>)}
    </div>
  </div>;
}

function EvaluationBlock({ document, candidateId }: { document: AtelierDocument; candidateId: string | null }) {
  const evaluation = useMemo(() => {
    const candidate = candidateId ? document.trials.candidates[candidateId] ?? null : null;
    return evaluateCandidate(document, candidate);
  }, [document, candidateId]);
  return <div className="evaluation-block">
    <div className="worst-banner">
      <AlertTriangle size={15} />
      <div><strong>全光照最差结果：{evaluation.worst.conditionName}</strong>
        <p>最低投影色差 {evaluation.worst.minContrast}（{evaluation.worst.minPair ? `${evaluation.worst.minPair.aName} × ${evaluation.worst.minPair.bName} · ${evaluation.worst.minPair.location}` : '—'}）
          {evaluation.worst.dimmest ? `；最暗位置 ${evaluation.worst.dimmest.location} 能量 ${evaluation.worst.dimmest.energy}` : ''}</p>
      </div>
      {evaluation.worst.vanishing && <span className="report-flag danger">主图案可能消失</span>}
    </div>
    <div className="report-grid">
      {evaluation.conditions.map((report, index) => <div key={report.conditionId} className="report-cell">
        <div className="report-window"><TrialWindow document={document} candidate={candidateId ? document.trials.candidates[candidateId] ?? null : null} condition={LIGHT_CONDITIONS[index]} lockedIds={document.trials.lockedShardIds} /></div>
        <ConditionReportCard report={report} defaultOpen={report.period === 'dusk'} />
      </div>)}
    </div>
    <StockStrip evaluation={evaluation} />
  </div>;
}

export function TrialsPanel({ document, dispatch }: { document: AtelierDocument; dispatch: (action: TrialAction) => void }) {
  const candidates = candidateList(document.trials);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [confirmApply, setConfirmApply] = useState<string | null>(null);
  const active = activeId ? document.trials.candidates[activeId] ?? null : null;
  const lockedCount = document.trials.lockedShardIds.length;

  if (confirmApply) {
    const candidate = document.trials.candidates[confirmApply];
    const evaluation = evaluateCandidate(document, candidate ?? null);
    return <section className="panel-body trials-panel">
      <div className="panel-heading"><div><span className="eyebrow">CONFIRM SCHEME</span><h2>确认采用方案</h2></div></div>
      <div className="confirm-card">
        <p>采用 <strong>{candidate?.name}</strong> 后，当前作品的 {evaluation.changedShardCount} 片玻璃将被替换，库存按模拟消耗实际扣减，所有候选试样会被清空。未采用的候选不会进入库存或观察记录。</p>
        {!evaluation.stockFeasible && <p className="confirm-error"><AlertTriangle size={14} /> 库存不足，无法采用该方案，请先调整换色。</p>}
        {evaluation.worst.vanishing && <p className="confirm-warn"><AlertTriangle size={14} /> 该方案在「{evaluation.worst.conditionName}」下存在图案消失风险（最差位置：{evaluation.worst.minPair?.location}）。</p>}
        <div className="confirm-actions">
          <button className="quiet-button" onClick={() => setConfirmApply(null)}><X size={15} /> 返回比较</button>
          <button className="primary-button" disabled={!evaluation.stockFeasible} onClick={() => { dispatch({ type: 'trial-apply', candidateId: confirmApply }); setConfirmApply(null); setActiveId(null); }}><Check size={15} /> 确认替换当前作品</button>
        </div>
      </div>
    </section>;
  }

  return <section className="panel-body trials-panel">
    <div className="panel-heading">
      <div><span className="eyebrow">PARALLEL COLOR TRIALS</span><h2>配色试样</h2></div>
      <span className="count-badge">{candidates.length} 个候选 · {lockedCount} 片纪念玻璃</span>
    </div>
    <p className="panel-intro">把现有布局复制为独立候选并行比较：未改动的玻璃与当前作品共享，改动只落在本候选内。三档光照同时给出投影色差、透光量与最差位置，确认采用前库存与观察记录都不会被改动。</p>

    <div className="lock-section">
      <div className="lock-section-head"><Lock size={14} /><strong>纪念玻璃锁定</strong><span>锁定后所有候选均不可为该碎片换色，解锁时会自动剔除相关改动并重算</span></div>
      <LockBoard document={document} lockedIds={document.trials.lockedShardIds} onToggleLock={(shardId) => dispatch({ type: 'trial-toggle-lock', shardId })} />
    </div>

    <div className="trial-create-row">
      <button className="primary-button" onClick={() => dispatch({ type: 'trial-create' })}><Plus size={15} /> 复制当前布局为新候选</button>
      {candidates.length > 0 && <button className="quiet-button danger-text" onClick={() => dispatch({ type: 'trial-discard-all' })}><Trash2 size={14} /> 废弃全部候选</button>}
    </div>

    <div className="baseline-card">
      <div className="baseline-head"><FlaskConical size={14} /><strong>当前作品（基准）</strong><span>不做任何换色时的表现，供候选对照</span></div>
      <EvaluationBlock document={document} candidateId={null} />
    </div>

    {candidates.length === 0 && <div className="empty-trials"><FlaskConical size={20} /><span>还没有候选。复制当前布局，开始并行试色。</span></div>}

    {candidates.map((candidate) => {
      const open = active?.id === candidate.id;
      const evaluation = evaluateCandidate(document, candidate);
      return <article key={candidate.id} className={`candidate-card ${open ? 'open' : ''} ${evaluation.stockFeasible ? '' : 'infeasible'}`}>
        <div className="candidate-head" role="button" tabIndex={0} aria-expanded={open} onClick={() => setActiveId(open ? null : candidate.id)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setActiveId(open ? null : candidate.id); } }}>
          <input className="candidate-name" value={candidate.name} onClick={(event) => event.stopPropagation()} onChange={(event) => dispatch({ type: 'trial-rename', candidateId: candidate.id, name: event.target.value })} aria-label="候选名称" />
          <span className="candidate-meta">{evaluation.changedShardCount} 片改动 · {evaluation.sharedShardCount} 片共享</span>
          <span className={`report-flag ${evaluation.worst.vanishing ? 'danger' : 'ok'}`}>{evaluation.worst.vanishing ? '傍晚图案消失风险' : `最差色差 ${evaluation.worst.minContrast}`}</span>
          <span className={`report-flag ${evaluation.stockFeasible ? 'ok' : 'danger'}`}>{evaluation.stockFeasible ? '库存可行' : '库存不足'}</span>
          <button type="button" className="icon-button" aria-label="删除候选" onClick={(event) => { event.stopPropagation(); dispatch({ type: 'trial-delete', candidateId: candidate.id }); if (open) setActiveId(null); }}><Trash2 size={15} /></button>
        </div>
        {open && <div className="candidate-body">
          <RecolorRows document={document} candidate={candidate} lockedIds={document.trials.lockedShardIds} onRecolor={(shardId, stockId) => dispatch({ type: 'trial-recolor', candidateId: candidate.id, shardId, stockId })} />
          {document.shards.every((shard) => isLocked(document.trials, shard.id)) && <p className="all-locked-note">全部碎片均为纪念玻璃，已无可换色位置。</p>}
          <EvaluationBlock document={document} candidateId={candidate.id} />
          <div className="candidate-actions">
            <button className="quiet-button" onClick={() => dispatch({ type: 'trial-delete', candidateId: candidate.id })}><Trash2 size={14} /> 删除候选（不动库存）</button>
            <button className="primary-button" disabled={!evaluation.stockFeasible} onClick={() => setConfirmApply(candidate.id)}><Check size={15} /> 采用此方案并替换当前作品</button>
          </div>
        </div>}
      </article>;
    })}
  </section>;
}
