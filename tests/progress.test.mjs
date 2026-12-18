import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateActivity,calculateLevel,summarizeLearning} from '../apps/api/src/progress.ts';
const at=(day,taskId=day,xp=50)=>({taskId,xp,verifiedAt:new Date(day)});
const now=new Date('2026-03-01T09:00:00Z');
test('level boundaries use only earned XP',()=>{
 assert.deepEqual(calculateLevel(0),{level:1,levelStartXp:0,nextLevelXp:250,xpInLevel:0,xpToNext:250,levelProgress:0});
 assert.equal(calculateLevel(249).level,1);
 assert.equal(calculateLevel(249).levelProgress,99);
 assert.equal(calculateLevel(250).level,2);
 assert.equal(calculateLevel(250).levelProgress,0);
 assert.equal(calculateLevel(625).level,3);
 assert.equal(calculateLevel(625).xpToNext,125);
});
test('UTC calendar is bounded, counts distinct active days and handles yesterday grace',()=>{
 const a=calculateActivity([
  at('2025-02-27T00:00:00Z'),at('2025-02-28T00:00:00Z'), // before the 365-day window
  at('2025-03-02T00:00:00Z'), // first visible date
  at('2026-02-26T23:59:59Z'),at('2026-02-27T03:00:00Z'),at('2026-02-27T21:00:00Z'),at('2026-02-28T23:59:59Z'),
  at('2026-03-02T00:00:00Z') // future activity is ignored
 ],now);
 assert.equal(a.days.length,365);assert.equal(a.startDate,'2025-03-02');assert.equal(a.endDate,'2026-03-01');
 assert.equal(a.currentStreak,3);assert.equal(a.longestStreak,3);
 assert.equal(a.activeDays,6);assert.equal(a.activeDaysLast365,4);assert.equal(a.verifiedLast365,5);
 assert.equal(a.todayCount,0);
 assert.equal(a.days.find(d=>d.date==='2026-02-27').count,2);
 const tomorrow=calculateActivity([at('2026-02-28T23:59:59Z')],new Date('2026-03-02T00:00:00Z'));
 assert.equal(tomorrow.currentStreak,0);assert.equal(tomorrow.longestStreak,1);
});
test('empty activity and leap day work without fabricated active cells',()=>{
 const a=calculateActivity([],now);assert.equal(a.currentStreak,0);assert.equal(a.longestStreak,0);assert.ok(a.days.every(d=>d.count===0));
 const leap=calculateActivity([at('2024-02-28T00:00:00Z'),at('2024-02-29T23:59:59Z'),at('2024-03-01T00:00:00Z')],new Date('2024-03-01T23:59:59Z'));
 assert.equal(leap.currentStreak,3);assert.equal(leap.todayCount,1);assert.equal(leap.days.length,365);
});
function enrollment(completions,phases=[{tasks:[{id:'a'}]},{tasks:[{id:'b'}]}]){
 return {id:'enrolled',project:{slug:'todo',title:'Todo App'},version:{number:1,phases},completions};
}
test('only pinned version completions count once and project badges require every nonempty phase',()=>{
 const a=at('2026-02-27T10:00:00Z','a'),b=at('2026-02-28T10:00:00Z','b'),foreign=at('2026-02-28T10:00:00Z','other-version',999);
 const partial=summarizeLearning([enrollment([a,a,foreign])],1,now);
 assert.equal(partial.xp,50);assert.equal(partial.verifiedTasks,1);assert.equal(partial.completedProjects,0);
 assert.equal(partial.achievements.find(x=>x.id==='first-step').unlocked,true);
 assert.equal(partial.achievements.find(x=>x.id==='project-first').unlocked,false);
 assert.equal(partial.projects[0].totalTasks,2);
 const full=summarizeLearning([enrollment([a,b])],2,now);
 assert.equal(full.xp,100);assert.equal(full.credits,2);assert.equal(full.completedProjects,1);
 assert.equal(full.projectBadges[0].version,1);assert.equal(full.projectBadges[0].earnedAt,b.verifiedAt.toISOString());
 assert.equal(full.achievements.find(x=>x.id==='project-first').unlocked,true);
 assert.equal(summarizeLearning([enrollment([a,b],[{tasks:[{id:'a'},{id:'b'}]},{tasks:[]}])],2,now).completedProjects,0);
 const empty=summarizeLearning([enrollment([],[])],0,now);assert.equal(empty.completedProjects,0);assert.ok(empty.achievements.every(a=>!a.unlocked));
});
