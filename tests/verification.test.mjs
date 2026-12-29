import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSubmission,verifyGithubEvidence,hasStaticChecker,potentialCredits} from '../apps/api/src/verification.ts';

export const sha='a'.repeat(40);
export function githubFixture({token='proof-123',head=sha,privateRepo=false,missingApp=false,missingProof=false,manifest,repoId=12345}={}){
 const pack=manifest??{dependencies:{react:'19.0.0','react-dom':'19.0.0'},devDependencies:{vite:'6.0.0'},scripts:{dev:'vite'}};
 const file=text=>({type:'file',encoding:'base64',size:Buffer.byteLength(text),content:Buffer.from(text).toString('base64')});
 return async (url,options)=>{
  const u=new URL(url);
  assert.equal(u.origin,'https://api.github.com');assert.equal(options.redirect,'error');
  const base='/repos/learner/todo';
  if(u.pathname===base)return Response.json({id:repoId,full_name:'learner/todo',private:privateRepo,default_branch:'main'});
  if(u.pathname===base+'/commits/main')return Response.json({sha:head});
  assert.equal(u.searchParams.get('ref'),sha);
  if(u.pathname===base+'/contents/.bnb-verification'&&!missingProof)return Response.json(file(token+'\n'));
  if(u.pathname===base+'/contents/package.json')return Response.json(file(JSON.stringify(pack)));
  if(u.pathname===base+'/contents/index.html')return Response.json(file('<div id="root"></div>'));
  if(u.pathname===base+'/contents/src/App.jsx'&&!missingApp)return Response.json(file('export default function App(){return null}'));
  return new Response(null,{status:404});
 }
}
const submission=parseSubmission({repositoryUrl:'https://github.com/learner/todo',commitSha:sha});
test('verification only accepts an exact public GitHub repo URL and immutable SHA',()=>{
 for(const repositoryUrl of ['http://github.com/learner/todo','https://evil.com/learner/todo','https://github.com@evil.com/learner/todo','https://github.com/learner/../todo','https://github.com/learner/todo?x=1','https://github.com/learner/%2e%2e','https://github.com/learner/todo#readme']){
  assert.throws(()=>parseSubmission({repositoryUrl,commitSha:sha}),{code:'INVALID_EVIDENCE'});
 }
 assert.throws(()=>parseSubmission({repositoryUrl:'https://github.com/learner/todo',commitSha:'main'}),{code:'INVALID_EVIDENCE'});
 assert.equal(parseSubmission({repositoryUrl:'https://github.com/Learner/Todo.git',commitSha:sha}).repo,'todo');
});
test('static evidence checks proof, default branch commit and the Vite React files',async()=>{
 assert.deepEqual(await verifyGithubEvidence(submission,'proof-123',githubFixture()),{repositoryId:'12345',repositoryFullName:'learner/todo',commitSha:sha});
 for(const options of [{token:'wrong'},{missingProof:true},{head:'b'.repeat(40)},{privateRepo:true},{missingApp:true},{manifest:{}}]){
  await assert.rejects(verifyGithubEvidence(submission,'proof-123',githubFixture(options)),{code:'CHECK_FAILED'});
 }
 await assert.rejects(verifyGithubEvidence(submission,'proof-123',async()=>new Response(null,{status:429})),{code:'VERIFIER_UNAVAILABLE'});
 await assert.rejects(verifyGithubEvidence(submission,'proof-123',async()=>new Response('x'.repeat(200000))),{code:'CHECK_FAILED'});
});
test('only implemented static starter tasks can complete; credit rules are shared',()=>{
 assert.equal(hasStaticChecker('GITHUB_REACT_SETUP'),true);
 assert.equal(hasStaticChecker('VITE_RUNTIME'),false);
 assert.equal(hasStaticChecker('NONE'),false);
 assert.equal(hasStaticChecker('unknown'),false);
 assert.equal(potentialCredits('BASIC',true),1);
 assert.equal(potentialCredits('INTERMEDIATE',true),2);
 assert.equal(potentialCredits('ADVANCED',true),5);
 assert.equal(potentialCredits('BASIC',true,'PLUS'),5);
 assert.equal(potentialCredits('ADVANCED',false),0);
});

test('automatic verification pins the real latest commit and preserves fail-closed checks',async()=>{
 const auto=parseSubmission({repositoryUrl:'https://github.com/learner/todo',useLatest:true});
 assert.equal(auto.commitSha,null);
 assert.deepEqual(await verifyGithubEvidence(auto,'proof-123',githubFixture()),{repositoryId:'12345',repositoryFullName:'learner/todo',commitSha:sha});
 await assert.rejects(verifyGithubEvidence(auto,'proof-123',githubFixture({token:'wrong'})),{code:'CHECK_FAILED'});
 await assert.rejects(verifyGithubEvidence(auto,'proof-123',githubFixture({privateRepo:true})),{code:'CHECK_FAILED'});
 await assert.rejects(verifyGithubEvidence(auto,'proof-123',async()=>new Response(null,{status:403,headers:{'x-ratelimit-remaining':'0'}})),{code:'VERIFIER_UNAVAILABLE',message:/request limit reached/});
 await assert.rejects(verifyGithubEvidence(auto,'proof-123',async()=>new Response(null,{status:401})),{code:'VERIFIER_UNAVAILABLE',message:/denied/});
 assert.throws(()=>parseSubmission({repositoryUrl:'https://github.com/learner/todo',useLatest:true,commitSha:'invalid'}),{code:'INVALID_EVIDENCE'});
});

test('public GitHub verification uses server credentials without exposing them', async()=>{
 const keys=['GITHUB_VERIFIER_TOKEN','GITHUB_CLIENT_ID','GITHUB_CLIENT_SECRET'];
 const before=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
 try{
  delete process.env.GITHUB_VERIFIER_TOKEN;
  process.env.GITHUB_CLIENT_ID='fake-id';process.env.GITHUB_CLIENT_SECRET='fake-secret';
  const fake=githubFixture();
  await verifyGithubEvidence(submission,'proof-123',async(url,options)=>{
   assert.equal(options.headers.Authorization,'Basic '+Buffer.from('fake-id:fake-secret').toString('base64'));
   return fake(url,options);
  });
  process.env.GITHUB_VERIFIER_TOKEN='fake-read-only-token';
  await verifyGithubEvidence(submission,'proof-123',async(url,options)=>{
   assert.equal(options.headers.Authorization,'Bearer fake-read-only-token');
   return fake(url,options);
  });
 }finally{
  for(const key of keys)if(before[key]===undefined)delete process.env[key];else process.env[key]=before[key];
 }
});

test('JSON task requires both enrollment proof and correct code from the pinned GitHub commit',async()=>{
 const rules=[{type:'REACT_SETUP'},{type:'FUNCTION_TEST',file:'src/logic.js',function:'triple',cases:[2,4,6].map(n=>({input:[n],expected:3*n}))}];
 const verify=(token,source)=>verifyGithubEvidence(submission,token,async(url,options)=>{
  const u=new URL(url);
  if(u.pathname.endsWith('/contents/src/logic.js')){
   assert.equal(u.searchParams.get('ref'),sha);
   return Response.json({type:'file',encoding:'base64',size:Buffer.byteLength(source),content:Buffer.from(source).toString('base64')});
  }
  return githubFixture()(url,options);
 },undefined,rules);
 const code='export function triple(n){return n*3}';
 assert.equal((await verify('proof-123',code)).commitSha,sha);
 await assert.rejects(verify('wrong',code),{code:'CHECK_FAILED'});
 await assert.rejects(verify('proof-123','export function triple(){return 6}'),{code:'CHECK_FAILED'});
});
