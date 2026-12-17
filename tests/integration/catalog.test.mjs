import test from 'node:test';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:4000/api/v1';
async function call(path,method='GET',body,cookie=''){
 const r=await fetch(base+path,{method,headers:{'x-bnb-request':'1',...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 return {r,data:await r.json()};
}
test('published catalog, premium restriction and version-pinned enrollment',async()=>{
 const list=await call('/projects');assert.equal(list.r.status,200);assert.ok(list.data.data.some(p=>p.slug==='todo'));assert.equal(JSON.stringify(list.data).includes('instructions'),false);
 assert.equal((await call('/projects/todo/enroll','POST')).r.status,401);
 const suffix=Date.now().toString(36);
 const register=async(prefix)=>call('/auth/register','POST',{email:prefix+suffix+'@example.com',username:prefix+suffix,name:'Catalog tester',password:'local-test-password-123456'});
 const a=await register('cat_'),b=await register('catb_');assert.equal(a.r.status,201);assert.equal(b.r.status,201);
 const ca=a.r.headers.get('set-cookie').split(';')[0],cb=b.r.headers.get('set-cookie').split(';')[0];
 assert.equal((await call('/projects/store/enroll','POST',undefined,ca)).r.status,403);
 const e=await call('/projects/todo/enroll','POST',undefined,ca);assert.equal(e.r.status,200);
 const again=await call('/projects/todo/enroll','POST',undefined,ca);assert.equal(again.data.data.id,e.data.data.id);
 assert.equal((await call('/enrollments', 'GET',undefined,ca)).data.data.length,1);
 assert.equal((await call('/enrollments/'+e.data.data.id,'GET',undefined,cb)).r.status,404);
 const own=await call('/enrollments/'+e.data.data.id,'GET',undefined,ca);assert.equal(own.r.status,200);assert.ok(own.data.data.version.phases.length);assert.equal(JSON.stringify(own.data).includes('instructions'),false);
});
