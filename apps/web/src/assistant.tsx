import { useState } from 'react';
import { Sparkles, PanelRightClose, PanelRightOpen, ArrowUp, FileCode2 } from 'lucide-react';
export function AssistantPanel({ task }: { task: string }) {
  const [open, setOpen] = useState(() => window.matchMedia('(min-width: 1320px)').matches);
  return (
    <div className={'assistant-wrap ' + (open ? 'expanded' : '')}>
      <button
        className="assistant-launch"
        aria-expanded={open}
        aria-controls="assistant"
        onClick={() => setOpen(!open)}
      >
        <PanelRightOpen size={18} /> BNB AI
      </button>
      {open && (
        <aside
          className="assistant"
          id="assistant"
          aria-label="BNB AI preview"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
          }}
        >
          <div className="line">
            <Sparkles size={17} />
            <b>BNB AI</b>
            <button
              aria-label="Close AI panel"
              autoFocus={!window.matchMedia('(min-width: 1320px)').matches}
              onClick={() => setOpen(false)}
            >
              <PanelRightClose size={17} />
            </button>
          </div>
          <div className="context">
            <FileCode2 size={15} />
            {task}
          </div>
          <div className="ai-empty">
            <Sparkles size={28} />
            <h3>Project assistant</h3>
            <strong>Coming soon</strong>
            <p>In a future release, ask for a hint, an explanation or help with a failed check.</p>
          </div>
          <div className="composer">
            <textarea disabled placeholder="Ask about this task…" aria-label="Ask BNB AI" rows={2} />
            <button disabled aria-label="Send question">
              <ArrowUp size={16} />
            </button>
          </div>
          <small>Preview only. No messages are sent.</small>
        </aside>
      )}
    </div>
  );
}
