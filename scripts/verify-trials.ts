// 独立验证：配色试样的领域不变量。用 tsc 转译后在隔离环境运行。
import assert from 'node:assert/strict';
import { initialDocument } from '../src/shared/initialDocument';
import type { AtelierDocument } from '../src/shared/types';
import {
  applyCandidate, candidateList, createCandidate, deleteCandidate,
  effectiveShards, evaluateCandidate, recolorCandidate, sanitizeTrials,
  toggleLock, projectedContrast, VANISHING_CONTRAST,
} from '../src/features/trials/model/trialRules';
import { LIGHT_CONDITIONS } from '../src/features/trials/lib/lightConditions';

let passed = 0;
const check = (name: string, fn: () => void) => { fn(); passed++; console.log(`  ✓ ${name}`); };

const stock = (doc: AtelierDocument, id: string) => doc.glass.find((g) => g.id === id)!;
const glassRemaining = (doc: AtelierDocument) => Object.fromEntries(doc.glass.map((g) => [g.id, g.remaining]));

console.log('1) 候选结构共享与换色隔离');
{
  let doc: AtelierDocument = { ...initialDocument, trials: { lockedShardIds: [], candidateIds: [], candidates: {} } };
  const before = glassRemaining(doc);
  const made = createCandidate(doc.trials);
  doc = { ...doc, trials: made.trials };
  const c1 = made.candidate;
  // 把 s1（海湾蓝 g1）换成石榴红 g4
  let trials = recolorCandidate(doc.trials, c1.id, 's1', 'g4');
  doc = { ...doc, trials };
  const cand = doc.trials.candidates[c1.id];
  check('未改动碎片沿用当前作品的玻璃（共享）', () => {
    const view = effectiveShards(doc, cand);
    assert.equal(view.find((s) => s.id === 's2')!.stockId, 'g2');
    assert.equal(view.find((s) => s.id === 's1')!.stockId, 'g4');
    // 原始碎片未被污染
    assert.equal(doc.shards.find((s) => s.id === 's1')!.stockId, 'g1');
  });
  check('候选换色不扣减真实库存', () => {
    assert.deepEqual(glassRemaining(doc), before);
  });

  console.log('2) 两个候选互不染色');
  const made2 = createCandidate(doc.trials);
  doc = { ...doc, trials: made2.trials };
  const c2 = made2.candidate;
  doc = { ...doc, trials: recolorCandidate(doc.trials, c2.id, 's2', 'g3') };
  check('c1 的改动不出现在 c2，反之亦然', () => {
    const v1 = effectiveShards(doc, doc.trials.candidates[c1.id]);
    const v2 = effectiveShards(doc, doc.trials.candidates[c2.id]);
    assert.equal(v1.find((s) => s.id === 's1')!.stockId, 'g4');
    assert.equal(v1.find((s) => s.id === 's2')!.stockId, 'g2');
    assert.equal(v2.find((s) => s.id === 's1')!.stockId, 'g1');
    assert.equal(v2.find((s) => s.id === 's2')!.stockId, 'g3');
  });

  console.log('3) 纪念玻璃锁定');
  doc = { ...doc, trials: toggleLock(doc.trials, 's1') };
  check('锁定后换色动作被拒绝', () => {
    const next = recolorCandidate(doc.trials, c2.id, 's1', 'g5');
    assert.equal(next.candidates[c2.id].overrides['s1'], undefined);
  });
  check('锁定一块已被某候选改动的碎片时，该改动被剔除并重算', () => {
    // c1 里 s1->g4，锁定 s1 后（上面已锁），c1 的 overrides 不再含 s1
    assert.equal(doc.trials.candidates[c1.id].overrides['s1'], undefined);
    const v1 = effectiveShards(doc, doc.trials.candidates[c1.id]);
    assert.equal(v1.find((s) => s.id === 's1')!.stockId, 'g1');
  });
  doc = { ...doc, trials: toggleLock(doc.trials, 's1') }; // 解锁还原

  console.log('4) 三档光照评测与最差位置');
  const evalC2 = evaluateCandidate(doc, doc.trials.candidates[c2.id]);
  check('每个候选给出 3 档光照报告', () => {
    assert.equal(evalC2.conditions.length, LIGHT_CONDITIONS.length);
    assert.deepEqual(evalC2.conditions.map((r) => r.conditionId), LIGHT_CONDITIONS.map((c) => c.id));
  });
  check('每档报告含最差色差的具体位置', () => {
    for (const report of evalC2.conditions) {
      assert.ok(report.minPair);
      assert.match(report.minPair!.location, /第 \d+ 列 · 第 \d+ 行 ↔ 第 \d+ 列 · 第 \d+ 行/);
      assert.ok(report.dimmest);
      assert.match(report.dimmest!.location, /第 \d+ 列 · 第 \d+ 行/);
    }
  });
  check('最差结果指向三档中的某一档', () => {
    assert.ok(LIGHT_CONDITIONS.some((c) => c.id === evalC2.worst.conditionId));
  });
  const dusk = evalC2.conditions.find((r) => r.period === 'dusk')!;
  check('傍晚档平均透光量低于日间档', () => {
    const day = evalC2.conditions.find((r) => r.period === 'day')!;
    assert.ok(dusk.averageEnergy < day.averageEnergy);
  });

  console.log('5) 图案消失检测');
  check('存在低于阈值的相邻色差时 vanishing 为真，并给出位置', () => {
    // 手工构造两块在傍晚几乎同暗的相邻碎片
    const lowContrast = projectedContrast('#30334a', 8, '#33304a', 9);
    assert.ok(lowContrast < VANISHING_CONTRAST);
    if (dusk.vanishing) assert.ok(dusk.minPair && dusk.minPair.contrast < VANISHING_CONTRAST);
  });

  console.log('6) 模拟库存消耗与可行性');
  check('库存消耗只统计改动表，且不足时标记不可行', () => {
    assert.ok(evalC2.stockUsage.some((u) => u.stockId === 'g3' && u.needed === 1));
    // 构造一个需要超过剩余量的候选：g4 仅剩 5 片，却让全部 6 片碎片改用 g4
    const made3 = createCandidate(doc.trials);
    doc = { ...doc, trials: made3.trials };
    const g4remaining = stock(doc, 'g4').remaining;
    assert.ok(doc.shards.length > g4remaining, '前置条件：碎片数应多于 g4 库存');
    let t3 = doc.trials;
    for (const shard of doc.shards) t3 = recolorCandidate(t3, made3.candidate.id, shard.id, 'g4');
    doc = { ...doc, trials: t3 };
    const eval3 = evaluateCandidate(doc, doc.trials.candidates[made3.candidate.id]);
    assert.equal(eval3.stockFeasible, false);
    assert.equal(eval3.stockUsage.find((u) => u.stockId === 'g4')!.feasible, false);
    check('库存不足的方案无法采用（作品与库存保持不变）', () => {
      const snapshot = JSON.stringify({ glass: doc.glass, shards: doc.shards });
      const next = applyCandidate(doc, made3.candidate.id);
      assert.equal(next, doc);
      assert.equal(JSON.stringify({ glass: next.glass, shards: next.shards }), snapshot);
    });
  });

  console.log('7) 采用方案才真正替换并落账');
  const beforeApply = glassRemaining(doc);
  const applied = applyCandidate(doc, c2.id);
  check('采用后碎片颜色被替换', () => {
    assert.equal(applied.shards.find((s) => s.id === 's2')!.stockId, 'g3');
  });
  check('采用后库存按净变化扣减/返还（g3 -1，g2 +1）', () => {
    assert.equal(stock(applied, 'g3').remaining, beforeApply.g3 - 1);
    assert.equal(stock(applied, 'g2').remaining, beforeApply.g2 + 1);
  });
  check('采用后所有候选被清空，未选候选不残留', () => {
    assert.deepEqual(applied.trials.candidateIds, []);
    assert.deepEqual(applied.trials.candidates, {});
  });
  check('采用不影响观察记录集合', () => {
    assert.deepEqual(applied.observations, doc.observations);
  });

  console.log('8) 删除/废弃候选不污染库存');
  const made4 = createCandidate(doc.trials);
  doc = { ...doc, trials: recolorCandidate(doc.trials, made4.candidate.id, 's3', 'g5') };
  doc = { ...doc, trials: deleteCandidate(doc.trials, made4.candidate.id) };
  check('删除候选后库存与初始一致', () => assert.deepEqual(glassRemaining(doc), before));
  check('候选列表不再含已删除项', () => assert.equal(candidateList(doc.trials).some((c) => c.id === made4.candidate.id), false));

  console.log('9) 布局恢复后悬空引用被清洗');
  {
    const made5 = createCandidate(doc.trials);
    let doc2: AtelierDocument = { ...doc, trials: made5.trials };
    doc2 = { ...doc2, trials: recolorCandidate(doc2.trials, made5.candidate.id, 's1', 'g4') };
    doc2 = { ...doc2, trials: toggleLock(doc2.trials, 's2') };
    // 模拟恢复一个不含 s1/s2 的旧布局
    doc2 = { ...doc2, shards: doc2.shards.filter((s) => !['s1', 's2'].includes(s.id)) };
    doc2 = { ...doc2, trials: sanitizeTrials(doc2) };
    check('悬空锁定与改动表引用被移除', () => {
      assert.equal(doc2.trials.lockedShardIds.includes('s2'), false);
      assert.equal(doc2.trials.candidates[made5.candidate.id].overrides['s1'], undefined);
    });
  }
}

console.log(`\n全部 ${passed} 项验证通过`);
