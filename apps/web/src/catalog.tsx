import { useEffect,useState } from 'react';
import { api } from './account';
import type { Account } from './account';
import {useMembership,tierAllows} from './subscriptions';
type CatalogProject={slug:string;title:string;module:{title:string};latestVersion:{number:number;difficulty:string;accessTier:string;phases:{title:string;position:number;_count:{tasks:number}}[]}};
type Enrollment={id:string;project:{slug:string;title:string};version:{number:number;difficulty:string;accessTier:string}};
export function Catalog({account,premium,search,onSignIn}:{account:Account|null;premium:boolean;search:string;onSignIn:()=>void}){
 const membership=useMembership(account?.id);
 const [projects,setProjects]=useState<CatalogProject[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState('');
 useEffect(()=>{let live=true,inFlight=false;const refresh=()=>{if(inFlight)return;inFlight=true;api<CatalogProject[]>('/projects').then(p=>{if(live){setProjects(p);setError('')}}).catch(e=>{if(live)setError(e.message)}).finally(()=>{inFlight=false;if(live)setLoading(false)})};refresh();window.addEventListener('focus',refresh);const timer=window.setInterval(refresh,20000);return()=>{live=false;window.removeEventListener('focus',refresh);window.clearInterval(timer)}},[]);
 async function enroll(slug:string){if(!account){onSignIn();return;}setBusy(slug);setError('');try{const enrolled=await api<{id:string}>('/projects/'+encodeURIComponent(slug)+'/enroll','POST');location.hash='learning/'+enrolled.id}catch(e){setError(e instanceof Error?e.message:'Enrollment failed.')}finally{setBusy('')}}
 const visible=projects.filter(p=>(!premium||p.latestVersion.accessTier!=='FREE')&&[p.title,p.module.title,p.latestVersion.difficulty].join(' ').toLowerCase().includes(search.toLowerCase()));
 if(loading)return <p>Loading projects…</p>;
 return <>{error&&<p role="alert">{error}</p>}<div className="project-grid">{visible.map(p=><article key={p.slug} className="project-card"><div className="tags"><span>{p.latestVersion.difficulty}</span><span>{p.latestVersion.accessTier==='FREE'?'Free':tierAllows(account?membership?.plan??'FREE':'FREE',p.latestVersion.accessTier)?p.latestVersion.accessTier+' unlocked':'🔒 '+p.latestVersion.accessTier}</span></div><h3>{p.title}</h3><p>{p.module.title} · {p.latestVersion.phases.length} phases · {p.latestVersion.phases.reduce((n,f)=>n+f._count.tasks,0)} tasks</p><div className="card-bottom">{tierAllows(account?membership?.plan??'FREE':'FREE',p.latestVersion.accessTier)?<button className="primary" disabled={!!busy} onClick={()=>void enroll(p.slug)}>{busy===p.slug?'Starting…':'Start project'}</button>:<a className="text-link" href="#subscriptions">Subscribe to unlock →</a>}</div></article>)}</div>{!error&&!visible.length&&<p>No published projects match your search.</p>}</>
}
export function MyProjects({account}:{account:Account}){
 const [items,setItems]=useState<Enrollment[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 useEffect(()=>{let live=true;api<Enrollment[]>('/enrollments').then(x=>{if(live)setItems(x)}).catch(e=>{if(live)setError(e.message)}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}},[account.id]);
 return <section className="panel"><h2>My projects</h2>{error&&<p role="alert">{error}</p>}{loading?<p>Loading…</p>:!items.length&&!error?<p>No enrolled projects yet.</p>:<div className="enrollment-list">{items.map(e=><div className="task-row" key={e.id}><div><strong>{e.project.title}</strong><p className="small">{e.version.difficulty.toLowerCase()} · Curriculum {e.version.number}</p></div><a href={'#learning/'+e.id} className="primary">Continue →</a></div>)}</div>}</section>
}
