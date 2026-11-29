import type { AtelierDocument, ColorCandidate, LightCondition, Shard } from '@/shared/types';
import { shardOutline } from '@/features/light/lib/projectionGeometry';
import { shardStockId, stockForShard, type ConditionReport } from '../model/trialRules';
import { LIGHT_CONDITIONS } from '../lib/lightConditions';

function polygonPoints(shard: Shard) {
  return shardOutline(shard).map((point) => `${125 + point.x * 22},${28 + point.y * 26}`).join(' ');
}

/** 候选在指定光照下的窗面预览：几何与当前作品一致，仅颜色按改动表替换。 */
export function TrialWindow({ document, candidate, condition, lockedIds = [] }: { document: AtelierDocument; candidate: ColorCandidate | null; condition: LightCondition; lockedIds?: string[] }) {
  const dim = condition.period === 'dusk';
  const factor = .35 + condition.light.intensity * (.5 + condition.light.elevation / 160);
  return <svg viewBox="0 0 340 172" width="100%" height="100%" role="img" aria-label={`${condition.name}下的窗面预览`} className="trial-window-svg">
    <path d="M0 0H340V172H0Z" fill={dim ? '#3a3540' : '#dce1d7'} />
    <rect x="118" y="21" width="102" height="118" rx="4" fill={dim ? '#2b2730' : '#665647'} />
    <rect x="124" y="27" width="90" height="106" fill={dim ? '#4a4450' : '#b9bdad'} />
    {document.shards.map((shard) => {
      const stock = stockForShard(document, shard, candidate);
      const locked = lockedIds.includes(shard.id);
      return <g key={shard.id}>
        <polygon points={polygonPoints(shard)} fill={stock?.color ?? '#dddddd'} stroke="#655644" strokeWidth="1.2" opacity={dim ? Math.max(.18, factor) : .9} />
        {locked && <circle cx={125 + (shard.x + .5) * 22} cy={28 + (shard.y + .5) * 26} r="4.5" fill="#fffefa" opacity=".92" />}
      </g>;
    })}
    <text x="12" y="160" fill={dim ? '#b9b0c2' : '#746d5c'} fontSize="8">{condition.name} · 强度 {Math.round(condition.light.intensity * 100)}% · 高度 {condition.light.elevation}°</text>
  </svg>;
}

function contrastTone(contrast: number) {
  if (contrast < 10) return 'tone-danger';
  if (contrast < 22) return 'tone-warn';
  return 'tone-good';
}

function energyTone(energy: number) {
  if (energy < 20) return 'tone-danger';
  if (energy < 45) return 'tone-warn';
  return 'tone-good';
}

/** 单档光照下的评测卡：突出最差位置。 */
export function ConditionReportCard({ report, defaultOpen = false }: { report: ConditionReport; defaultOpen?: boolean }) {
  return <details className={`report-card ${report.period === 'dusk' ? 'report-dusk' : ''}`} open={defaultOpen}>
    <summary>
      <span className={`report-dot ${report.period}`} />
      <strong>{report.conditionName}</strong>
      {report.vanishing && <span className="report-flag danger">图案消失风险</span>}
      <span className={`report-mini ${contrastTone(report.minContrast)}`}>最差色差 {report.minContrast}</span>
    </summary>
    <div className="report-metrics">
      <div><span>平均透光量</span><strong className={energyTone(report.averageEnergy)}>{report.averageEnergy}</strong></div>
      <div><span>总透光能量</span><strong>{report.totalEnergy}</strong></div>
      <div><span>最低投影色差</span><strong className={contrastTone(report.minContrast)}>{report.minContrast}</strong></div>
    </div>
    {report.dimmest && <p className="report-line">最暗碎片：<strong>{report.dimmest.stockName}</strong>（{report.dimmest.location}，能量 {report.dimmest.energy}）</p>}
    {report.minPair && <p className="report-line">最弱边界：<strong>{report.minPair.aName} × {report.minPair.bName}</strong>（{report.minPair.location}）</p>}
    {report.dimSpots.length > 0 && <p className="report-line dim-line">过暗位置：{report.dimSpots.map((spot) => `${spot.location}·${spot.stockName}(${spot.energy})`).join('；')}</p>}
    <div className="pair-list">
      {report.contrasts.map((pair) => <div key={`${pair.aShardId}-${pair.bShardId}`} className="pair-row">
        <span>{pair.aName} ↔ {pair.bName}</span><small>{pair.location}</small><strong className={contrastTone(pair.contrast)}>{pair.contrast}</strong>
      </div>)}
    </div>
  </details>;
}

/** 纪念玻璃锁定板：锁定的碎片不允许任何候选换色。 */
export function LockBoard({ document, lockedIds, onToggleLock }: { document: AtelierDocument; lockedIds: string[]; onToggleLock: (shardId: string) => void }) {
  return <div className="lock-board">
    {document.shards.map((shard) => {
      const stock = document.glass.find((item) => item.id === shard.stockId);
      const locked = lockedIds.includes(shard.id);
      return <button key={shard.id} type="button" className={`lock-chip ${locked ? 'locked' : ''}`} onClick={() => onToggleLock(shard.id)} aria-pressed={locked} title={locked ? '点击解锁该纪念玻璃' : '点击锁定为不可换的纪念玻璃'}>
        <span className="lock-swatch" style={{ background: stock?.color ?? '#ccc' }} />
        <span><strong>{stock?.name ?? '未知'}</strong><small>第 {shard.x + 1} 列 · 第 {shard.y + 1} 行</small></span>
        <span className="lock-state">{locked ? '已锁定' : '可换色'}</span>
      </button>;
    })}
  </div>;
}

/** 候选内单片玻璃的换色选择；锁定片禁用，未改动片明确标注与当前作品共享。 */
export function RecolorRows({ document, candidate, lockedIds, onRecolor }: { document: AtelierDocument; candidate: ColorCandidate; lockedIds: string[]; onRecolor: (shardId: string, stockId: string | null) => void }) {
  return <div className="recolor-list">
    {document.shards.map((shard) => {
      const baseStock = document.glass.find((item) => item.id === shard.stockId);
      const currentId = shardStockId(shard, candidate);
      const current = document.glass.find((item) => item.id === currentId);
      const locked = lockedIds.includes(shard.id);
      const changed = candidate.overrides[shard.id] !== undefined;
      return <div key={shard.id} className={`recolor-row ${locked ? 'is-locked' : ''} ${changed ? 'is-changed' : ''}`}>
        <span className="recolor-loc">第 {shard.x + 1} 列 · 第 {shard.y + 1} 行</span>
        <span className="recolor-base" title="当前作品使用的玻璃"><i style={{ background: baseStock?.color }} />{baseStock?.name}</span>
        <select aria-label={`第 ${shard.x + 1} 列第 ${shard.y + 1} 行的候选玻璃`} value={currentId} disabled={locked} onChange={(event) => onRecolor(shard.id, event.target.value === '__base__' ? null : event.target.value)}>
          <option value="__base__">沿用当前作品（{baseStock?.name}）</option>
          {document.glass.map((stock) => <option key={stock.id} value={stock.id}>{stock.name} · 透光 {Math.round(stock.transmission * 100)}% · 库存 {stock.remaining}</option>)}
        </select>
        <span className="recolor-tag">
          {locked ? '🔒 纪念玻璃' : changed ? <>已换为 <i style={{ background: current?.color }} />{current?.name}</> : '共享未改动'}
        </span>
      </div>;
    })}
  </div>;
}

export { LIGHT_CONDITIONS };
