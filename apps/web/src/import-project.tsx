import { useRef, useState } from 'react';
import { CheckCircle2, FileJson, Upload } from 'lucide-react';
import { api } from './api';
import './import-project.css';

type Preview = {
  title: string;
  slug: string;
  accessTier: string;
  difficulty: string;
  xp: number;
  validation: {
    valid: boolean;
    blockers: string[];
    warnings: string[];
    phaseCount: number;
    taskCount: number;
  };
};
type Phase = {
  title: string;
  tasks: {
    title: string;
    instructions: string;
    xp: number;
    checker?: string;
    verification?: { type: string; function?: string; cases?: unknown[] };
  }[];
};
type UploadState = {
  project: { guide?: { overview: string; outcome: string }; phases: Phase[] };
  preview: Preview;
};
const path = '/admin/projects/import';
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Cannot import the file.');
export function Outline({ phases }: { phases: Phase[] }) {
  return (
    <div className="json-outline">
      {phases.map((p, i) => (
        <details key={i}>
          <summary>
            {i + 1}. {p.title}{' '}
            <span>
              {p.tasks.length} {p.tasks.length === 1 ? 'task' : 'tasks'}
            </span>
          </summary>
          {p.tasks.map((t, j) => (
            <article key={j}>
              <strong>{t.title}</strong>
              <p className="small">
                {t.verification?.function ?? t.verification?.type ?? t.checker}{' '}
                {t.verification?.cases && ' · ' + t.verification.cases.length + ' cases'} · {t.xp} XP
              </p>
              <p className="json-instructions">{t.instructions}</p>
            </article>
          ))}
        </details>
      ))}
    </div>
  );
}
export function ImportProject({ onImported }: { onImported: (id: string) => Promise<void> }) {
  const [file, setFile] = useState<UploadState | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [source, setSource] = useState('');
  const input = useRef<HTMLInputElement>(null);
  async function previewText(text: string) {
    setFile(null);
    setError('');
    setBusy(true);
    try {
      if (new Blob([text]).size > 255 * 1024) throw new Error('Choose a JSON file up to 255 KB.');
      const project = JSON.parse(text.replace(/^\uFEFF/, ''));
      const preview = await api<Preview>(path, 'POST', { project, action: 'preview' });
      setFile({ project, preview });
    } catch (e) {
      setError(
        e instanceof SyntaxError
          ? 'Invalid JSON. Remove markdown fences and check the commas, quotes and brackets.'
          : errorText(e),
      );
    } finally {
      setBusy(false);
    }
  }
  async function upload(f?: File) {
    if (!f) return;
    setError('');
    setFile(null);
    setSource('');
    setBusy(true);
    try {
      if (f.size > 255 * 1024) throw new Error('Choose a JSON file up to 255 KB.');
      const text = await f.text();
      setSource(text);
      await previewText(text);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }
  async function save(action: 'draft' | 'publish') {
    if (!file || busy) return;
    setBusy(true);
    setError('');
    try {
      const { version } = await api<{ version: { id: string } }>(path, 'POST', {
        project: file.project,
        action,
      });
      setFile(null);
      setSource('');
      await onImported(version.id);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const preview = file?.preview;
  return (
    <section className="panel admin-fields json-import">
      <div className="admin-row">
        <h2>
          <FileJson size={19} /> Import project
        </h2>
        <div className="admin-actions">
          <a className="text-link" href="/curriculum-prompt.txt" download>
            AI prompt
          </a>
          <a className="text-link" href="/curriculum.schema.json" download>
            JSON schema
          </a>
        </div>
      </div>
      <p>Upload a React curriculum or paste JSON. Previewing never saves or publishes a project.</p>
      <div className="json-templates">
        <strong>Download an example</strong>
        <a href="/project-template.json" download>
          Storefront · Plus
        </a>
        <a href="/streaming-template.json" download>
          Video library · Pro
        </a>
      </div>
      <label>
        Project JSON
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          disabled={busy}
          onChange={(e) => void upload(e.target.files?.[0])}
        />
      </label>
      <details className="json-paste">
        <summary>Paste or edit JSON</summary>
        <textarea
          aria-label="Curriculum JSON source"
          spellCheck={false}
          rows={10}
          value={source}
          disabled={busy}
          onChange={(e) => {
            setSource(e.target.value);
            setFile(null);
            setError('');
          }}
        />
        <button disabled={busy || !source.trim()} onClick={() => void previewText(source)}>
          Validate & preview
        </button>
      </details>
      {busy && <p role="status">Checking project…</p>}
      {error && (
        <p className="admin-error" role="alert">
          {error}
        </p>
      )}
      {file && preview && (
        <div className="admin-validation">
          <h3>{preview.title}</h3>
          <p>
            {preview.slug} · {preview.difficulty} · {preview.accessTier} · {preview.xp} XP
          </p>
          {file.project.guide && <p>{file.project.guide.overview}</p>}
          <p>
            {preview.validation.phaseCount} phases · {preview.validation.taskCount} tasks
          </p>
          <Outline phases={file.project.phases} />
          {preview.validation.valid && (
            <p className="json-valid" role="status">
              <CheckCircle2 size={16} /> Publication checks passed
            </p>
          )}
          {preview.validation.blockers.map((text, i) => (
            <p key={i} className="admin-error">
              {text}
            </p>
          ))}
          {preview.validation.warnings.map((text) => (
            <p key={text}>{text}</p>
          ))}
          <div className="admin-actions">
            <button disabled={busy} onClick={() => void save('draft')}>
              Import as draft
            </button>
            <button
              className="primary"
              disabled={busy || !preview.validation.valid}
              onClick={() => void save('publish')}
            >
              <Upload size={15} /> Import and publish
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
