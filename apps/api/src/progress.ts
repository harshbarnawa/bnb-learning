import type {PrismaClient} from '@prisma/client';

const DAY_MS=86400000;
const LEVEL_XP=250;
type Completion={taskId:string;xp:number;verifiedAt:Date};
type EnrollmentProgressInput={
 id:string;project:{slug:string;title:string};version:{number:number;difficulty?:string;accessTier?:string;phases:{title?:string;tasks:{id:string;title?:string}[]}[]};completions:Completion[];
};
const dayKey=(date:Date)=>date.toISOString().slice(0,10);
const dayNumber=(date:Date)=>Math.floor(date.getTime()/DAY_MS);
const toKey=(day:number)=>dayKey(new Date(day*DAY_MS));

export function calculateLevel(xp:number){
 const total=Math.max(0,Math.floor(xp));
 const level=Math.floor(total/LEVEL_XP)+1;
 const levelStartXp=(level-1)*LEVEL_XP,nextLevelXp=level*LEVEL_XP;
 return {level,levelStartXp,nextLevelXp,xpInLevel:total-levelStartXp,xpToNext:nextLevelXp-total,levelProgress:Math.floor((total-levelStartXp)*100/LEVEL_XP)};
}

export function calculateActivity(completions:Completion[],now=new Date()){
 const today=dayNumber(now),counts=new Map<number,number>();
 for(const item of completions){
  const day=dayNumber(item.verifiedAt);
  if(!Number.isFinite(day)||day>today)continue;
  counts.set(day,(counts.get(day)??0)+1);
 }
 const dates=[...counts.keys()].sort((a,b)=>a-b);
 let longest=0,run=0,previous:number|null=null;
 for(const day of dates){
  run=previous===day-1?run+1:1;longest=Math.max(longest,run);previous=day;
 }
 let currentStreak=0;
 // Yesterday's streak remains active until the end of today (UTC).
 let cursor=counts.has(today)?today:today-1;
 while(counts.has(cursor)){currentStreak++;cursor--}
 const days=Array.from({length:365},(_,i)=>{const day=today-364+i;return {date:toKey(day),count:counts.get(day)??0}});
 return {timezone:'UTC',currentStreak,longestStreak:longest,activeDays:dates.length,todayCount:counts.get(today)??0,activeDaysLast365:days.filter(d=>d.count>0).length,verifiedLast365:days.reduce((sum,d)=>sum+d.count,0),startDate:days[0].date,endDate:days[364].date,days};
}

export function summarizeLearning(enrollments:EnrollmentProgressInput[],credits:number,now=new Date()){
 const all:Completion[]=[];
 const projects=enrollments.map(enrollment=>{
  const tasks=enrollment.version.phases.flatMap(p=>p.tasks);
  const ids=new Set(tasks.map(t=>t.id));
  const unique=new Map<string,Completion>();
  for(const completion of enrollment.completions)if(ids.has(completion.taskId)&&!unique.has(completion.taskId))unique.set(completion.taskId,completion);
  const verified=[...unique.values()];all.push(...verified);
  const completed=tasks.length>0&&enrollment.version.phases.every(p=>p.tasks.length>0&&p.tasks.every(t=>unique.has(t.id)));
  const completedAt=completed?new Date(Math.max(...verified.map(v=>v.verifiedAt.getTime()))).toISOString():null;
  return {difficulty:enrollment.version.difficulty,accessTier:enrollment.version.accessTier,nextTask:tasks.find(t=>!unique.has(t.id))?.title,enrollmentId:enrollment.id,slug:enrollment.project.slug,title:enrollment.project.title,version:enrollment.version.number,totalTasks:tasks.length,verifiedTasks:verified.length,completed,completedAt};
 });
 const xp=all.reduce((sum,c)=>sum+c.xp,0);
 const activity=calculateActivity(all,now);
 const level=calculateLevel(xp);
 const projectBadges=projects.filter(p=>p.completed).map(p=>({id:'project:'+p.enrollmentId,title:p.title,slug:p.slug,version:p.version,earnedAt:p.completedAt!}));
 const definitions=[
  {id:'first-step',title:'First step',description:'Verify your first task',target:1,value:all.length,icon:'check'},
  {id:'task-five',title:'Builder',description:'Verify 5 tasks',target:5,value:all.length,icon:'layers'},
  {id:'xp-250',title:'Level up',description:'Earn 250 verified XP',target:250,value:xp,icon:'zap'},
  {id:'streak-3',title:'Momentum',description:'Reach a 3-day streak',target:3,value:activity.longestStreak,icon:'flame'},
  {id:'streak-7',title:'Consistency',description:'Reach a 7-day streak',target:7,value:activity.longestStreak,icon:'flame'},
  {id:'project-first',title:'Project finisher',description:'Complete every task in a project',target:1,value:projectBadges.length,icon:'trophy'}
 ];
 const achievements=definitions.map(a=>({...a,unlocked:a.value>=a.target,progress:Math.min(a.value,a.target)}));
 return {enrollments:enrollments.length,credits,xp,verifiedTasks:all.length,completedProjects:projectBadges.length,...level,activity,achievements,projectBadges,projects};
}

// All progress is derived from private, server-written completion records; no client-supplied counters.
export async function getLearningProgress(db:PrismaClient,userId:string,now=new Date()){
 const [enrollments,balance]=await db.$transaction([
  db.enrollment.findMany({where:{userId},orderBy:{createdAt:'desc'},select:{id:true,project:{select:{slug:true,title:true}},version:{select:{number:true,difficulty:true,accessTier:true,phases:{orderBy:{position:"asc"},select:{title:true,tasks:{orderBy:{position:"asc"},select:{id:true,title:true}}}}}},completions:{select:{taskId:true,xp:true,verifiedAt:true}}}}),
  db.creditEvent.aggregate({where:{userId},_sum:{delta:true}})
 ],{isolationLevel:'RepeatableRead'});
 return summarizeLearning(enrollments,balance._sum.delta??0,now);
}
