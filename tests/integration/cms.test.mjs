import test from 'node:test';
import assert from 'node:assert/strict';
import {PrismaClient} from '@prisma/client';
import {recordCompletion} from '../../apps/api/src/verification.ts';

const base='http://127.0.0.1:4000/api/v1';
async function call(path,method='GET',body,cookie=''){
 const r=await fetch(base+path,{method,headers:{'x-bnb-request':'1',...(cookie?{cookie}:{}),...(body!==undefined?{'content-type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 return {r,data:(await r.json()).data};
}
test('admin curriculum publication is protected, validated, atomic and version pinned',async()=>{
 const db=new PrismaClient();
 try{
  const suffix=Date.now().toString(36);
  async function register(prefix){
   const username=prefix+suffix;
   const a=await call('/auth/register','POST',{email:username+'@example.com',username,name:'CMS test',password:'local-test-password-123456'});
   assert.equal(a.r.status,201);return {username,cookie:a.r.headers.get('set-cookie').split(';')[0]};
  }
  const admin=await register('cmsa_'),student=await register('cmsb_'),second=await register('cmsc_');
  assert.equal((await call('/admin/overview')).r.status,401);
  assert.equal((await call('/admin/overview','GET',undefined,student.cookie)).r.status,403);
  assert.equal((await call('/admin/modules','POST',{title:'Forbidden',slug:'forbidden-'+suffix},student.cookie)).r.status,403);
  await db.user.update({where:{username:admin.username},data:{role:'ADMIN'}});
  const ac=admin.cookie,sc=student.cookie,bc=second.cookie;
  assert.equal((await call('/admin/overview','GET',undefined,ac)).r.status,200);
  const m=await call('/admin/modules','POST',{title:'CMS test module',slug:'cms-module-'+suffix},ac);
  assert.equal(m.r.status,201);
  const slug='cms-project-'+suffix;
  const p=await call('/admin/projects','POST',{title:'CMS test project',slug,moduleId:m.data.id,difficulty:'BASIC',accessTier:'FREE'},ac);
  assert.equal(p.r.status,201);
  const v=p.data.version.id,path='/admin/versions/'+v;
  const list=()=>call('/projects');
  assert.ok(!(await list()).data.some(x=>x.slug===slug));
  assert.equal((await call('/projects/'+slug+'/enroll','POST',undefined,sc)).r.status,404);
  const empty=await call(path,'GET',undefined,ac);
  assert.equal(empty.data.validation.valid,false);
  assert.equal((await call(path+'/publish','POST',{revision:1},ac)).r.status,409);
  const task={logicalKey:'start-react',title:'Start React project',instructions:'Commit a Vite React starter and your proof token.',xp:40,eligible:true,checker:'GITHUB_REACT_SETUP'};
  const payload={revision:1,difficulty:'BASIC',accessTier:'FREE',phases:[{title:'Project setup',tasks:[{...task,checker:'NONE'}]}]};
  const invalid=await call(path,'PUT',payload,ac);assert.equal(invalid.r.status,200);
  assert.equal(invalid.data.validation.valid,false);
  assert.equal((await call(path+'/publish','POST',{revision:2},ac)).r.status,409);
  assert.equal((await call(path,'PUT',payload,ac)).r.status,409);
  const saved=await call(path,'PUT',{...payload,revision:2,phases:[{title:'Project setup',tasks:[task]}]},ac);
  assert.equal(saved.r.status,200);assert.equal(saved.data.validation.valid,true);
  assert.equal((await call(path+'/publish','POST',{revision:2},ac)).r.status,409);
  assert.equal((await call(path+'/publish','POST',{revision:3},sc)).r.status,403);
  const published=await call(path+'/publish','POST',{revision:3},ac);
  assert.equal(published.r.status,200);assert.equal(published.data.version.state,'PUBLISHED');
  assert.ok((await list()).data.some(x=>x.slug===slug&&x.latestVersion.number===1));
  const first=await call('/projects/'+slug+'/enroll','POST',undefined,sc);
  assert.equal(first.r.status,200);assert.equal(first.data.versionId,v);
  const roadmap=await call('/enrollments/'+first.data.id,'GET',undefined,sc);
  const taskId=roadmap.data.version.phases[0].tasks[0].id;
  const taskPath='/enrollments/'+first.data.id+'/tasks/'+taskId;
  const detail=await call(taskPath,'GET',undefined,sc);
  assert.equal(detail.r.status,200);assert.equal(detail.data.verificationAvailable,true);
  const proof=await call(taskPath+'/proof','POST',undefined,sc);assert.equal(proof.r.status,200);
  const user=await db.user.findUnique({where:{username:student.username}});
  const result=await recordCompletion(db,user.id,first.data.id,taskId,proof.data.token,{repositoryId:'cms-'+suffix,repositoryFullName:'fixture/cms-'+suffix,commitSha:'d'.repeat(40)});
  assert.equal(result.completion.xp,40);assert.equal(result.completion.credits,1);
  assert.equal((await call(path,'PUT',{...payload,revision:4},ac)).r.status,409);
  const clone=await call('/admin/projects/'+p.data.project.id+'/drafts','POST',undefined,ac);assert.equal(clone.r.status,201);
  assert.equal((await call('/admin/projects/'+p.data.project.id+'/drafts','POST',undefined,ac)).r.status,409);
  const clonePath='/admin/versions/'+clone.data.id;
  const draft=await call(clonePath,'GET',undefined,ac);
  assert.equal(draft.data.version.phases[0].tasks[0].logicalKey,task.logicalKey);
  assert.ok((await list()).data.some(x=>x.slug===slug&&x.latestVersion.number===1));
  const updated=await call(clonePath,'PUT',{revision:1,difficulty:'BASIC',accessTier:'FREE',phases:[{title:'New setup',tasks:[{...task,title:'Updated setup'}]}]},ac);
  assert.equal(updated.r.status,200);
  assert.equal((await call(clonePath+'/publish','POST',{revision:2},ac)).r.status,200);
  const fresh=await call('/projects/'+slug+'/enroll','POST',undefined,bc);assert.equal(fresh.data.versionId,clone.data.id);
  const pinned=await call('/enrollments/'+first.data.id,'GET',undefined,sc);
  assert.equal(pinned.data.version.number,1);assert.equal(pinned.data.version.phases[0].tasks[0].id,taskId);assert.equal(pinned.data.version.phases[0].tasks[0].verified,true);
  assert.ok((await list()).data.some(x=>x.slug===slug&&x.latestVersion.number===2));
 }finally{await db.$disconnect()}
});
