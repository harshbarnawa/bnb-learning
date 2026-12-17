import test from 'node:test';
import assert from 'node:assert/strict';
const base=process.env.TEST_API_URL??'http://127.0.0.1:4000/api/v1';
const suffix=Date.now().toString(36);
let cookie='';
async function req(path,method='GET',body,session=cookie,headers={}){
 const res=await fetch(base+path,{method,headers:{'x-bnb-request':'1',...(session?{cookie:session}:{}),...(body===undefined?{}:{'content-type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=res.status===204?null:await res.json();return {res,data};
}
test('database-backed account lifecycle and access control',async()=>{
 const email='ci_'+suffix+'@example.com',username='ci_'+suffix,password='test-password-123456';
 assert.equal((await req('/auth/me')).res.status,401);
 assert.equal((await req('/dashboard')).res.status,401);
 assert.equal((await req('/profile','PATCH',{})).res.status,401);
 assert.equal((await req('/auth/register','POST',{email,username,name:'CI learner',password:'short'})).res.status,400);
 const registered=await req('/auth/register','POST',{email,username,name:'CI learner',password});
 assert.equal(registered.res.status,201);
 assert.equal(registered.data.data.email,email);
 assert.equal('passwordHash' in registered.data.data,false);
 const setCookie=registered.res.headers.get('set-cookie');assert.match(setCookie,/HttpOnly/i);assert.match(setCookie,/SameSite=Lax/i);cookie=setCookie.split(';')[0];
 assert.equal((await req('/auth/me')).data.data.username,username);
 assert.equal((await req('/profile','PATCH',{name:'Updated learner',username,phone:'+919876543210',avatarUrl:null})).res.status,200);
 assert.equal((await req('/auth/me')).data.data.name,'Updated learner');
 assert.equal((await req('/dashboard')).data.data.credits,0);
 assert.equal((await req('/profile','PATCH',{},cookie,{'origin':'https://untrusted.example'})).res.status,403);
 assert.equal((await req('/auth/logout','POST')).res.status,204);
 assert.equal((await req('/auth/me')).res.status,401);
 assert.equal((await req('/auth/login','POST',{email,password:'incorrect-password'})).res.status,401);
 const login=await req('/auth/login','POST',{email,password});assert.equal(login.res.status,200);cookie=login.res.headers.get('set-cookie').split(';')[0];
 assert.equal((await req('/auth/me')).data.data.username,username);
 assert.equal((await req('/auth/logout','POST')).res.status,204);
});
