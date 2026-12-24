import test from 'node:test';
import assert from 'node:assert/strict';
import {dailySet,quizStreak} from '../apps/api/src/daily.ts';
import {resolveLab} from '../apps/api/src/lab-template.ts';

test('daily quiz rolls over at midnight India time, with distinct questions',()=>{
 const before=dailySet(new Date('2026-12-20T18:29:59.999Z'));
 const after=dailySet(new Date('2026-12-20T18:30:00.000Z'));
 assert.equal(before.day,'2026-12-20');
 assert.equal(after.day,'2026-12-21');
 assert.notDeepEqual(before.questions,after.questions);
 assert.deepEqual(after,dailySet(new Date('2026-12-21T18:29:59Z')));
 assert.equal(new Set(after.questions.map(q=>q[0])).size,3);
});
test('imported keys use existing checks and leave original checkpoints alone',()=>{
 assert.deepEqual(resolveLab('habit-counter','react-starter-logic-1'),{slug:'react-starter',key:'logic-1'});
 assert.deepEqual(resolveLab('portfolio','portfolio-1'),{slug:'portfolio',key:'portfolio-1'});
});

test('quiz streak counts contiguous successful IST days independently of check-ins',()=>{
 const keys=['daily:quiz:2026-12-17','daily:quiz:2026-12-18','daily:quiz:2026-12-19',
 'daily:quiz:2026-12-22','daily:quiz:2026-12-23','daily:quiz:2026-12-23',
 'daily:checkin:2026-12-24','daily:quiz:2026-12-25','project:done'];
 const streak=quizStreak(keys,'2026-12-24');
 assert.equal(streak.current,2);assert.equal(streak.longest,3);
 assert.deepEqual(streak.days.map(d=>d.done),[true,true,false,false,true,true,false]);
 assert.equal(quizStreak(keys,'2026-12-25').current,1);
 assert.equal(quizStreak(keys.slice(0,5),'2026-12-25').current,0);
 assert.equal(quizStreak([], '2026-12-24').longest,0);
 assert.equal(quizStreak([...keys,'daily:quiz:2026-12-24'],'2026-12-24').current,3);
});
