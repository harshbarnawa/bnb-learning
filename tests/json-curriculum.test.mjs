import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { parseImport } from '../apps/api/src/cms.ts';
import { curriculumSchema } from '../apps/api/src/curriculum.ts';
import { checkJsonRules } from '../apps/api/src/json-check.ts';

const fixture = (name) =>
  JSON.parse(readFileSync(new URL('../apps/web/public/' + name + '.json', import.meta.url), 'utf8'));
test('both examples match the production importer and the downloadable schema is current', () => {
  for (const name of ['project-template', 'streaming-template']) {
    const input = fixture(name);
    const { validation, draft } = parseImport(input);
    assert.deepEqual(validation.blockers, []);
    assert.equal(draft.phases[0].tasks[0].eligible, false);
    assert.ok(draft.phases.every((p) => p.tasks.every((t) => t.checker === 'JSON_CHECK')));
  }
  assert.deepEqual(
    fixture('curriculum.schema'),
    z.toJSONSchema(curriculumSchema, { target: 'draft-7', reused: 'ref' }),
  );
});
test('import blocks unknown checks, unsafe paths, repeated cases, missing features and setup XP', () => {
  for (const mutate of [
    (t) => (t.verification.file = '../logic.js'),
    (t) => (t.verification.command = 'run'),
    (t) => (t.eligible = true),
    (t) => (t.verification.type = 'SHELL'),
    (t) => (t.verification.cases = []),
  ]) {
    const input = fixture('project-template');
    mutate(input.phases[1].tasks[0]);
    assert.throws(() => parseImport(input), { code: 'INVALID_CURRICULUM' });
  }
  for (const mutate of [
    (p) => (p[0].tasks[0].xp = 1),
    (p) => p[1].tasks[0].verification.cases.fill({ input: [1], expected: false }),
    (p) => p.pop(),
    (p) => (p[2].tasks[0].logicalKey = p[1].tasks[0].logicalKey),
  ]) {
    const input = fixture('streaming-template');
    mutate(input.phases);
    assert.equal(parseImport(input).validation.valid, false);
  }
});

const setup = { type: 'REACT_SETUP' };
const feature = {
  type: 'FUNCTION_TEST',
  file: 'src/logic.js',
  function: 'double',
  cases: [1, 3, 0].map((x) => ({ input: [x], expected: x * 2 })),
};
const view = { type: 'JSX_CHECK', file: 'src/App.jsx', tags: ['main', 'button'], events: ['onClick'] };
const logic = 'export function double(n){return n*2}';
const app = `import {useState} from 'react';
import {double} from './logic.js';
export default function App(){
 const [n,set]=useState(3);
 return <main><button onClick={()=>set(double(n))}>{n}</button></main>
}`;
test('final verification reruns the previous feature and requires actual JSX and calls', async () => {
  const check = (src, ui) => checkJsonRules([setup, feature, view], src, ui, view.file);
  assert.equal(await check(logic, app), null);
  for (const source of [
    '',
    'export function double(){return 2}',
    'export function double(){while(true){}}',
    'import x from "fs";' + logic,
    'export function double(){return process.env}',
  ]) {
    assert.ok(await check(source, app));
  }
  for (const ui of [
    '// ' + app.replaceAll('\n', ' '),
    app.replace('onClick', 'title'),
    app.replace('double(n)', 'n*2'),
    app.replace('logic.js', 'other.js'),
    app.replace('button', 'span'),
  ]) {
    assert.ok(await check(logic, ui));
  }
  assert.ok(await checkJsonRules([setup, view], logic, app, view.file));
  assert.equal(await check(logic, app), null);
});
