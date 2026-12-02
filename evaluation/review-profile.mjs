import { readFileSync } from 'node:fs';
const catalog = JSON.parse(readFileSync(new URL('./review-catalog.json', import.meta.url), 'utf8'));
export function getReviewProfile(medium) {
  const profile = catalog.profiles.find(p => p.media.includes(medium));
  if (!profile) throw new Error('UNKNOWN_MEDIUM: ' + medium);
  return structuredClone({ id: profile.id, version: catalog.version, source: catalog.source,
    aspects: [...catalog.common.aspects, ...profile.aspects],
    conditions: [...catalog.common.conditions, ...profile.conditions], calibration: catalog.calibration });
}
export function formatReviewProfile(profile) {
  const rows = ['# 本任务具体检查表 ' + profile.id + ' v' + profile.version,
    '这是可扩展检查目录，不是固定评分维度。逐项判定适用；不适用写对象与原因。不得只写“边界场景/细节已考虑”。'];
  for (const aspect of profile.aspects) rows.push('## ' + aspect.id + ' · ' + aspect.title, ...aspect.questions.map(q => '- ' + q));
  rows.push('## 内容变化与使用条件：逐项选定输入、被检查对象和失效信号');
  for (const condition of profile.conditions) rows.push('- ' + condition.id + ' · ' + condition.title + '：' + condition.examples.join('；'));
  rows.push('## 评分校准', ...profile.calibration.map(rule => '- ' + rule));
  return rows.join('\n');
}
