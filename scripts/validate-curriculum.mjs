// Offline preflight for local generators. No account, database or API connection.
import { readFile } from 'node:fs/promises';
import { curriculumSchema, formatIssue, validatePlan } from '../apps/api/src/curriculum.ts';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('Pass one or more project JSON paths.');
  process.exitCode = 2;
}
const slugs = new Set();
for (const file of files) {
  try {
    const raw = await readFile(file);
    if (raw.length > 255 * 1024) throw Error('Maximum size is 255 KB.');
    const result = curriculumSchema.safeParse(JSON.parse(raw.toString('utf8').replace(/^\uFEFF/, '')));
    if (!result.success) throw Error(formatIssue(result.error));
    const { slug, phases } = result.data;
    const errors = validatePlan(result.data);
    if (slugs.has(slug)) errors.push('Duplicate slug in batch.');
    if (errors.length) throw Error(errors.join(' '));
    slugs.add(slug);
    console.log(JSON.stringify({ file, valid: true, slug, phases: phases.length }));
  } catch (e) {
    process.exitCode = 1;
    console.log(JSON.stringify({ file, valid: false, error: e.message }));
  }
}
