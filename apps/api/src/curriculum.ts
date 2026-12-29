import { z } from 'zod';
import { isDeepStrictEqual } from 'node:util';

const label = (max: number, min = 1) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .regex(/^[^\x00-\x08\x0b\x0c\x0e-\x1f\x7f]*$/);
const slug = z
  .string()
  .min(2)
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const name = z
  .string()
  .max(64)
  .regex(/^[a-zA-Z_][a-zA-Z_0-9]*$/);
const guideSchema = z.strictObject({
  overview: label(550, 15),
  outcome: label(400, 10),
  prerequisites: label(300, 3),
  skills: z.array(label(30)).min(1).max(8),
});
const sample = z.strictObject({ input: z.array(z.json()).max(8), expected: z.json() });
export const ruleSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('REACT_SETUP') }),
  z.strictObject({
    type: z.literal('FUNCTION_TEST'),
    file: z.literal('src/logic.js'),
    function: name,
    cases: z.array(sample).min(3).max(12),
  }),
  z.strictObject({
    type: z.literal('JSX_CHECK'),
    file: z.enum(['src/App.jsx', 'src/App.tsx']),
    tags: z
      .array(
        z
          .string()
          .max(32)
          .regex(/^[a-z][a-z0-9]*$/),
      )
      .min(2)
      .max(16),
    events: z
      .array(
        z.enum([
          'onSubmit',
          'onChange',
          'onClick',
          'onInput',
          'onTimeUpdate',
          'onPlay',
          'onPause',
          'onEnded',
          'onKeyDown',
          'onDrop',
        ]),
      )
      .min(1)
      .max(8),
  }),
]);
export type Rule = z.infer<typeof ruleSchema>;
export const taskSchema = z.strictObject({
  logicalKey: slug,
  title: label(120, 2),
  instructions: label(12000, 20),
  xp: z.number().int().min(0).max(500),
  verification: ruleSchema,
});
export const draftSchema = z.strictObject({
  difficulty: z.enum(['BASIC', 'INTERMEDIATE', 'ADVANCED']),
  accessTier: z.enum(['FREE', 'PLUS', 'PRO']),
  guide: guideSchema,
  phases: z
    .array(z.strictObject({ title: label(100, 2), tasks: z.array(taskSchema).min(1).max(25) }))
    .min(3)
    .max(25),
});
export const curriculumSchema = draftSchema.extend({
  schemaVersion: z.literal(2),
  module: z.strictObject({ slug, title: label(100, 2) }),
  slug,
  title: label(120, 2),
});
export function formatIssue(error: z.ZodError) {
  const e = error.issues[0];
  return (e.path.join('.') || 'Project') + ' — ' + e.message;
}
export function validatePlan(data: z.infer<typeof draftSchema>) {
  const errors: string[] = [],
    keys = new Set<string>(),
    names = new Set<string>();
  let cases = 0;
  const end = data.phases.length - 1;
  if (data.phases[0].tasks.length !== 1 || data.phases[end].tasks.length !== 1)
    errors.push('Give setup and the final interface their own single-task phases.');
  for (const [i, p] of data.phases.entries())
    for (const [j, t] of p.tasks.entries()) {
      const at = 'Phase ' + (i + 1) + ', task ' + (j + 1) + ' — ';
      if (keys.has(t.logicalKey)) errors.push(at + 'use a unique task key.');
      keys.add(t.logicalKey);
      const rule = t.verification;
      const expected = i === 0 ? 'REACT_SETUP' : i === end ? 'JSX_CHECK' : 'FUNCTION_TEST';
      if (rule.type !== expected) errors.push(at + 'expected ' + expected + '.');
      if (rule.type === 'REACT_SETUP' && t.xp !== 0)
        errors.push(at + 'setup has 0 XP. Award points for working features.');
      if (rule.type === 'JSX_CHECK' && new Set(rule.tags).size < 2)
        errors.push(at + 'use at least two different JSX tags.');
      if (rule.type !== 'FUNCTION_TEST') continue;
      cases += rule.cases.length;
      if (!t.xp) errors.push(at + 'assign positive XP to a tested function.');
      if (
        names.has(rule.function) ||
        /^(?:arguments|eval|await|yield|break|case|catch|class|const|continue|debugger|default|delete|do|else|enum|export|extends|false|finally|for|function|if|implements|import|in|instanceof|interface|let|new|null|package|private|protected|public|return|static|super|switch|this|throw|true|try|typeof|var|void|while|with)$/.test(
          rule.function,
        )
      )
        errors.push(at + 'use a unique, valid function name.');
      names.add(rule.function);
      if (!t.instructions.includes(rule.function + '('))
        errors.push(at + 'include ' + rule.function + '(...) in the instructions.');
      if (rule.cases.every((c) => isDeepStrictEqual(c.expected, rule.cases[0].expected)))
        errors.push(at + 'include at least two different expected results.');
      for (const [n, c] of rule.cases.entries()) {
        if (
          !c.input.length ||
          c.input.length !== rule.cases[0].input.length ||
          JSON.stringify(c).length > 4096
        )
          errors.push(at + 'use small cases with a consistent, nonzero argument count.');
        if (rule.cases.slice(0, n).some((o) => isDeepStrictEqual(c.input, o.input)))
          errors.push(at + 'case ' + (n + 1) + ' repeats an input.');
      }
    }
  if (cases > 120) errors.push('Use at most 120 test cases per project.');
  return errors;
}
