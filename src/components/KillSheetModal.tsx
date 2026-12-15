import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { TEN_LAWS_OF_A3 } from '../courses/os-a3/killRun';

/** Render `code` spans inside law text written with backticks. */
function withCode(text: string) {
  return text.split(/(`[^`]+`)/g).map((p, i) =>
    p.startsWith('`') && p.endsWith('`') ? (
      <code className="inline-code" key={i}>
        {p.slice(1, -1)}
      </code>
    ) : (
      <React.Fragment key={i}>{p}</React.Fragment>
    )
  );
}

export function KillSheetModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="RISC-V Sv39 and COW Fork Key Rules">
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="row between gap-md" style={{ alignItems: 'flex-start', marginBottom: 20 }}>
          <div className="stack gap-xs">
            <span className="kicker">Quick reference · RISC-V Sv39 &amp; COW Fork</span>
            <h2 className="headline">Key Rules: COW Fork &amp; 2 MB Superpages</h2>
          </div>
          <button ref={closeRef} className="btn btn-sm btn-ghost" onClick={onClose} aria-label="Close">
            <X size={17} /> Close <span className="muted mono" style={{ fontSize: '0.875rem' }}>Esc</span>
          </button>
        </div>

        <div className="laws">
          {TEN_LAWS_OF_A3.map((item) => (
            <div className="law" key={item.num}>
              <span className="law-num">{item.num}</span>
              <div style={{ minWidth: 0 }}>
                <div className="law-title">{item.title}</div>
                <div className="law-text">{withCode(item.law)}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
