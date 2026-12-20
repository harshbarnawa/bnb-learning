import {useRef,useState} from 'react';
import {FileJson,Upload} from 'lucide-react';
import {api} from './api';

type Preview={
  title:string; slug:string; accessTier:string;
  validation:{valid:boolean;blockers:string[];warnings:string[];phaseCount:number;taskCount:number};
};
type UploadState={project:unknown;preview:Preview};
const path='/admin/projects/import';
const errorText=(e:unknown)=>e instanceof Error?e.message:'Cannot import the file.';

export function ImportProject({onImported}:{onImported:(id:string)=>Promise<void>}){
  const [file,setFile]=useState<UploadState|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const input=useRef<HTMLInputElement>(null);
  async function previewFile(upload?:File){
    setFile(null);setError('');
    if(!upload)return;
    setBusy(true);
    try{
      if(upload.size>255*1024)throw new Error('Choose a JSON file up to 255 KB.');
      const project:unknown=JSON.parse((await upload.text()).replace(/^\uFEFF/,''));
      const preview=await api<Preview>(path,'POST',{project,action:'preview'});
      setFile({project,preview});
    }catch(e){
      setError(e instanceof SyntaxError?'Invalid JSON. Check the quotes, commas and brackets.':errorText(e));
      if(input.current)input.current.value='';
    }finally{setBusy(false)}
  }
  async function save(action:'draft'|'publish'){
    if(!file||busy)return;
    setBusy(true);setError('');
    try{
      const {version}=await api<{version:{id:string}}>(path,'POST',{project:file.project,action});
      setFile(null);
      if(input.current)input.current.value='';
      await onImported(version.id);
    }catch(e){setError(errorText(e))}finally{setBusy(false)}
  }
  const preview=file?.preview;
  return <section className="panel admin-fields">
    <div className="import-row"><h2><FileJson size={19}/> Import project</h2>
      <a className="text-link" href="/project-template.json" download>Download JSON template ↓</a></div>
    <p>Upload a project with its module, phases, tasks and XP. Review the checks before publishing.</p>
    <label>Project JSON<input ref={input} type="file" accept=".json,application/json" disabled={busy}
      onChange={e=>void previewFile(e.target.files?.[0])}/></label>
    {busy&&<p role="status">Processing project…</p>}
    {error&&<p className="admin-error" role="alert">{error}</p>}
    {preview&&<div className="admin-validation">
      <h3>{preview.title}</h3><p>{preview.slug} · {preview.accessTier} · {preview.validation.phaseCount} phases · {preview.validation.taskCount} tasks</p>
      {preview.validation.blockers.map(text=><p key={text} className="admin-error">{text}</p>)}
      {preview.validation.warnings.map(text=><p key={text}>{text}</p>)}
      <div className="admin-actions">
        <button disabled={busy} onClick={()=>void save('draft')}>Import as draft</button>
        <button className="primary" disabled={busy||!preview.validation.valid} onClick={()=>void save('publish')}><Upload size={15}/> Import and publish</button>
      </div>
    </div>}
  </section>;
}
