// Optional local diagnostic for a Vite React app. No files are uploaded or changed.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const load = createRequire(resolve('package.json'));
function check(ok, label) {
  console.log((ok ? 'PASS  ' : 'FAIL  ') + label);
  if (!ok) process.exitCode = 1;
}
const port = Number(process.argv[2] || 5173);
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw Error('Use a local port from 1024 to 65535.');
let manifest;
try {
  manifest = JSON.parse(readFileSync('package.json', 'utf8'));
} catch {
  console.error('Run this command in the project folder containing package.json.');
  process.exit(1);
}
check(
  existsSync('index.html') &&
    ['jsx', 'tsx'].some((ext) => existsSync('src/App.' + ext)) &&
    !!manifest.scripts?.dev,
  'React starter structure',
);
check(existsSync('package-lock.json'), 'npm lockfile');
const required = new Set([
  'react',
  'react-dom',
  'vite',
  ...Object.keys(manifest.dependencies || {}),
  ...Object.keys(manifest.devDependencies || {}),
]);
const missing = [...required].filter(
  (name) =>
    !load.resolve
      .paths(name)
      ?.some((dir) => dir === resolve('node_modules') && existsSync(resolve(dir, name, 'package.json'))),
);
check(
  !missing.length,
  missing.length ? 'Missing local packages: ' + missing.join(', ') : 'Direct dependency folders found',
);
let served = false;
for (const host of ['127.0.0.1', '[::1]']) {
  try {
    const response = await fetch('http://' + host + ':' + port + '/', {
      redirect: 'error',
      signal: AbortSignal.timeout(2500),
    });
    const html = await response.text();
    served =
      response.ok &&
      response.headers.get('content-type')?.includes('text/html') &&
      html.includes('/@vite/client') &&
      html.includes('<script');
    if (served) break;
  } catch {
    continue;
  }
}
check(served, 'Vite HTML response on port ' + port);
console.log('Local diagnostics only. This does not verify app behavior, award XP or submit your project.');
