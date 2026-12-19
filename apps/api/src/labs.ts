import { parse, type DefaultTreeAdapterMap } from "parse5";
import postcss from "postcss";
import { getQuickJS } from "quickjs-emscripten";
import ts from "typescript";
import { labs, portfolio } from "../../../packages/contracts/src/labs.ts";
type Node = DefaultTreeAdapterMap["node"];
type El = DefaultTreeAdapterMap["element"];
function all(root: Node, tag: string) {
  const found: El[] = [],
    stack: Node[] = [root];
  while (stack.length) {
    const n = stack.pop()!;
    if ("tagName" in n && n.tagName === tag) found.push(n);
    if (
      "childNodes" in n &&
      !["script", "style", "template"].includes(n.nodeName)
    )
      stack.push(...n.childNodes);
  }
  return found;
}
const attr = (e: El, key: string) =>
  e.attrs.find((a) => a.name === key)?.value ?? "";
function content(e: Node) {
  const stack = [e];
  let text = "";
  while (stack.length) {
    const n = stack.pop()!;
    if (n.nodeName === "#text" && "value" in n) text += n.value;
    if ("childNodes" in n && !["script", "style"].includes(n.nodeName))
      stack.push(...n.childNodes);
  }
  return text.trim();
}
export function portfolioCheck(html: string, css: string, step: number) {
  if (!Number.isInteger(step) || step < 1 || step > 5)
    return "Unknown portfolio step.";
  const doc = parse(html);
  let body = false,
    grid = false,
    cols = false,
    mobile = false;
  try {
    const root = postcss.parse(css);
    root.walkRules((r) => {
      const selectors = r.selectors;
      r.walkDecls((d) => {
        if (d.parent !== r || !d.value.trim()) return;
        if (selectors.includes("body") && d.prop === "font-family") body = true;
        if (!selectors.includes("#projects")) return;
        if (d.prop === "display" && d.value === "grid") grid = true;
        if (d.prop === "grid-template-columns") {
          if (r.parent?.type === "root" && d.value !== "1fr") cols = true;
          if (
            r.parent?.type === "atrule" &&
            r.parent.name === "media" &&
            /max-width\s*:/.test(r.parent.params) &&
            d.value === "1fr"
          )
            mobile = true;
        }
      });
    });
  } catch {
    return "Fix the syntax in style.css.";
  }
  const sections = all(doc, "main").flatMap((m) => all(m, "section"));
  const about = sections.find((e) => attr(e, "id") === "about"),
    projects = sections.find((e) => attr(e, "id") === "projects");
  const checks = [
    doc.childNodes.some((n) => n.nodeName === "#documentType") &&
      all(doc, "title").some(content) &&
      all(doc, "meta").some(
        (e) =>
          attr(e, "name") === "viewport" &&
          /width\s*=\s*device-width/.test(attr(e, "content")),
      ) &&
      all(doc, "link").some(
        (e) =>
          attr(e, "rel") === "stylesheet" &&
          /^(\.\/)?style\.css$/.test(attr(e, "href")),
      ) &&
      body,
    all(doc, "header").some((e) => all(e, "h1").some(content)) &&
      about &&
      all(about, "h2").some(content) &&
      all(about, "p").some((p) => content(p).length >= 30),
    projects &&
      all(projects, "article").filter(
        (e) =>
          all(e, "h3").some(content) &&
          all(e, "p").some(content) &&
          all(e, "a").some((a) => /^https:\/\/[^/\s]+/.test(attr(a, "href"))),
      ).length >= 2,
    grid && cols && mobile,
    all(doc, "nav").some((n) =>
      ["about", "projects", "contact"].every((id) =>
        all(n, "a").some((a) => attr(a, "href") === "#" + id),
      ),
    ) &&
      all(doc, "footer").some(
        (e) =>
          attr(e, "id") === "contact" &&
          all(e, "a").some((a) =>
            /^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(attr(a, "href")),
          ),
      ),
  ];
  const i = checks.slice(0, step).findIndex((x) => !x);
  return i < 0 ? null : "Check " + (i + 1) + ": " + portfolio[i][1];
}
// Only pure functions in a fresh, bounded WebAssembly VM. No host callbacks, filesystem or network.
export async function codeCheck(
  slug: string,
  key: string,
  source: string,
  app: string,
) {
  const lab = labs.find((l) => l.slug === slug);
  const count =
    key === "interface"
      ? lab?.features.length
      : Number(/^logic-(\d+)$/.exec(key)?.[1]);
  if (!lab || !count || count > lab.features.length) return "Unknown lab step.";
  if (source.length > 16000)
    return "Keep src/logic.js below 16,000 characters.";
  const features = lab.features.slice(0, count);
  const names = features.map((f) => f.signature.split("(")[0]);
  try {
    const mod = ts.createSourceFile(
      "logic.js",
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.JS,
    );
    const functions = mod.statements.filter(ts.isFunctionDeclaration);
    if (
      functions.length !== mod.statements.length ||
      names.some(
        (name) =>
          !functions.some(
            (f) =>
              f.name?.text === name &&
              f.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword),
          ),
      )
    )
      return (
        "Use named export function declarations only in src/logic.js. Required: " +
        names.join(", ")
      );
    const js = functions
      .map((f) => f.getText(mod).replace(/^export\s+/, ""))
      .join("\n");
    const Q = await getQuickJS(),
      vm = Q.newContext();
    try {
      vm.runtime.setMemoryLimit(8 * 1024 * 1024);
      vm.runtime.setMaxStackSize(256 * 1024);
      const deadline = Date.now() + 120;
      vm.runtime.setInterruptHandler(() => Date.now() > deadline);
      for (const [i, f] of features.entries()) {
        for (const [args, expected] of f.cases) {
          const result = vm.evalCode(
            '(()=>{"use strict";const stringify=JSON.stringify;' +
              js +
              "\nreturn stringify(" +
              names[i] +
              "(..." +
              JSON.stringify(args) +
              "));})()",
          );
          if (result.error) {
            result.error.dispose();
            return "Check syntax, runtime or time limit in " + f.signature;
          }
          try {
            if (
              vm.typeof(result.value) !== "string" ||
              vm.getString(result.value) !== JSON.stringify(expected)
            )
              return (
                "Check " +
                f.signature +
                " with " +
                JSON.stringify(args).slice(0, 110) +
                ". Expected " +
                JSON.stringify(expected).slice(0, 100)
              );
          } finally {
            result.value.dispose();
          }
        }
      }
    } finally {
      vm.dispose();
    }
    if (key === "interface") {
      const tree = ts.createSourceFile(
        "App.tsx",
        app,
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TSX,
      );
      const tags = new Set<string>(),
        calls = new Set<string>(),
        imports = new Set<string>();
      let wired = false;
      function visit(n: ts.Node) {
        if (
          ts.isImportDeclaration(n) &&
          ts.isStringLiteral(n.moduleSpecifier) &&
          /^\.\/logic(\.js)?$/.test(n.moduleSpecifier.text)
        ) {
          const bindings = n.importClause?.namedBindings;
          if (bindings && ts.isNamedImports(bindings))
            bindings.elements.forEach((e) => imports.add(e.name.text));
        }
        if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n))
          tags.add(n.tagName.getText(tree));
        if (
          ts.isJsxAttribute(n) &&
          n.name.getText(tree) === lab!.event &&
          n.initializer &&
          ts.isJsxExpression(n.initializer) &&
          n.initializer.expression
        )
          wired = true;
        if (ts.isCallExpression(n)) calls.add(n.expression.getText(tree));
        ts.forEachChild(n, visit);
      }
      visit(tree);
      if (
        !wired ||
        lab.tags.some((tag) => !tags.has(tag)) ||
        !calls.has("useState") ||
        names.some((name) => !calls.has(name) || !imports.has(name))
      )
        return (
          "Check required JSX tags, " +
          lab.event +
          ", useState and named imports and calls: " +
          names.join(", ")
        );
    }
    return null;
  } catch {
    return "Could not validate the source. Check the file format and try again.";
  }
}
