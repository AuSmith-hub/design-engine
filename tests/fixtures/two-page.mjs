import { getReviewProfile } from '../../evaluation/review-profile.mjs';
export function fixture() {
  const task = {
    id: 'two-page-engine-fixture', purpose: '验证评估、修改与回归规则', audience: '开发者', medium: 'web',
    finalFormat: 'design-json', requirements: [{ id: 'message', text: '保留结论和依据', status: 'confirmed', origin: 'engineering-fixture' }],
    unknowns: ['真实任务媒介、视觉模型与画板实现尚未确定'], authorizations: []
  };
  const dimensions = [
    { id: 'integrity', label: '信息完整', weight: 0.3 },
    { id: 'hierarchy', label: '整体主次', weight: 0.4 },
    { id: 'legibility', label: '文字可读', weight: 0.3 }
  ].map(d => ({ ...d, min: 1, max: 5, threshold: 3, sourceId: 'fixture-rubric', anchors: [
    { score: 1, observation: '关键内容缺失或主次无法辨认' },
    { score: 3, observation: '目标对象可辨认，必要信息保留' },
    { score: 5, observation: '清楚支持本例的阅读目标，仍需真实校准' }
  ] }));
  const scenarios = [
    { id: 'normal', kind: 'baseline', scope: 'promised', question: '正常内容是否成立', conditions: { titleLength: 12 } },
    { id: 'long-title', kind: 'boundary', scope: 'promised', question: '长标题是否遮挡正文', conditions: { titleLength: 48 } },
    { id: 'density-extreme', kind: 'extreme', scope: 'probe', question: '信息密度何时失效', conditions: { contentMultiplier: 3 } }
  ];
  const checks = [];
  for (const phase of ['preview', 'final']) for (const scenario of scenarios) {
    for (const d of dimensions) for (const target of d.id === 'legibility' ? ['title-a', 'title-b'] : ['work']) {
      checks.push({ id: [phase, scenario.id, d.id, target].join(':'), dimensionId: d.id, scenarioId: scenario.id,
        targetIds: [target], phase, method: d.id === 'integrity' ? 'content' : 'visual',
        requirementIds: d.id === 'integrity' ? ['message'] : [],
        criterion: { aspectId: { integrity: 'semantic-truth', hierarchy: 'hierarchy', legibility: 'typography' }[d.id],
          question: '合成夹具在' + scenario.id + '条件下验证' + d.label + '检查的记录与回归',
          inspect: [target + '对象属性及依赖指纹'], expected: '人工合成分值按任务量表保留，检查身份和版本准确',
          failure: '记录缺失、失败分被抬高、局部变化后旧证据仍被复用；不作实际视觉判定' } });
    }
  }
  const profile = getReviewProfile(task.medium);
  const review = { profileId: profile.id, profileVersion: profile.version,
    coverage: profile.aspects.map(a => {
      const matching = checks.filter(c => c.criterion.aspectId === a.id);
      return matching.length ? { aspectId: a.id, status: 'applicable', checkIds: matching.map(c => c.id) }
        : { aspectId: a.id, status: 'not-applicable', reason: '本例是状态机合成夹具，未渲染或模拟' + a.title + '；真实设计任务须另建对应检查，不据此作交付判断' };
    }),
    conditions: profile.conditions.map(c => ['content-length', 'quantity-distribution'].includes(c.id)
      ? { conditionId: c.id, status: 'applicable', scenarioIds: c.id === 'content-length' ? ['normal', 'long-title'] : ['density-extreme'] }
      : { conditionId: c.id, status: 'not-applicable', reason: '本合成夹具没有' + c.title + '的真实输入或渲染；仅验证长标题和密度的流程记录' })
  };
  const plan = { id: 'two-page-plan', version: 2, review, sources: [{ id: 'fixture-rubric', type: 'engineering-fixture', version: '1', reference: 'tests/fixtures/two-page.mjs' }],
    dimensions, scenarios, checks, exclusions: [{ aspect: '交互与真实导出', reason: '本夹具只验证流程内核，不构成最终设计实验' }],
    exploration: { question: '局部标题增强是否损害整体主次', variable: 'title-a.fontSize', invariant: '内容和页面尺寸', risks: ['正文空间减少', '整体主次退步'] }
  };
  const node = (id, parentId, kind, props, dependsOn = []) => ({ id, parentId, kind, props, dependsOn });
  const artifact = { dependencyCompleteness: 'known', nodes: [
    node('work', null, 'work', { title: '两页关联画面', format: 'design-json' }),
    node('font', null, 'resource', { family: 'system-ui' }),
    node('page-a', 'work', 'page', { width: 960, height: 540 }),
    node('page-b', 'work', 'page', { width: 960, height: 540 }),
    node('title-a', 'page-a', 'text', { text: '先验证流程约束', fontSize: 40 }, ['font']),
    node('body-a', 'page-a', 'text', { text: '局部改善需要整体回归', fontSize: 24 }, ['font']),
    node('title-b', 'page-b', 'text', { text: '再接入真实渲染', fontSize: 40 }, ['font']),
    node('body-b', 'page-b', 'text', { text: '模拟分数不能证明审美提升', fontSize: 24 }, ['font'])
  ] };
  return { task, plan, artifact };
}
export function change(run, overrides = {}) {
  return { id: 'change-' + (run.changes.length + 1), baseVersion: run.currentVersion, actor: 'ai',
    changes: [{ objectId: 'title-a', property: 'fontSize', value: 44 }],
    rationale: '增加标题识别度，复查整体主次', targetDimensions: ['legibility'], risks: ['hierarchy'], feedbackIds: [], ...overrides };
}
export function observation(run, check, score = 4) {
  return { id: 'e-' + (run.evidence.length + 1), versionId: run.currentVersion, planDigest: run.planDigest,
    checkId: check.id, score, assessment: {
      location: check.targetIds.join(', ') + ' / ' + check.scenarioId,
      impact: '合成的' + check.dimensionId + '结果用于验证检查通过、失败和回归门槛，不代表真实效果',
      anchorReason: '直接使用测试指定分值' + score + '，验证低分也原样保留；没有模型审美判断',
      recommendation: '核对状态机结果并为真实评审接入渲染与观察',
      counterEvidence: '只有合成输入，不具有现实视觉反证；不能以这条记录推断作品质量'
    }, observation: '合成评分，仅用于验证状态流转', uncertainty: '未接入真实渲染和模型',
    provenance: { kind: 'fixture', actor: 'test-fixture', reference: 'tests/fixtures/two-page.mjs' },
    format: check.phase === 'final' ? 'design-json' : 'preview', evidenceRefs: ['fixture://two-page/' + check.id] };
}
