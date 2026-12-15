import React, { useEffect, useRef, useState } from 'react';
import { GlossaryEntry, lookupGlossary } from '../courses/os-a3/glossary';

interface TipState {
  entry: GlossaryEntry;
  x: number;
  y: number;
}

/** Extract the word + adjacent 2-word phrase right under the mouse pointer inside any text node */
function wordAtPoint(x: number, y: number): { word: string; prevPhrase: string; nextPhrase: string } | null {
  let node: Node | null = null;
  let offset = 0;

  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };

  if (typeof doc.caretRangeFromPoint === 'function') {
    const range = doc.caretRangeFromPoint(x, y);
    if (!range) return null;
    node = range.startContainer;
    offset = range.startOffset;
  } else if (typeof doc.caretPositionFromPoint === 'function') {
    const pos = doc.caretPositionFromPoint(x, y);
    if (!pos) return null;
    node = pos.offsetNode;
    offset = pos.offset;
  } else {
    return null;
  }

  if (!node || node.nodeType !== Node.TEXT_NODE) return null;
  const text = node.textContent ?? '';
  if (!text.trim() || offset > text.length) return null;

  // Check cursor is actually close to the text rect (prevents firing on empty container whitespace)
  try {
    const r = document.createRange();
    const s = Math.max(0, Math.min(offset, text.length - 1));
    r.setStart(node, s);
    r.setEnd(node, Math.min(text.length, s + 1));
    const rect = r.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return null;
    if (Math.abs(x - (rect.left + rect.width / 2)) > 26 || Math.abs(y - (rect.top + rect.height / 2)) > 22) {
      return null;
    }
  } catch {
    return null;
  }

  const isTok = (ch: string) => /[A-Za-z0-9_.*()[\]=<>/-]/.test(ch);
  let start = offset;
  let end = offset;
  if (start > 0 && !isTok(text[start] ?? '') && isTok(text[start - 1] ?? '')) start--;
  while (start > 0 && isTok(text[start - 1])) start--;
  while (end < text.length && isTok(text[end])) end++;
  const word = text.slice(start, end);
  if (!word) return null;

  // Also grab previous / next word for 2-word concepts like "page table", "user mode", "2 MB", "4 KB"
  let pEnd = start;
  while (pEnd > 0 && /\s/.test(text[pEnd - 1])) pEnd--;
  let pStart = pEnd;
  while (pStart > 0 && isTok(text[pStart - 1])) pStart--;
  const prevWord = text.slice(pStart, pEnd);

  let nStart = end;
  while (nStart < text.length && /\s/.test(text[nStart])) nStart++;
  let nEnd = nStart;
  while (nEnd < text.length && isTok(text[nEnd])) nEnd++;
  const nextWord = text.slice(nStart, nEnd);

  return {
    word,
    prevPhrase: prevWord ? `${prevWord} ${word}` : '',
    nextPhrase: nextWord ? `${word} ${nextWord}` : '',
  };
}

/**
 * Universal Hover-to-Understand Glossary Overlay:
 * Hover ANY OS/xv6/RISC-V term, code identifier, hex address, PTE bit chip, or diagram block
 * anywhere on the page to see a plain-English explanation immediately.
 */
export function HoverGlossary({ enabled }: { enabled: boolean }) {
  const [tip, setTip] = useState<TipState | null>(null);
  const lastTermRef = useRef<string>('');
  const hideTimerRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled) {
      setTip(null);
      return;
    }

    const onMove = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      // Don't pop up over editable text inputs/textareas while typing answers
      if (target.closest('input, textarea, .gloss-tip')) {
        return;
      }

      // 1. Check explicit data-gloss attribute on hovered element or ancestor
      const glossEl = target.closest<HTMLElement>('[data-gloss]');
      let entry: GlossaryEntry | null = null;
      if (glossEl) {
        const key = glossEl.dataset.gloss ?? '';
        entry = lookupGlossary(key);
      }

      // 2. Otherwise inspect the exact word/phrase right under the pointer
      if (!entry) {
        const hit = wordAtPoint(e.clientX, e.clientY);
        if (hit) {
          entry =
            lookupGlossary(hit.word, hit.nextPhrase) ??
            lookupGlossary(hit.word, hit.prevPhrase) ??
            lookupGlossary(hit.word);
        }
      }

      // 3. Also check inline <code> elements directly (e.g., <code>scause = 15</code>)
      if (!entry) {
        const codeEl = target.closest('code');
        if (codeEl && codeEl.textContent && codeEl.textContent.length < 36) {
          entry = lookupGlossary(codeEl.textContent);
        }
      }

      if (entry) {
        window.clearTimeout(hideTimerRef.current);
        lastTermRef.current = entry.term;
        setTip({ entry, x: e.clientX, y: e.clientY });
      } else if (lastTermRef.current) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = window.setTimeout(() => {
          lastTermRef.current = '';
          setTip(null);
        }, 90);
      }
    };

    const onLeave = () => {
      window.clearTimeout(hideTimerRef.current);
      lastTermRef.current = '';
      setTip(null);
    };

    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('scroll', onLeave, { passive: true });
    window.addEventListener('blur', onLeave);
    return () => {
      window.clearTimeout(hideTimerRef.current);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('scroll', onLeave);
      window.removeEventListener('blur', onLeave);
    };
  }, [enabled]);

  if (!tip) return null;

  const z = parseFloat(getComputedStyle(document.documentElement).zoom || '1') || 1;
  const cx = tip.x / z;
  const cy = tip.y / z;
  const vw = (typeof window !== 'undefined' ? window.innerWidth : 1280) / z;
  const vh = (typeof window !== 'undefined' ? window.innerHeight : 800) / z;
  const tipW = 350;
  const tipH = tip.entry.inExam ? 175 : 120;

  let left = cx + 16;
  if (left + tipW > vw - 14) left = Math.max(14, cx - tipW - 16);
  let top = cy + 16;
  if (top + tipH > vh - 14) top = Math.max(14, cy - tipH - 16);

  return (
    <div
      className="gloss-tip"
      role="tooltip"
      style={{ left, top, width: tipW }}
    >
      <div className="gloss-term">{tip.entry.term}</div>
      <div className="gloss-plain">{tip.entry.plain}</div>
      {tip.entry.inExam && (
        <div className="gloss-exam">
          <b>In practice</b> {tip.entry.inExam}
        </div>
      )}
    </div>
  );
}
