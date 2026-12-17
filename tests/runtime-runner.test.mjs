import test from 'node:test';
import assert from 'node:assert/strict';
import {runViteRuntime} from '../apps/api/src/runtime-runner.ts';
import {hasRuntimeChecker} from '../apps/api/src/runtime-queue.ts';
const sha='c'.repeat(40);
const evidence={repositoryFullName:'learner/todo',commitSha:sha};
function fixture({wrongCommit=false,failAt=-1,denyFails=false}={}){
 const events=[];let n=0;
 const factory=async input=>{
  assert.deepEqual(input,evidence);events.push('create');
  return {
   async run(command){
    events.push(command);
    const index=n++;
    return {exitCode:index===failAt?1:command.detached?null:0,stdout:async()=>wrongCommit?'b'.repeat(40):sha+'\n'};
   },
   async restrictRegistry(){events.push('registry-only')},
   async denyNetwork(){events.push('deny');if(denyFails)throw Error('policy unavailable')},
   async stop(){events.push('stop')}
  }
 };
 return {events,factory};
}
test('runtime checker runs only the supported starter rule',()=>{
 assert.equal(hasRuntimeChecker('todo',1,1,'dependencies'),true);
 for(const x of [['todo',1,1,'setup'],['todo',1,2,'component'],['todo',2,1,'dependencies'],['notes',1,1,'dependencies']])assert.equal(hasRuntimeChecker(...x),false);
});
test('isolated runtime requires exact checkout, no scripts install, deny egress, build and HTTP check',async()=>{
 const {events,factory}=fixture();
 const result=await runViteRuntime(evidence,factory);
 assert.equal(result.state,'PASSED');
 assert.equal(events[0],'create');
 assert.deepEqual(events[1].args,['rev-parse','HEAD']);
 assert.equal(events[2],'registry-only');
 assert.equal(events[3].cmd,'npm');assert.ok(events[3].args.includes('--ignore-scripts'));
 assert.equal(events[4],'deny');
 assert.equal(events[5].cmd,'node');assert.ok(events[5].args.includes('build'));
 assert.equal(events[7].detached,true);assert.equal(events[7].args.includes('127.0.0.1'),true);
 assert.equal(events[8].cmd,'node');assert.equal(events.at(-1),'stop');
 for(const command of events.filter(x=>typeof x==='object')){
  assert.equal(command.cwd,'/vercel/sandbox');assert.ok(command.timeoutMs>0);
  assert.deepEqual(command.env,{CI:'true'});
 }
});
test('wrong commits, install, build, artifact, server and HTTP failures cannot pass and always stop',async()=>{
 for(const options of [{wrongCommit:true},{failAt:1},{failAt:2},{failAt:3},{failAt:4},{failAt:5}]){
  const {events,factory}=fixture(options);
  assert.equal((await runViteRuntime(evidence,factory)).state,'FAILED');
  assert.equal(events.at(-1),'stop');
 }
 const {events,factory}=fixture({denyFails:true});
 assert.equal((await runViteRuntime(evidence,factory)).state,'ERROR');
 assert.equal(events.at(-1),'stop');
 assert.equal(events.filter(x=>typeof x==='object').length,2);
 assert.equal((await runViteRuntime({repositoryFullName:'../evil',commitSha:'main'},async()=>{throw Error('must not create')})).state,'ERROR');
});
