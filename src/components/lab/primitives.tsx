import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { sound } from '../../engine/sound';

/* ==========================================================================
   Wires: SVG connectors measured from real DOM anchors.
   Text NEVER lives in SVG. Anchors are any element with data-anchor="id".
   ========================================================================== */

export type Tone = 'amber' | 'steel' | 'crimson' | 'emerald' | 'muted';
export type Side = 'auto' | 'left' | 'right' | 'top' | 'bottom';

export interface WireSpec {
  from: string;
  to: string;
  tone: Tone;
  style?: 'solid' | 'dashed' | 'flow';
  fromSide?: Side;
  toSide?: Side;
  /** Hide arrowhead (e.g. for plain links) */
  plain?: boolean;
}

interface Pt {
  x: number;
  y: number;
}

function anchorPoint(r: DOMRect, host: DOMRect, side: Exclude<Side, 'auto'>, k = 1): Pt {
  // k = visual/layout scale (CSS zoom); SVG user units are layout px.
  const x0 = (r.left - host.left) / k;
  const y0 = (r.top - host.top) / k;
  const w = r.width / k;
  const h = r.height / k;
  switch (side) {
    case 'left':
      return { x: x0, y: y0 + h / 2 };
    case 'right':
      return { x: x0 + w, y: y0 + h / 2 };
    case 'top':
      return { x: x0 + w / 2, y: y0 };
    case 'bottom':
      return { x: x0 + w / 2, y: y0 + h };
  }
}

function pathFor(a: Pt, b: Pt, sa: Side, sb: Side): string {
  const vertical = sa === 'top' || sa === 'bottom';
  if (vertical) {
    const dy = Math.max(24, Math.abs(b.y - a.y) * 0.5) * (b.y >= a.y ? 1 : -1);
    return `M ${a.x} ${a.y} C ${a.x} ${a.y + dy}, ${b.x} ${b.y - dy}, ${b.x} ${b.y}`;
  }
  const dir = b.x >= a.x ? 1 : -1;
  const dx = Math.max(28, Math.abs(b.x - a.x) * 0.5) * dir;
  return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
}

const TONE_VAR: Record<Tone, string> = {
  amber: 'var(--amber)',
  steel: 'var(--steel)',
  crimson: 'var(--crimson)',
  emerald: 'var(--emerald)',
  muted: 'var(--ink-4)',
};

export function WireLayer({ hostRef, wires }: { hostRef: React.RefObject<HTMLElement | null>; wires: WireSpec[] }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [paths, setPaths] = useState<{ key: string; d: string; start: Pt; spec: WireSpec }[]>([]);
  const seen = useRef<Set<string>>(new Set());
  const fresh = useRef<Set<string>>(new Set());
  const wiresKey = JSON.stringify(wires);

  const measure = useCallback(() => {
    const host = hostRef.current;
    if (!host) return;
    const hr = host.getBoundingClientRect();
    const k = host.offsetWidth ? hr.width / host.offsetWidth || 1 : 1;
    const next: { key: string; d: string; start: Pt; spec: WireSpec }[] = [];
    for (const w of wires) {
      const fa = host.querySelector<HTMLElement>(`[data-anchor="${w.from}"]`);
      const ta = host.querySelector<HTMLElement>(`[data-anchor="${w.to}"]`);
      if (!fa || !ta) continue;
      const fr = fa.getBoundingClientRect();
      const tr = ta.getBoundingClientRect();
      if (fr.width === 0 && fr.height === 0) continue;
      let sa = w.fromSide ?? 'auto';
      let sb = w.toSide ?? 'auto';
      const fcx = fr.left + fr.width / 2;
      const tcx = tr.left + tr.width / 2;
      if (sa === 'auto') sa = tcx >= fcx ? 'right' : 'left';
      if (sb === 'auto') sb = tcx >= fcx ? 'left' : 'right';
      const a = anchorPoint(fr, hr, sa as Exclude<Side, 'auto'>, k);
      const b = anchorPoint(tr, hr, sb as Exclude<Side, 'auto'>, k);
      next.push({ key: `${w.from}->${w.to}`, d: pathFor(a, b, sa, sb), start: a, spec: w });
    }
    setPaths(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostRef, wiresKey]);

  // Track which wires are new so they draw in once.
  useLayoutEffect(() => {
    const nowKeys = new Set(wires.map((w) => `${w.from}->${w.to}`));
    fresh.current = new Set([...nowKeys].filter((k) => !seen.current.has(k)));
    seen.current = nowKeys;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wiresKey]);

  // Re-measure every frame for a short window so wires follow CSS transitions.
  useLayoutEffect(() => {
    let raf = 0;
    const until = performance.now() + 1100;
    const tick = () => {
      measure();
      if (performance.now() < until) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [measure]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(host);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [hostRef, measure]);

  return (
    <svg className="wires" aria-hidden="true">
      <defs>
        {(Object.keys(TONE_VAR) as Tone[]).map((t) => (
          <marker
            key={t}
            id={`${uid}-${t}`}
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="11"
            markerHeight="11"
            markerUnits="userSpaceOnUse"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10 z" style={{ fill: TONE_VAR[t] }} />
          </marker>
        ))}
      </defs>
      {paths.map((p) => {
        const isFresh = fresh.current.has(p.key) && (p.spec.style ?? 'solid') === 'solid';
        const cls = ['wire', p.spec.tone, p.spec.style === 'dashed' ? 'dashed' : '', p.spec.style === 'flow' ? 'flow' : '', isFresh ? 'draw' : '']
          .filter(Boolean)
          .join(' ');
        return (
          <g key={p.key}>
            <path
              className={cls}
              d={p.d}
              pathLength={isFresh ? 1 : undefined}
              markerEnd={p.spec.plain ? undefined : `url(#${uid}-${p.spec.tone})`}
            />
            <circle className="wire-dot" cx={p.start.x} cy={p.start.y} r="4" style={{ fill: TONE_VAR[p.spec.tone] }} />
          </g>
        );
      })}
    </svg>
  );
}

/* ==========================================================================
   PTE flags, PTE rows, process cards, physical frames
   ========================================================================== */

export type FlagKey = 'V' | 'R' | 'W' | 'X' | 'U' | 'COW';
export type Bits = Record<FlagKey, 0 | 1>;
export const FLAG_ORDER: FlagKey[] = ['V', 'R', 'W', 'X', 'U', 'COW'];

/** bits('VRWU') / bits('VRUC') — 'C' means COW */
export function bits(spec: string): Bits {
  return {
    V: spec.includes('V') ? 1 : 0,
    R: spec.includes('R') ? 1 : 0,
    W: spec.includes('W') ? 1 : 0,
    X: spec.includes('X') ? 1 : 0,
    U: spec.includes('U') ? 1 : 0,
    COW: spec.includes('C') ? 1 : 0,
  };
}

const FLAG_TITLE: Record<FlagKey, string> = {
  V: 'Valid',
  R: 'Readable',
  W: 'Writable',
  X: 'Executable',
  U: 'User-accessible',
  COW: 'PTE_COW — RSW bit 8 (software)',
};

export function Flags({ value, bad = [], show = FLAG_ORDER }: { value: Bits; bad?: FlagKey[]; show?: FlagKey[] }) {
  const prev = useRef<Bits>(value);
  const [flash, setFlash] = useState<{ keys: FlagKey[]; n: number }>({ keys: [], n: 0 });

  useEffect(() => {
    const changed = show.filter((k) => prev.current[k] !== value[k]);
    prev.current = value;
    if (changed.length) {
      setFlash((f) => ({ keys: changed, n: f.n + 1 }));
      const t = window.setTimeout(() => setFlash((f) => ({ keys: [], n: f.n })), 950);
      return () => window.clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.V, value.R, value.W, value.X, value.U, value.COW]);

  return (
    <div className="flags" role="list" aria-label="PTE flags">
      {show.map((k) => {
        const on = value[k] === 1;
        const cls = [
          'flag',
          k.toLowerCase(),
          on ? 'on' : '',
          bad.includes(k) ? 'bad' : '',
          flash.keys.includes(k) ? 'flash' : '',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <span
            role="listitem"
            key={`${k}-${flash.keys.includes(k) ? flash.n : 0}`}
            className={cls}
            data-gloss={`flag-${k.toLowerCase()}`}
            aria-label={`${FLAG_TITLE[k]} ${on ? 'on' : 'off'}`}
          >
            {k}
          </span>
        );
      })}
    </div>
  );
}

export function Pte({
  anchor,
  va,
  tag,
  value,
  bad,
  tone,
  side = 'right',
  show,
}: {
  anchor: string;
  va: string;
  tag?: string;
  value: Bits;
  bad?: FlagKey[];
  tone?: 'hot' | 'bad' | 'good';
  side?: 'left' | 'right';
  show?: FlagKey[];
}) {
  const dot = <span className="pte-ppn" data-anchor={anchor} />;
  return (
    <div className={`pte ${tone ?? ''}`}>
      <div className="pte-top">
        {side === 'left' && dot}
        <span className="pte-va" style={{ flex: 1, textAlign: side === 'left' ? 'right' : 'left' }}>
          {va}
          {tag && <small>{tag}</small>}
        </span>
        {side === 'right' && dot}
      </div>
      <Flags value={value} bad={bad} show={show} />
    </div>
  );
}

export function Proc({
  who,
  name,
  sub,
  state = 'live',
  children,
  ghostText = 'Not forked yet',
}: {
  who: 'parent' | 'child';
  name: string;
  sub?: string;
  state?: 'live' | 'ghost' | 'gone';
  children?: React.ReactNode;
  ghostText?: string;
}) {
  return (
    <div className={`proc ${who} ${state === 'ghost' ? 'ghost' : ''} ${state === 'gone' ? 'gone' : ''}`}>
      <div className="proc-head" data-gloss={who === 'parent' ? 'p1' : 'p2'}>
        <span className="proc-name">{name}</span>
        {sub && <span className="proc-sub">{sub}</span>}
      </div>
      {state === 'ghost' ? <div className="proc-sub" style={{ padding: '18px 0', textAlign: 'center' }}>{ghostText}</div> : children}
    </div>
  );
}

export function RefBadge({ n }: { n: number }) {
  const prev = useRef(n);
  const [k, setK] = useState(0);
  useEffect(() => {
    if (prev.current !== n) {
      prev.current = n;
      setK((x) => x + 1);
    }
  }, [n]);
  return (
    <span key={k} data-gloss="refcount" className={`ref ${n >= 2 ? 'two' : ''} ${n <= 0 ? 'zero' : ''} ${k ? 'flash' : ''}`}>
      ref {n}
    </span>
  );
}

export type FrameState = 'shared' | 'private' | 'bad' | 'freed' | 'good' | 'dim' | undefined;

export function Frame({
  anchor,
  pa,
  tag,
  value,
  refcount,
  state,
}: {
  anchor: string;
  pa: string;
  tag?: string;
  value: React.ReactNode;
  refcount?: number;
  state?: FrameState;
}) {
  return (
    <div className={`frame ${state ?? ''}`} data-anchor={anchor}>
      <div className="frame-top">
        <span className="frame-pa" data-gloss={pa}>PA {pa}</span>
        {refcount !== undefined && <RefBadge n={refcount} />}
      </div>
      <div className="frame-val">{value}</div>
      {tag && <div className="frame-tag">{tag}</div>}
    </div>
  );
}

/** Highlightable code listing for lab stages (one line per string). */
export function Listing({ lines, marks = {} }: { lines: string[]; marks?: Record<number, 'on' | 'bad' | 'good' | 'dim'> }) {
  return (
    <pre className="listing">
      {lines.map((l, i) => (
        <span key={i} className={`ln ${marks[i] ?? ''}`}>
          {l || ' '}
        </span>
      ))}
    </pre>
  );
}

/* ==========================================================================
   Action button (lab rail) — big, tactile, one job each
   ========================================================================== */

export function Act({
  icon,
  label,
  sub,
  onClick,
  state,
  variant,
  on,
  disabled,
  compact,
}: {
  icon: React.ReactNode;
  label: string;
  sub?: string;
  onClick: () => void;
  /** 'do' pulses = the thing to press next. 'done' = already pressed. */
  state?: 'do' | 'done';
  variant?: 'danger' | 'fix';
  on?: boolean;
  disabled?: boolean;
  /** Smaller button; the sub-line only shows while the button is on. */
  compact?: boolean;
}) {
  const cls = ['act', state ?? '', variant ?? '', on ? 'on' : '', compact ? 'compact' : ''].filter(Boolean).join(' ');
  const showSub = sub && (!compact || on);
  return (
    <button type="button" className={cls} onClick={onClick} disabled={disabled} aria-pressed={on}>
      <span className="act-key">{icon}</span>
      <span className="act-label">
        {label}
        {showSub && <small>{sub}</small>}
      </span>
    </button>
  );
}

/* ==========================================================================
   Lab shell: narration rail (left) + stage (right) + console line
   ========================================================================== */

export interface LabConsole {
  text: React.ReactNode;
  tone?: 'bad' | 'good';
}

export function useLab<S>(total: number, init: (step: number) => S) {
  const [step, setStep] = useState(0);
  const [max, setMax] = useState(0);
  const [s, setS] = useState<S>(() => init(0));
  const timers = useRef<number[]>([]);

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  const go = (i: number) => {
    const n = Math.max(0, Math.min(total - 1, i));
    clearTimers();
    setStep(n);
    setMax((m) => Math.max(m, n));
    setS(init(n));
  };

  /** schedule a state update after ms (cancelled on step change) */
  const later = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  useEffect(() => clearTimers, []);

  return { step, max, s, setS, go, later };
}

export function LabShell({
  step,
  total,
  max,
  onJump,
  kicker,
  kickerTone,
  title,
  body,
  controlsLabel = 'Do this',
  controls,
  cta,
  stageTone,
  console: con,
  wires = [],
  children,
}: {
  step: number;
  total: number;
  max: number;
  onJump: (i: number) => void;
  kicker: string;
  kickerTone?: 'crimson' | 'emerald' | 'steel';
  title: string;
  body: React.ReactNode;
  controlsLabel?: string;
  controls: React.ReactNode;
  cta: { label: string; onClick: () => void; enabled: boolean; hint?: string };
  stageTone?: 'danger' | 'fixed';
  console: LabConsole;
  wires?: WireSpec[];
  children: React.ReactNode;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef(cta);
  ctaRef.current = cta;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      if (e.key === 'Enter' && ctaRef.current.enabled) {
        e.preventDefault();
        ctaRef.current.onClick();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <section className="lab enter" key={step}>
      <div className="lab-rail">
        <div className="lab-progress">
          <span className="count">
            {String(step + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
          </span>
          <div className="lab-ticks" role="tablist" aria-label="Lab steps">
            {Array.from({ length: total }).map((_, i) => (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={i === step}
                aria-label={`Step ${i + 1}`}
                disabled={i > max}
                className={i === step ? 'on' : i <= max ? 'done' : ''}
                onClick={() => {
                  sound.click();
                  onJump(i);
                }}
              />
            ))}
          </div>
        </div>

        <span className={`kicker ${kickerTone ?? ''}`}>{kicker}</span>
        <h2 className="headline">{title}</h2>
        <div className="body">{body}</div>

        <div className="lab-controls">
          <span className="lab-controls-label">{controlsLabel}</span>
          {controls}
        </div>

        <div className="lab-cta">
          <button
            type="button"
            className="btn btn-lg btn-primary btn-block"
            disabled={!cta.enabled}
            onClick={() => {
              cta.onClick();
            }}
            style={{ justifyContent: 'space-between' }}
          >
            <span>{cta.label}</span>
            <ArrowRight size={20} />
          </button>
          <div className="row between gap-sm">
            {step > 0 ? (
              <button
                type="button"
                className="btn btn-sm btn-quiet"
                onClick={() => {
                  sound.click();
                  onJump(step - 1);
                }}
              >
                <ArrowLeft size={16} /> Previous step
              </button>
            ) : (
              <span />
            )}
            <span className="lab-cta-hint">{cta.enabled ? 'Enter ↵' : cta.hint ?? 'Run the experiment first'}</span>
          </div>
        </div>
      </div>

      <div className={`stage ${stageTone ?? ''}`}>
        <div className="stage-body" ref={hostRef}>
          {children}
          <WireLayer hostRef={hostRef} wires={wires} />
        </div>
        <div className={`stage-console ${con.tone ?? ''}`} aria-live="polite">
          <span className="prompt">{con.tone === 'bad' ? '✗' : con.tone === 'good' ? '✓' : '›'}</span>
          <span className="line" key={typeof con.text === 'string' ? con.text : 'node'}>
            {con.text}
          </span>
        </div>
      </div>
    </section>
  );
}
