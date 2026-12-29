export type Challenge = {
  title: string;
  signature: string;
  goal: string;
  cases: [unknown[], unknown][];
};
type Lab = {
  slug: string;
  title: string;
  plan: "FREE" | "PLUS" | "PRO";
  level: "BASIC" | "INTERMEDIATE" | "ADVANCED";
  ui: string;
  tags: string[];
  event: string;
  features: Challenge[];
};
const fn = (
  title: string,
  signature: string,
  goal: string,
  ...cases: [unknown[], unknown][]
): Challenge => ({ title, signature, goal, cases });
export const labs: Lab[] = [
  {
    slug: "expense-tracker-react",
    title: "Expense Tracker (React)",
    plan: "FREE",
    level: "BASIC",
    ui: "Build an expense tracker with a name and amount input, add and delete controls, a list of expenses, and a total. Store positive amounts as integer paise and display rupees. Reject blank names and invalid amounts. Test empty and populated lists manually.",
    tags: ["form", "input", "button", "ul", "output"],
    event: "onSubmit",
    features: [
      fn(
        "Add expenses",
        "addExpense(items, id, name, paise)",
        "Return a new array with {id, name, paise} appended. Trim the name. Reject blank names, non-positive or non-integer amounts, and duplicate IDs.",
        [[[], 1, "  Lunch ", 12500], [{ id: 1, name: "Lunch", paise: 12500 }]],
        [[[], 2, " ", 100], []],
        [[[], 2, "Bus", -10], []],
        [[[], 2, "Bus", 1.5], []],
        [[[{ id: 1, name: "Lunch", paise: 12500 }], 1, "Bus", 2000], [{ id: 1, name: "Lunch", paise: 12500 }]],
      ),
      fn(
        "Delete expenses",
        "removeExpense(items, id)",
        "Return a new array without the expense matching id. Leave all other expenses in their original order; ignore unknown IDs.",
        [[[{ id: 1, name: "Lunch", paise: 12500 }, { id: 2, name: "Bus", paise: 2000 }], 1], [{ id: 2, name: "Bus", paise: 2000 }]],
        [[[{ id: 1, name: "Lunch", paise: 12500 }], 99], [{ id: 1, name: "Lunch", paise: 12500 }]],
        [[[], 1], []],
      ),
      fn(
        "Calculate the total",
        "totalExpense(items)",
        "Sum the expense amounts in integer paise. Return 0 for an empty list.",
        [[[{ id: 1, name: "Lunch", paise: 12500 }, { id: 2, name: "Bus", paise: 2350 }]], 14850],
        [[[]], 0],
        [[[{ id: 3, name: "Tea", paise: 1500 }]], 1500],
      ),
    ],
  },
  {
    slug: "react-starter",
    title: "React Starter Workshop",
    plan: "FREE",
    level: "BASIC",
    ui: "Create a counter with Increase and Reset buttons and display the current value. Keep it between 0 and 10.",
    tags: ["button", "output"],
    event: "onClick",
    features: [
      fn(
        "Build a bounded counter",
        "nextCount(count, change)",
        "Add the change to count and clamp the result between 0 and 10.",
        [[1, 1], 2],
        [[10, 1], 10],
        [[2, -8], 0],
      ),
    ],
  },
  {
    slug: "todo",
    title: "Todo App",
    plan: "FREE",
    level: "BASIC",
    ui: "Create a task entry field and a task list. Add a checkbox to each row and display the remaining count.",
    tags: ["input", "ul", "li"],
    event: "onChange",
    features: [
      fn(
        "Add a task",
        "addTask(items, text)",
        "Return a new array of strings. Trim the new task and ignore blank input.",
        [
          [["Read"], "  Code "],
          ["Read", "Code"],
        ],
        [[[], "  "], []],
        [[[], "Study"], ["Study"]],
      ),
      fn(
        "Toggle completion",
        "toggleTask(flags, index)",
        "Each boolean represents a task. Flip only the selected index. Ignore invalid indexes.",
        [
          [[false, true], 0],
          [true, true],
        ],
        [[[true], 0], [false]],
        [[[false], 2], [false]],
      ),
    ],
  },
  {
    slug: "notes",
    title: "Notes App",
    plan: "FREE",
    level: "INTERMEDIATE",
    ui: "Build a searchable note list, a controlled editor and a save button. Persist your notes in localStorage. Reload and check your work.",
    tags: ["textarea", "input", "button"],
    event: "onChange",
    features: [
      fn(
        "Save an edit",
        "saveNote(notes, id, text)",
        "Return a new object keyed by note ID. Update just the supplied key and preserve whitespace.",
        [[{ a: "one" }, "b", " two "], { a: "one", b: " two " }],
        [[{ a: "old" }, "a", ""], { a: "" }],
      ),
      fn(
        "Find notes",
        "findNotes(texts, query)",
        "Return matching strings in original order using case-insensitive substring matching. Trim the query.",
        [
          [["Mint", "INK", "pen"], " in "],
          ["Mint", "INK"],
        ],
        [[["A"], ""], ["A"]],
        [[["A"], "b"], []],
      ),
    ],
  },
  {
    slug: "store",
    title: "E-commerce Platform",
    plan: "PLUS",
    level: "ADVANCED",
    ui: "Render a storefront with product images, quantity buttons and a cart total in rupees. Use integer paise internally. Prevent purchases above available stock.",
    tags: ["img", "button", "output"],
    event: "onClick",
    features: [
      fn(
        "Enforce inventory",
        "quantity(current, change, stock)",
        "Clamp the updated quantity to the range zero through stock.",
        [[2, 5, 4], 4],
        [[1, -5, 9], 0],
        [[2, 1, 5], 3],
      ),
      fn(
        "Price the basket",
        "cartTotal(lines)",
        "Sum price × qty for each line. Return integer paise.",
        [
          [
            [
              { price: 199, qty: 2 },
              { price: 5, qty: 3 },
            ],
          ],
          413,
        ],
        [[[]], 0],
        [[[{ price: 20, qty: 0 }]], 0],
      ),
      fn(
        "Apply a coupon",
        "discount(total, percent)",
        "Return the final cost. Round the discount to the nearest paise before subtracting. Clamp percentages to 0–100.",
        [[105, 10], 94],
        [[100, 125], 0],
        [[200, -1], 200],
      ),
    ],
  },
  {
    slug: "stream",
    title: "Streaming Platform",
    plan: "PLUS",
    level: "ADVANCED",
    ui: "Build a searchable video catalog using original or licensed clips. Show a player, watchlist and progress indicator. Restore the list after refresh.",
    tags: ["video", "input", "button"],
    event: "onClick",
    features: [
      fn(
        "Filter by genre",
        "byGenre(shows, genre)",
        "Return titles where genre matches exactly. For All return every title.",
        [
          [
            [
              { title: "A", genre: "Art" },
              { title: "B", genre: "Music" },
            ],
            "Art",
          ],
          ["A"],
        ],
        [[[{ title: "C", genre: "Talk" }], "All"], ["C"]],
        [[[], "Art"], []],
      ),
      fn(
        "Edit the watchlist",
        "watchlist(ids, id)",
        "Toggle a unique ID in the array. Append new items to the end.",
        [[[2, 3], 2], [3]],
        [
          [[2], 5],
          [2, 5],
        ],
        [[[], 1], [1]],
      ),
      fn(
        "Resume playback",
        "progress(seconds, duration)",
        "Return whole percent watched, rounded down and limited to 0–100. Return 0 for zero duration.",
        [[1, 3], 33],
        [[90, 60], 100],
        [[5, 0], 0],
      ),
    ],
  },
  {
    slug: "chat",
    title: "Real-time Chat App",
    plan: "PLUS",
    level: "ADVANCED",
    ui: "Build a message composer and conversation timeline. Use BroadcastChannel to sync two same-origin tabs and clean up the channel on unmount. Test with two windows.",
    tags: ["form", "input", "button"],
    event: "onSubmit",
    features: [
      fn(
        "Validate messages",
        "cleanMessage(text)",
        "Trim both ends. Reject messages longer than 280 characters by returning an empty string.",
        [["  hello "], "hello"],
        [["  "], ""],
        [["x".repeat(281)], ""],
      ),
      fn(
        "Handle redelivery",
        "mergeIds(ids, incoming)",
        "Append previously unseen message IDs in arrival order. Dedupe within the incoming batch too.",
        [
          [
            [1, 2],
            [2, 3, 3],
          ],
          [1, 2, 3],
        ],
        [[[], [4]], [4]],
      ),
      fn(
        "Update unread counts",
        "unread(count, open, own)",
        "An open chat resets to zero. Closed chats increment only for messages from others.",
        [[2, true, false], 0],
        [[2, false, true], 2],
        [[2, false, false], 3],
      ),
    ],
  },
  {
    slug: "insights",
    title: "Sales Analytics Dashboard",
    plan: "PLUS",
    level: "INTERMEDIATE",
    ui: "Build a sales dashboard with a period selector, a summary table and revenue trend. Format currency and show an empty state.",
    tags: ["select", "table", "output"],
    event: "onChange",
    features: [
      fn(
        "Summarize revenue",
        "revenue(values)",
        "Sum signed transaction amounts including refunds.",
        [[[8, 7, -3]], 12],
        [[[]], 0],
        [[[-1]], -1],
      ),
      fn(
        "Compare periods",
        "growth(previous, current)",
        "Return percentage growth rounded to one decimal. Return null if previous is zero.",
        [[3, 4], 33.3],
        [[10, 5], -50],
        [[0, 8], null],
      ),
    ],
  },
  {
    slug: "board",
    title: "Team Sprint Board",
    plan: "PRO",
    level: "ADVANCED",
    ui: "Implement a three-column board with accessible move buttons, capacity warnings and a progress meter. Keep tasks stable when changing columns.",
    tags: ["section", "button", "progress"],
    event: "onClick",
    features: [
      fn(
        "Enforce capacity",
        "canMove(count, limit)",
        "Return true only when another card fits. A null limit means unlimited.",
        [[2, 2], false],
        [[9, null], true],
        [[1, 2], true],
      ),
      fn(
        "Move a card",
        "moveCard(columns, id, target)",
        "Use an array of ID arrays. Remove the ID from its current column and append it to the target index. Ignore unknown IDs and invalid targets.",
        [
          [[[1, 2], [3]], 1, 1],
          [[2], [3, 1]],
        ],
        [
          [[[1], []], 9, 0],
          [[1], []],
        ],
        [
          [[[2], []], 2, 5],
          [[2], []],
        ],
      ),
      fn(
        "Calculate velocity",
        "velocity(points, done)",
        "Sum only the points at completed indexes. Both arrays have equal length.",
        [
          [
            [3, 5, 2],
            [true, false, true],
          ],
          5,
        ],
        [[[], []], 0],
        [[[5], [true]], 5],
      ),
    ],
  },
  {
    slug: "stay",
    title: "Hotel Booking Planner",
    plan: "PRO",
    level: "ADVANCED",
    ui: "Build a booking calendar with two date inputs, an availability result and a price breakdown. Disable invalid stays. Use UTC dates and sample inventory, with no real payments.",
    tags: ["input", "button", "output"],
    event: "onChange",
    features: [
      fn(
        "Compute nights",
        "nights(start, end)",
        "Dates use YYYY-MM-DD. Count nights across month boundaries. Return 0 for a reversed range.",
        [["2028-02-28", "2028-03-01"], 2],
        [["2027-01-05", "2027-01-02"], 0],
        [["2027-01-01", "2027-01-05"], 4],
      ),
      fn(
        "Detect collisions",
        "available(bookings, start, end)",
        "Use numeric day indexes. Each booking is [arrival, departure). Touching endpoints are allowed. Reject empty or reversed stays.",
        [[[[1, 4]], 4, 6], true],
        [[[[2, 5]], 1, 3], false],
        [[[], 5, 5], false],
        [[[[2, 3]], 1, 4], false],
      ),
      fn(
        "Generate a quote",
        "quote(rates, taxPercent)",
        "Sum nightly rates in paise and add tax rounded once on the subtotal.",
        [[[100, 200], 18], 354],
        [[[5, 5], 10], 11],
        [[[], 5], 0],
      ),
    ],
  },
];
export const portfolio = [
  [
    "Set up your page",
    "Create index.html with a doctype, a non-empty title, a viewport meta tag with width=device-width and a link to style.css. Create style.css with a body rule that sets font-family.",
  ],
  [
    "Introduce yourself",
    'Add a header with your name in an h1. Inside main add a section with id="about", an h2 and at least 30 characters of introduction in a paragraph.',
  ],
  [
    "Show two projects",
    'In main add section id="projects" with two article elements. Each needs an h3, a description in a p and a project link starting with https://.',
  ],
  [
    "Make it responsive",
    "In style.css give #projects display: grid and grid-template-columns for desktop. Add a max-width media query that sets #projects to one column (1fr).",
  ],
  [
    "Connect your contact links",
    'Add a nav with links to #about, #projects and #contact. Add a footer with id="contact" containing a mailto link. Use a public contact address. Test all links and resize the browser.',
  ],
];
