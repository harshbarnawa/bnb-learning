import test from 'node:test';
import assert from 'node:assert/strict';
import {dailySet} from '../apps/api/src/daily.ts';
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
