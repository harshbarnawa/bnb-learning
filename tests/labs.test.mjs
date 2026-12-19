import { test } from "node:test";
import assert from "node:assert/strict";
import { portfolioCheck, codeCheck } from "../apps/api/src/labs.ts";
test("portfolio requires real markup and CSS and rechecks prior steps", () => {
  const html =
    '<!doctype html><title>Me</title><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="style.css">';
  assert.ok(portfolioCheck(html, "/* body{font-family:Arial} */", 1));
  assert.equal(portfolioCheck(html, "body{font-family:Arial}", 1), null);
  assert.ok(portfolioCheck(html, "body{font-family:Arial}", 2));
  assert.ok(
    portfolioCheck(html.replace("Me", ""), "body{font-family:Arial}", 5),
  );
});
test("sandbox checks exports, results, time limits and JSX integration", async () => {
  const good =
    "export function nextCount(count,change){return Math.max(0,Math.min(10,count+change))}";
  const app =
    "import { nextCount } from './logic.js'; export default function App(){const [n,set]=useState(0);return <button onClick={()=>set(nextCount(n,1))}><output>{n}</output></button>}";
  const check = (source, view) =>
    codeCheck(
      "react-starter",
      view ? "interface" : "logic-1",
      source,
      view || "",
    );
  assert.equal(await check(good), null);
  assert.equal(await check(good, app), null);
  assert.ok(await check(good, app.replace("onClick", "data-test")));
  assert.ok(await check(good.replace("count+change", "0")));
  assert.ok(await check("export function nextCount(){while(true){}}"));
  assert.ok(await check("export function nextCount(){return process.env}"));
  assert.equal(await check(good), null);
});
