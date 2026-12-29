import ts from 'typescript';
import { getQuickJS } from 'quickjs-emscripten';
import { isDeepStrictEqual } from 'node:util';
import { ruleSchema, type Rule } from './curriculum.ts';

type Feature = Extract<Rule, { type: 'FUNCTION_TEST' }>;
type View = Extract<Rule, { type: 'JSX_CHECK' }>;
function parseFile(name: string, source: string, kind: ts.ScriptKind) {
  const tree = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, kind);
  if ((tree as ts.SourceFile & { parseDiagnostics?: unknown[] }).parseDiagnostics?.length)
    throw Error('Syntax error');
  return tree;
}
function checkView(app: string, view: View, names: string[]) {
  const tree = parseFile(view.file, app, view.file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.JSX);
  const imports = new Set<string>(),
    tags = new Set<string>(),
    events = new Set<string>(),
    calls = new Set<string>();
  let component: ts.Node | undefined;
  for (const n of tree.statements) {
    if (
      ts.isImportDeclaration(n) &&
      ts.isStringLiteral(n.moduleSpecifier) &&
      /^\.\/logic(\.js)?$/.test(n.moduleSpecifier.text)
    ) {
      const bindings = n.importClause?.namedBindings;
      if (!n.importClause?.isTypeOnly && bindings && ts.isNamedImports(bindings))
        for (const b of bindings.elements) if (!b.isTypeOnly && !b.propertyName) imports.add(b.name.text);
    }
    if (ts.isFunctionDeclaration(n) && n.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword))
      component = n.body;
    if (ts.isExportAssignment(n) && !n.isExportEquals) {
      const expr = n.expression;
      if (ts.isArrowFunction(expr) || ts.isFunctionExpression(expr)) component = expr.body;
      if (ts.isIdentifier(expr))
        for (const item of tree.statements) {
          if (ts.isFunctionDeclaration(item) && item.name?.text === expr.text) component = item.body;
          if (ts.isVariableStatement(item))
            for (const d of item.declarationList.declarations)
              if (
                ts.isIdentifier(d.name) &&
                d.name.text === expr.text &&
                d.initializer &&
                (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))
              )
                component = d.initializer.body;
        }
    }
  }
  if (!component) return 'Default-export a React function component in ' + view.file + '.';
  function visit(n: ts.Node) {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) tags.add(n.tagName.getText(tree));
    if (ts.isJsxAttribute(n) && n.initializer && ts.isJsxExpression(n.initializer)) {
      const e = n.initializer.expression;
      if (
        e &&
        (ts.isArrowFunction(e) ||
          ts.isFunctionExpression(e) ||
          (ts.isIdentifier(e) && e.text !== 'undefined') ||
          ts.isPropertyAccessExpression(e))
      )
        events.add(n.name.getText(tree));
    }
    if (ts.isCallExpression(n)) calls.add(n.expression.getText(tree));
    ts.forEachChild(n, visit);
  }
  visit(component);
  const missing = [
    ...view.tags.filter((t) => !tags.has(t)),
    ...view.events.filter((e) => !events.has(e)),
    ...names.filter((n) => !calls.has(n) || !imports.has(n)),
  ];
  if (!calls.has('useState') && !calls.has('React.useState')) missing.push('useState');
  return missing.length
    ? 'Check the default component, named imports from ./logic.js and usage of ' + missing.join(', ') + '.'
    : null;
}

// Run only student function declarations, in fresh bounded WASM contexts.
// Expected results and the comparison stay in the host. No imports, host callbacks or DOM.
async function checkFunctions(source: string, features: Feature[]) {
  if (!source || source.length > 24000) return 'Commit src/logic.js (up to 24,000 characters).';
  const mod = parseFile('logic.js', source, ts.ScriptKind.JS);
  const names = new Set<string>(),
    parts: string[] = [];
  for (const s of mod.statements) {
    if (
      !ts.isFunctionDeclaration(s) ||
      !s.name ||
      !s.body ||
      s.asteriskToken ||
      s.modifiers?.some((m) => m.kind !== ts.SyntaxKind.ExportKeyword)
    )
      return 'Use only plain function declarations in src/logic.js. Export required functions by name.';
    if (s.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) names.add(s.name.text);
    parts.push(s.getText(mod).replace(/^export\s+/, ''));
  }
  const js = parts.join('\n');
  const Q = await getQuickJS();
  const deadline = Date.now() + 350;
  for (const feature of features) {
    if (!names.has(feature.function)) return 'Missing named export ' + feature.function + ' in src/logic.js.';
    for (const c of feature.cases) {
      if (Date.now() >= deadline) return 'Verification time limit exceeded. Simplify your functions.';
      const vm = Q.newContext();
      try {
        vm.runtime.setMemoryLimit(8 * 1024 * 1024);
        vm.runtime.setMaxStackSize(256 * 1024);
        const cutoff = Math.min(deadline, Date.now() + 60);
        vm.runtime.setInterruptHandler(() => Date.now() > cutoff);
        const args = JSON.stringify(JSON.stringify(c.input));
        const result = vm.evalCode(
          '(()=>{"use strict";return JSON.stringify((()=>{' +
            js +
            '\nreturn ' +
            feature.function +
            ';})()(...JSON.parse(' +
            args +
            ')));})()',
        );
        const fail = 'Check ' + feature.function + ' for incorrect output, input edge cases or a timeout.';
        if (result.error) {
          result.error.dispose();
          return fail;
        }
        try {
          if (vm.typeof(result.value) !== 'string') return fail;
          const output = vm.getString(result.value);
          if (output.length > 8192 || !isDeepStrictEqual(JSON.parse(output), c.expected)) return fail;
        } finally {
          result.value.dispose();
        }
      } finally {
        vm.dispose();
      }
    }
  }
  return null;
}

export async function checkJsonRules(raw: unknown[], source: string, app: string, appPath: string) {
  try {
    const rules = raw.map((r) => ruleSchema.parse(r));
    if (
      !rules.length ||
      rules[0].type !== 'REACT_SETUP' ||
      rules.slice(1).some((r) => r.type === 'REACT_SETUP')
    )
      return 'Invalid verification plan.';
    if (rules.length === 1) return null;
    const features = rules.filter((r): r is Feature => r.type === 'FUNCTION_TEST');
    const view = rules.find((r): r is View => r.type === 'JSX_CHECK');
    if (!features.length || (view && rules.at(-1) !== view)) return 'Incomplete verification plan.';
    const problem = await checkFunctions(source, features);
    if (problem || !view) return problem;
    if (view.file !== appPath) return 'Use ' + view.file + ' for the interface.';
    return checkView(
      app,
      view,
      features.map((f) => f.function),
    );
  } catch {
    return 'Could not verify the files. Check JS and JSX syntax and the task requirements.';
  }
}
