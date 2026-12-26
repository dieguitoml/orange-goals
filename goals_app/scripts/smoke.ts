/** End-to-end smoke run against an in-memory IndexedDB: npm run smoke */
import 'fake-indexeddb/auto';
import { addDays, backend, today } from '../src';

console.log('init:', await backend.initializeApp());
const startDate = addDays(today(), -100);
const run = await backend.createGoal({ kind: 'numeric', areaId: 'area_health', title: 'Run 500 km', unit: 'km', targetValue: 500, aggregation: 'sum', startDate });
const save = await backend.createGoal({ kind: 'numeric', areaId: 'area_money', title: 'Save €5k', unit: '€', targetValue: 5000, aggregation: 'latest', startDate });
const spanish = await backend.createGoal({
  kind: 'milestone',
  areaId: 'area_learning',
  title: 'Learn Spanish B2',
  milestones: [{ title: 'Finish B1' }, { title: 'Mock exam', dueDate: addDays(today(), 10) }],
});
await backend.logProgress(run.id, { value: 12, date: addDays(today(), -7) });
await backend.logProgress(run.id, { value: 8.5 });
await backend.logProgress(save.id, { value: 3200 });
if (spanish.kind === 'milestone') await backend.toggleMilestone(spanish.id, spanish.milestones[0]!.id);

const d = await backend.getDashboard();
console.log(`\n${d.date}: ${d.overallPercent.toFixed(1)}% over ${d.goalCount} goals`);
for (const { area, goals } of d.areas) {
  for (const { goal, progress: p } of goals) {
    console.log(`  ${area.emoji} ${goal.title}: ${p.percent.toFixed(1)}% (expected ${p.expectedPercent.toFixed(1)}%) ${p.pace}, finish ${p.projectedFinish ?? '-'}`);
  }
}
console.log('upcoming:', d.upcomingMilestones.map((u) => `${u.milestone.title} in ${u.daysUntil} days`));
console.log('activity:', d.recentActivity.length);
const backup = await backend.exportData();
console.log('restore:', await backend.importData(JSON.stringify(backup), { mode: 'replace' }));
