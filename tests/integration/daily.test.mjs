import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PrismaClient} from '@prisma/client';
import {dailySet} from '../../apps/api/src/daily.ts';
import {labs} from '../../packages/contracts/src/labs.ts';
import {recordCompletion,getProof} from '../../apps/api/src/verification.ts';

test('daily awards, admin-only import and all seeded project roadmaps',async()=>{
 const db=new PrismaClient();
 const suffix=Date.now().toString(36),username='daily_'+suffix;
 let cookie='';
 async function api(path,body,expected=200) {
  const res=await fetch('http://127.0.0.1:4000/api/v1'+path,{
   method:body===undefined?'GET':'POST',
   headers:{cookie,'x-bnb-request':'1','content-type':'application/json'},
   body:JSON.stringify(body)
  });
  const result=await res.json();
  assert.equal(res.status,expected,path+' '+JSON.stringify(result.error));
  if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];
  return result.data;
 }
 try{
  await api('/credits/wallet',undefined,401);
  const user=await api('/auth/register',{username,email:username+'@example.com',name:'Daily learner',password:'daily-test-password-011'},201);
  const wallet=()=>api('/credits/wallet');
  const {day,questions}=await api('/daily/quiz');
  assert.equal(questions.length,3);
  assert.deepEqual(Object.keys(questions[0]),['prompt','options']);
  const answers=dailySet().questions.map(q=>q[2]);
  await api('/daily/checkin',{day:'2000-01-01'},409);
  await api('/daily/quiz',{day,answers:[]},400);
  const wrong=answers.map(a=>(a+1)%4);
  assert.equal((await api('/daily/quiz',{day,answers:wrong,score:3})).awarded,0);
  for(const [kind,amount] of [['checkin',1],['quiz',5]]){
   const post=()=>api('/daily/'+kind,{day,answers,credits:500});
   assert.deepEqual((await Promise.all([post(),post()])).map(r=>r.awarded).sort(),[0,amount]);
   assert.equal((await wallet()).quizStreak.current,kind==='quiz'?1:0);
   assert.equal((await api('/dashboard')).activity.todayCount,0);
  }
  const w=await wallet();
  assert.equal(w.balance,6);assert.equal(w.quizStreak.longest,1);assert.equal(w.quizStreak.days.at(-1).done,true);assert.ok(w.checkedIn&&w.quizDone);
  assert.deepEqual(w.events.map(e=>e.kind).sort(),['CHECK_IN','QUIZ']);
  const url='/admin/projects/import';
  const project=JSON.parse(await readFile(new URL('../../apps/web/public/project-template.json',import.meta.url)));
  project.slug+='-'+suffix;
  await api(url,{action:'publish',project},403);
  await api('/projects/stay/enroll',{},403);
  await db.user.update({where:{id:user.id},data:{role:'ADMIN'}});
  const preview=await api(url,{action:'preview',project});
  assert.equal(preview.validation.valid,true);
  assert.equal(await db.project.count({where:{slug:project.slug}}),0);
  await api(url,{action:'publish',project:{...project,phases:project.phases.slice(1)}},400);
  const imported=await api(url,{action:'publish',project},201);
  assert.equal(imported.version.phases.length,project.phases.length);
  assert.equal(imported.version.state,'PUBLISHED');
  await api(url,{action:'draft',project},409);
  assert.ok((await api('/projects')).some(p=>p.slug===project.slug));
  assert.deepEqual(imported.version.guide,project.guide);
  assert.deepEqual(imported.version.phases[1].tasks[0].verification,project.phases[1].tasks[0].verification);
  const path2='/enrollments/'+(await api('/projects/'+project.slug+'/enroll',{},200)).id;
  const roadmap2=await api(path2);
  assert.ok(!JSON.stringify(roadmap2).includes('"cases"'));
  const task2=roadmap2.version.phases[0].tasks[0];
  const first=await api(path2+'/tasks/'+task2.id);
  assert.equal(first.xp,0);
  assert.equal(first.potentialCredits,0);
  assert.equal(first.verificationAvailable,true);
  assert.equal(first.verification,undefined);
  await api(path2+'/tasks/'+roadmap2.version.phases.at(-1).tasks[0].id+'/verify',{},409);
  let premiumId='';
  // Exercise real access, phase locks, receipts and wallet writes using fixture evidence.
  const catalog=await api('/projects');
  for(const {slug,plan} of [{slug:'portfolio',plan:'FREE'},...labs]){
   assert.ok(catalog.find(p=>p.slug===slug)?.latestVersion.fullyVerifiable,slug);
   const {id}=await api('/projects/'+slug+'/enroll',{},200);
   if(plan==='PRO')premiumId=id;
   const path='/enrollments/'+id;
   const roadmap=await api(path);
   const {token}=await getProof(db,id);
   const tasks=roadmap.version.phases.flatMap(p=>p.tasks);
   for(const t of tasks){
    const detail=await api(path+'/tasks/'+t.id);
    assert.equal(detail.verificationAvailable,true,slug+' '+t.title);
    await recordCompletion(db,user.id,id,t.id,token,{repositoryId:id,repositoryFullName:'test/'+slug,commitSha:'e'.repeat(40)});
   }
   const {completion}=await api(path);
   assert.equal(completion.badge.title,roadmap.project.title);
   assert.equal(completion.xp,tasks.reduce((sum,t)=>sum+t.xp,0));
   assert.ok(completion.credits>0);
  }
  assert.equal((await wallet()).events.filter(e=>e.kind==='PROJECT').length,1+labs.length);
  assert.equal(await db.subscriptionGrant.count({where:{userId:user.id}}),0);
  await db.user.update({where:{id:user.id},data:{role:'STUDENT'}});
  await api('/enrollments/'+premiumId,undefined,403);
 }finally{await db.$disconnect()}
});
