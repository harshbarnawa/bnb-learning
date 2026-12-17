import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
export type Account={id:string;email:string;username:string;name:string;phone:string|null;avatarUrl:string|null};
export async function api<T>(path:string,method='GET',body?:unknown):Promise<T>{
 const res=await fetch('/api/v1'+path,{method,credentials:'same-origin',headers:{'x-bnb-request':'1',...(body!==undefined?{'Content-Type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 if(res.status===204)return undefined as T;
 if(!(res.headers.get('content-type')??'').includes('application/json'))throw new Error('Account service is not available yet.');
 const result=await res.json();if(!res.ok)throw new Error(result.error?.message??'Request failed.');return result.data as T;
}
export function Avatar({account}:{account:Account}){return account.avatarUrl?<img className="account-avatar" src={account.avatarUrl} alt="Profile photo"/>:<span className="account-avatar initials">{(account.name||account.username).slice(0,2).toUpperCase()}</span>}
export function AuthForm({mode,onMode,onSuccess}:{mode:'login'|'register';onMode:()=>void;onSuccess:(account:Account)=>void}){
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[name,setName]=useState(''),[username,setUsername]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{const account=await api<Account>('/auth/'+mode,'POST',mode==='register'?{email,password,name,username}:{email,password});setPassword('');onSuccess(account)}catch(e){setError(e instanceof Error?e.message:'Request failed.')}finally{setBusy(false)}}
 return <form className="account-form" onSubmit={submit}>
 {mode==='register'&&<><label>Full name<input required maxLength={80} autoComplete="name" value={name} onChange={e=>setName(e.target.value)}/></label><label>Username<input required pattern="[a-z0-9_]{3,24}" maxLength={24} autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} placeholder="your_username"/></label></>}
 <label>Email<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
 <label>Password<input type="password" required minLength={mode==='register'?12:1} maxLength={128} autoComplete={mode==='register'?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)}/></label>
 {mode==='register'&&<small>Use at least 12 characters. Email verification is not yet available.</small>}
 {error&&<p role="alert">{error}</p>}<button className="primary" disabled={busy}>{busy?'Please wait…':mode==='register'?'Create account':'Sign in'}</button>
 <button type="button" disabled={busy} onClick={()=>{setError('');setPassword('');onMode()}}>{mode==='register'?'Already have an account? Sign in':'New here? Create an account'}</button></form>
}
export function Profile({account,onUpdate}:{account:Account;onUpdate:(a:Account)=>void}){
 const [name,setName]=useState(account.name),[username,setUsername]=useState(account.username),[phone,setPhone]=useState(account.phone??''),[avatarUrl,setAvatar]=useState(account.avatarUrl),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 async function photo(file:File|undefined){if(!file)return;setMessage('');if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>128*1024){setMessage('Choose a PNG, JPEG or WebP under 128 KB.');return;}const reader=new FileReader();reader.onload=()=>setAvatar(String(reader.result));reader.onerror=()=>setMessage('Could not read image.');reader.readAsDataURL(file);}
 async function save(e:FormEvent){e.preventDefault();setBusy(true);setMessage('');try{const updated=await api<Account>('/profile','PATCH',{name,username,phone:phone.trim()||null,avatarUrl});onUpdate(updated);setMessage('Profile saved.')}catch(e){setMessage(e instanceof Error?e.message:'Could not save profile.')}finally{setBusy(false)}}
 return <><div className="page-heading"><h1>Profile settings</h1><p>Manage your personal information.</p></div><section className="panel profile"><div className="profile-header"><Avatar account={{...account,avatarUrl}}/><div><h2>{account.name}</h2><p>@{account.username}</p></div></div><form className="account-form" onSubmit={save}><label>Profile photo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>void photo(e.target.files?.[0])}/></label><button type="button" onClick={()=>setAvatar(null)}>Remove photo</button><label>Full name<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label><label>Username<input required pattern="[a-z0-9_]{3,24}" value={username} onChange={e=>setUsername(e.target.value)}/></label><label>Email<input readOnly type="email" value={account.email}/><small>Email changes will require verification when available.</small></label><label>Phone<input type="tel" maxLength={24} value={phone} onChange={e=>setPhone(e.target.value)}/></label>{message&&<p role="status">{message}</p>}<button className="primary" disabled={busy}>{busy?'Saving…':'Save changes'}</button></form></section></>
}
export function Dashboard({account}:{account:Account}){
 const [stats,setStats]=useState<{enrollments:number;credits:number;xp:number;verifiedTasks:number}|null>(null),[error,setError]=useState('');
 useEffect(()=>{let live=true;api<{enrollments:number;credits:number;xp:number;verifiedTasks:number}>('/dashboard').then(d=>{if(live)setStats(d)}).catch(e=>{if(live)setError(e.message)});return()=>{live=false}},[account.id]);
 return <><div className="page-heading"><span className="eyebrow">YOUR WORKSPACE</span><h1>Welcome, {account.name||account.username}.</h1><p>Keep building, one task at a time.</p></div><div className="three-grid">{[['Enrolled projects',stats?.enrollments],['Available credits',stats?.credits],['Verified XP',stats?.xp]].map(([label,value])=><article className="stat" key={label}><small>{label}</small><h2>{value??'—'}</h2></article>)}</div>{error&&<p role="alert">{error}</p>}<section className="panel"><h2>Learning activity</h2><p>{stats?.verifiedTasks??0} verified tasks. Streak history is coming after the activity system is implemented.</p></section><a className="primary" href="#projects">Explore projects →</a></>
}
