import React from 'react';
import { Bits, FlagKey, Frame, FrameState, Proc, Pte, Tone, WireSpec } from './primitives';

/* Shared P1 | RAM | P2 memory map used by the COW, fault and copyout labs. */

export interface PteS {
  id: string;
  va: string;
  tag?: string;
  bits: Bits;
  bad?: FlagKey[];
  tone?: 'hot' | 'bad' | 'good';
  /** frame id this PTE points at */
  to?: string;
  wire?: Tone;
  wireStyle?: 'solid' | 'dashed' | 'flow';
}

export interface ProcS {
  name: string;
  sub?: string;
  state: 'live' | 'ghost' | 'gone';
  ptes: PteS[];
  ghostText?: string;
}

export interface FrameS {
  id: string;
  pa: string;
  tag?: string;
  value: React.ReactNode;
  ref?: number;
  state?: FrameState;
}

export interface MemS {
  p1: ProcS;
  p2?: ProcS;
  frames: FrameS[];
  event?: { text: string; tone?: 'bad' | 'good' };
}

export function memWires(m: MemS): WireSpec[] {
  const out: WireSpec[] = [];
  const add = (key: 'p1' | 'p2', p?: ProcS) => {
    if (!p || p.state === 'ghost') return;
    for (const pte of p.ptes) {
      if (!pte.to) continue;
      const gone = p.state === 'gone';
      out.push({
        from: `${key}-${pte.id}`,
        to: `f-${pte.to}`,
        tone: gone ? 'muted' : pte.wire ?? (key === 'p1' ? 'amber' : 'steel'),
        style: gone ? 'dashed' : pte.wireStyle ?? 'solid',
      });
    }
  };
  add('p1', m.p1);
  add('p2', m.p2);
  return out;
}

function ProcView({ k, p }: { k: 'p1' | 'p2'; p: ProcS }) {
  return (
    <Proc who={k === 'p1' ? 'parent' : 'child'} name={p.name} sub={p.sub} state={p.state} ghostText={p.ghostText}>
      {p.ptes.map((pte) => (
        <Pte
          key={pte.id}
          anchor={`${k}-${pte.id}`}
          va={pte.va}
          tag={pte.tag}
          value={pte.bits}
          bad={pte.bad}
          tone={pte.tone}
          side={k === 'p1' ? 'right' : 'left'}
        />
      ))}
    </Proc>
  );
}

export function MemMap({ m }: { m: MemS }) {
  return (
    <>
      <div style={{ minHeight: 40, display: 'flex', justifyContent: 'center' }}>
        {m.event && (
          <span key={m.event.text} className={`event ${m.event.tone ?? ''}`}>
            {m.event.text}
          </span>
        )}
      </div>
      <div className={`memmap ${m.p2 ? '' : 'two'}`}>
        <div className="memcol">
          <span className="memcol-label" data-gloss="page table">Page table</span>
          <ProcView k="p1" p={m.p1} />
        </div>
        <div className="memcol">
          <span className="memcol-label" data-gloss="physical ram" style={{ textAlign: 'center' }}>
            Physical RAM
          </span>
          {m.frames.map((f) => (
            <Frame key={f.id} anchor={`f-${f.id}`} pa={f.pa} tag={f.tag} value={f.value} refcount={f.ref} state={f.state} />
          ))}
        </div>
        {m.p2 && (
          <div className="memcol">
            <span className="memcol-label" data-gloss="page table" style={{ textAlign: 'right' }}>
              Page table
            </span>
            <ProcView k="p2" p={m.p2} />
          </div>
        )}
      </div>
    </>
  );
}
