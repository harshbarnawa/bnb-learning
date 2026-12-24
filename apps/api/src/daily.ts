import type { PrismaClient } from '@prisma/client';
import { RewardError, creditHistory } from './rewards.ts';

// Correct choices and grading stay on the server.
const bank: [string, string[], number, string][] = [
  ['Which HTML element is designed for a group of navigation links?', ['main','nav','aside','section'], 1, 'A nav describes a navigation landmark.'],
  ['Which CSS property adds space inside a border?', ['margin','gap','padding','outline'], 2, 'Padding separates the content and the border.'],
  ['Which DOM method selects an element by its unique ID?', ['getElementById','getElementsByName','createElement','addEventListener'], 0, 'Pass the ID without a # to getElementById.'],
  ['What does [1, 2, 3].map(n => n * 2) return?', ['6','[1, 2, 3]','[1, 4, 9]','[2, 4, 6]'], 3, 'map transforms each value into a new array.'],
  ['Which HTTP status means a resource was created?', ['204','201','301','404'], 1, '201 Created is commonly returned after a successful POST.'],
  ['Which Git command shows uncommitted changes in the working tree and staging status?', ['git status','git push','git branch','git init'], 0, 'git status lists staged, unstaged and untracked files.'],
  ['Which React hook stores local state?', ['useEffect','useRef','useState','useMemo'], 2, 'useState returns a state value and its setter.'],
  ['What does JSON.parse do?', ['Sends a request','Creates a cookie','Formats CSS','Converts JSON text into a JavaScript value'], 3, 'JSON.stringify converts a supported value back to text.'],
  ['Which SQL clause filters rows before grouping?', ['WHERE','ORDER BY','HAVING','LIMIT'], 0, 'WHERE filters individual rows before GROUP BY.'],
  ['Which CSS value enables a flex container?', ['position: flex','display: flex','float: flex','align: flex'], 1, 'display: flex lays out direct children as flex items.'],
  ['What does Array.filter return?', ['The first match','An index','A new array of matches','A boolean'], 2, 'filter keeps entries whose callback returns a truthy value.'],
  ['What is the result of 5 === "5" in JavaScript?', ['true','undefined','5','false'], 3, 'Strict equality compares types as well as values.'],
  ['Which attribute associates a label with an input ID in HTML?', ['for','name','href','role'], 0, 'The label’s for value matches the input’s id.'],
  ['Which HTTP method requests a representation of a resource?', ['PATCH','DELETE','GET','POST'], 2, 'GET is intended for retrieval.'],
  ['Which Git command downloads a repository for the first time?', ['git log','git clone','git add','git commit'], 1, 'clone creates a local copy of an existing repository.'],
  ['Which array method appends an item in place?', ['slice','map','shift','push'], 3, 'push adds items at the end and returns the new length.'],
  ['What does a SQL primary key identify?', ['One row','A database server','A query plan','A view'], 0, 'A primary key uniquely identifies each row in a table.'],
  ['Which browser storage usually survives a normal tab close?', ['A local variable','sessionStorage','localStorage','A React state value'], 2, 'localStorage persists across sessions until cleared.'],
  ['Which JS operator supplies a fallback only for null or undefined?', ['||','??','&&','==='], 1, 'Nullish coalescing preserves false, zero and empty strings.'],
  ['Which CSS selector matches every element with class card?', ['#card','card','*card','.card'], 3, 'A dot starts a class selector.'],
  ['Which React prop identifies a list item across renders?', ['key','title','ref','value'], 0, 'Use a stable key that is unique among siblings.']
];

function indiaDay(now:Date) {
  // India uses UTC+05:30 throughout the year.
  return new Date(now.getTime() + 330 * 60000).toISOString().slice(0, 10);
}

export function dailySet(now = new Date()) {
  const day = indiaDay(now);
  const index = Date.parse(day) / 86400000;
  // Rotate through all 21 questions before repeating, then vary the groups.
  const cycle = Math.floor(index / 7);
  const questions = [0,1,2].map(group =>
    bank[7 * group + (index + cycle * group) % 7]
  );
  return {day, questions};
}

const amounts = {checkin: 1, quiz: 5};
type Activity = keyof typeof amounts;
const key = (kind: Activity, day: string) => 'daily:' + kind + ':' + day;

// Quiz streaks use awarded quiz days only, never check-ins or project activity.
export function quizStreak(sourceKeys: string[], day: string) {
  const today = Date.parse(day) / 86400000;
  const dates = [...new Set(sourceKeys.filter(k => /^daily:quiz:\d{4}-\d{2}-\d{2}$/.test(k))
    .map(k => Date.parse(k.slice(11)) / 86400000)
    .filter(n => Number.isFinite(n) && n <= today))].sort((a,b) => a-b);
  const completed = new Set(dates);
  let longest = 0, run = 0, previous = -Infinity;
  for (const date of dates) {
    run = date === previous + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }
  const current = previous >= today - 1 ? run : 0;
  const days = Array.from({length:7}, (_,i) => {
    const date = today - 6 + i;
    return {date:new Date(date * 86400000).toISOString().slice(0,10), done:completed.has(date)};
  });
  return {current,longest,days};
}

export async function wallet(db: PrismaClient, userId: string) {
  const day = indiaDay(new Date());
  const [sum, today, events, quizzes] = await db.$transaction(async tx => Promise.all([
    tx.creditEvent.aggregate({where:{userId}, _sum:{delta:true}}),
    tx.creditEvent.findMany({where:{userId, sourceKey:{in:[key('checkin',day),key('quiz',day)]}},select:{sourceKey:true}}),
    creditHistory(tx, userId, true),
    tx.creditEvent.findMany({where:{userId,sourceKey:{startsWith:'daily:quiz:'},delta:amounts.quiz},select:{sourceKey:true}})
  ]), {isolationLevel:'RepeatableRead'});
  return {
    day, balance: sum._sum.delta ?? 0, events,
    checkedIn: today.some(e => e.sourceKey === key('checkin',day)),
    quizDone: today.some(e => e.sourceKey === key('quiz',day)),
    quizStreak: quizStreak(quizzes.map(e => e.sourceKey),day)
  };
}

export function publicQuiz() {
  const {day, questions} = dailySet();
  return {day, questions:questions.map(([prompt,options]) => ({prompt,options}))};
}

export async function claimDaily(db: PrismaClient, userId: string, kind: Activity, body: unknown) {
  const {day, questions} = dailySet();
  const input = body as {day?:unknown; answers?:unknown} | null;
  if (input?.day !== day) throw new RewardError(409,'DAY_CHANGED','A new day has started. Refresh for today’s activities.');
  let feedback: string[] = [];
  if (kind === 'quiz') {
    const answers = input.answers;
    if (!Array.isArray(answers) || answers.length !== questions.length ||
        !questions.every((q,i) => Number.isInteger(answers[i]) && answers[i] >= 0 && answers[i] < q[1].length))
      throw new RewardError(400,'INVALID_ANSWERS','Choose one answer for every question.');
    const score = questions.filter((q,i) => q[2] === answers[i]).length;
    if (score !== questions.length) return {passed:false, score, awarded:0};
    feedback = questions.map(q => q[3]);
  }
  // Unique (userId, sourceKey) is enforced by Postgres, including concurrent tabs.
  const result = await db.creditEvent.createMany({
    data:[{userId, sourceKey:key(kind,day), delta:amounts[kind]}], skipDuplicates:true
  });
  return {passed:true, awarded:result.count * amounts[kind], feedback};
}
