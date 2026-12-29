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

test("expense tracker requires real expense logic and a wired interface", async () => {
  const source = `
export function addExpense(items,id,name,paise) {
  if (!name.trim() || !Number.isInteger(paise) || paise <= 0 || items.some(x=>x.id===id)) return [...items];
  return [...items,{id,name:name.trim(),paise}];
}
export function removeExpense(items,id) { return items.filter(x=>x.id!==id); }
export function totalExpense(items) { return items.reduce((sum,item)=>sum+item.paise,0); }
`;
  const app = `
import { addExpense, removeExpense, totalExpense } from "./logic.js";
export default function App() {
  const [items,setItems] = useState([]);
  return <form onSubmit={()=>setItems(addExpense(items,1,"Tea",100))}>
    <input/><button>Add</button><ul><li><button onClick={()=>setItems(removeExpense(items,1))}>Delete</button></li></ul>
    <output>{totalExpense(items)}</output>
  </form>
}
`;
  const check = (key, code, view = "") => codeCheck("expense-tracker-react",key,code,view);
  assert.equal(await check("logic-1",source),null);
  assert.equal(await check("logic-2",source),null);
  assert.equal(await check("logic-3",source),null);
  assert.equal(await check("interface",source,app),null);
  assert.ok(await check("logic-1",source.replace("paise <= 0","false")));
  assert.ok(await check("logic-2",source.replace("items.filter(x=>x.id!==id)","items")));
  assert.ok(await check("logic-3",source.replace("items.reduce((sum,item)=>sum+item.paise,0)","0")));
  assert.ok(await check("interface",source,app.replace("onSubmit","data-test")));
  assert.ok(await check("interface","export function addExpense(){}",app));
});

import { parseDraft, validateDraft } from "../apps/api/src/cms.ts";

test("expense tracker can publish with runtime disabled only if all trusted checks are present", () => {
  const payload = {
  "revision": 2,
  "difficulty": "BASIC",
  "accessTier": "FREE",
  "phases": [
    {
      "title": "Project Setup",
      "tasks": [
        {
          "logicalKey": "setup",
          "title": "Initialize React Project",
          "instructions": "Create a Vite React app in a new folder using npm create vite@latest . -- --template react, then npm install and npm run dev. Push package.json, index.html, src/App.jsx or src/App.tsx, and the BNB-generated .bnb-verification proof to the root of a new public GitHub repository. Verify the latest committed revision.",
          "checker": "GITHUB_REACT_SETUP",
          "xp": 10,
          "eligible": true
        }
      ]
    },
    {
      "title": "Add Expenses",
      "tasks": [
        {
          "logicalKey": "logic-1",
          "title": "Implement addExpense",
          "instructions": "In src/logic.js, export function addExpense(items, id, name, paise). Return a new array with {id, name, paise} appended. Trim the name and reject blank names, non-positive or non-integer amounts, and duplicate IDs. Use integer paise for currency. Example: addExpense([], 1, ' Lunch ', 12500) returns [{id:1,name:'Lunch',paise:12500}]. Commit and push.",
          "checker": "LAB_CHECK",
          "xp": 10,
          "eligible": true
        }
      ]
    },
    {
      "title": "Remove Expenses",
      "tasks": [
        {
          "logicalKey": "logic-2",
          "title": "Implement removeExpense",
          "instructions": "In src/logic.js, export function removeExpense(items, id). Return a new array without the expense matching id. Leave all other items in order and ignore unknown IDs. Keep the previous function; both are rechecked. Commit and push.",
          "checker": "LAB_CHECK",
          "xp": 10,
          "eligible": true
        }
      ]
    },
    {
      "title": "Calculate Total",
      "tasks": [
        {
          "logicalKey": "logic-3",
          "title": "Implement totalExpense",
          "instructions": "In src/logic.js, export function totalExpense(items). Sum the paise values using integer arithmetic and return 0 for an empty list. Do not import external libraries. Keep all earlier exported functions in the file. Commit and push.",
          "checker": "LAB_CHECK",
          "xp": 10,
          "eligible": true
        }
      ]
    },
    {
      "title": "Build Expense Tracker",
      "tasks": [
        {
          "logicalKey": "interface",
          "title": "Connect the React interface",
          "instructions": "In src/App.jsx or src/App.tsx import addExpense, removeExpense and totalExpense from ./logic.js as named imports and call each function. Use useState, a form with onSubmit, input elements, buttons, an ul expense list and output for the total in rupees. Build and test adding, removing, blank input and invalid amounts locally. Commit and push. Verification runs the expense logic tests and checks JSX integration; visual design and browser interactions are tested manually.",
          "checker": "LAB_CHECK",
          "xp": 30,
          "eligible": true
        }
      ]
    }
  ]
};
  assert.equal(validateDraft(parseDraft(payload),false,"expense-tracker-react").valid,true);
  const missing = structuredClone(payload);
  missing.phases[2].tasks[0].checker = "NONE";
  assert.equal(validateDraft(parseDraft(missing),false,"expense-tracker-react").valid,false);
  const runtime = structuredClone(payload);
  runtime.phases[4].tasks[0].checker = "VITE_RUNTIME";
  assert.equal(validateDraft(parseDraft(runtime),false,"expense-tracker-react").valid,false);
});
