import { useEffect,useState } from 'react';
import { api } from './account';
import type { Account } from './account';
type CatalogProject={slug:string;title:string;module:{title:string};latestVersion:{number:number;difficulty:string;accessTier:string;phases:{title:string;position:number;_count:{tasks:number}}[]}};
type Enrollment={id:string;project:{slug:string;title:string};version:{number:number;difficulty:string;accessTier:string}};
type Roadmap={id:string;project:{title:string};version:{number:number;phases:{id:string;title:string;tasks:{id:string;title:string;xp:number}[]}[]}};
export function Catalog({account,premium,search,onSignIn}:{account:Account|null;premium:boolean;search:string;onSignIn:()=>void}){
 const [projects,setProjects]=useState<CatalogProject[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState('');
 useEffect(()=>{let live=true;api<CatalogProject[]>('/projects').then(p=>{if(live)setProjects(p)}).catch(e=>{if(live)setError(e.message)}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}},[]);
 async function enroll(slug:string){if(!account){onSignIn();return;}setBusy(slug);setError('');try{await api('/projects/'+encodeURIComponent(slug)+'/enroll','POST');location.hash='dashboard'}catch(e){setError(e instanceof Error?e.message:'Enrollment failed.')}finally{setBusy('')}}
 const visible=projects.filter(p=>(!premium||p.latestVersion.accessTier!=='FREE')&&[p.title,p.module.title,p.latestVersion.difficulty].join(' ').toLowerCase().includes(search.toLowerCase()));
 if(loading)return <p>Loading projects…</p>;
 return <>{error&&<p role="alert">{error}</p>}<div className="project-grid">{visible.map(p=><article key={p.slug} className="project-card"><div className="tags"><span>{p.latestVersion.difficulty}</span><span>{p.latestVersion.accessTier==='FREE'?'Free':'🔒 Premium'}</span></div><h3>{p.title}</h3><p>{p.module.title} · {p.latestVersion.phases.length} phases · {p.latestVersion.phases.reduce((n,f)=>n+f._count.tasks,0)} tasks</p><div className="card-bottom">{p.latestVersion.accessTier==='FREE'?<button className="primary" disabled={!!busy} onClick={()=>void enroll(p.slug)}>{busy===p.slug?'Starting…':'Start project'}</button>:<a className="text-link" href="#subscriptions">Subscribe to unlock →</a>}</div></article>)}</div>{!error&&!visible.length&&<p>No published projects match your search.</p>}</>
}
export function MyProjects({account}:{account:Account}){
 const [items,setItems]=useState<Enrollment[]>([]),[roadmap,setRoadmap]=useState<Roadmap|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 useEffect(()=>{let live=true;api<Enrollment[]>('/enrollments').then(x=>{if(live)setItems(x)}).catch(e=>{if(live)setError(e.message)}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}},[account.id]);
 async function open(id:string){setError('');try{setRoadmap(await api<Roadmap>('/enrollments/'+encodeURIComponent(id)))}catch(e){setError(e instanceof Error?e.message:'Could not load project.')}}
 return <section className="panel"><h2>My projects</h2>{error&&<p role="alert">{error}</p>}{loading?<p>Loading…</p>:!items.length?<p>No enrolled projects yet.</p>:<div className="task-list">{items.map(e=><div className="task-row" key={e.id}><span>{e.project.title}</span><button onClick={()=>void open(e.id)}>View roadmap</button></div>)}</div>}{roadmap&&<div className="panel"><h3>{roadmap.project.title}</h3><p>Curriculum version {roadmap.version.number}. Verification and task access are not connected yet.</p>{roadmap.version.phases.map(p=><div key={p.id}><h3>{p.title}</h3>{p.tasks.map(t=><div className="task-row" key={t.id}><span>{t.title}</span><small>{t.xp} XP available after verification</small></div>)}</div>)}<button onClick={()=>setRoadmap(null)}>Close roadmap</button></div>}</section>
}
