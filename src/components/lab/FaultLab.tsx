import React from 'react';
import { Bug, Eye, LogOut, MapPinOff, Pencil, ShieldCheck } from 'lucide-react';
import { sound } from '../../engine/sound';
import { Act, Bits, FlagKey, Flags, LabConsole, LabShell, Listing, Tone, WireSpec, bits, useLab } from './primitives';
import { MemMap, MemS, memWires } from './MemMap';
import './faultCopyout.css';

interface LabProps {
  onInteract: () => void;
  onFinished: () => void;
}

/* ==========================================================================
   Beat 1 — usertrap() decoder
   ========================================================================== */

type Scn = 'store' | 'load' | 'maxva' | 'text';
type NodeId = 'instr' | 'scause' | 'maxva' | 'pte' | 'notrap' | 'killed' | 'handled';

interface ScnSpec {
  code: string;
  kind: string;
  scause: string | null;
  stval: string;
  va: string;
  vaOk: boolean;
  pte: Bits;
  pteBad: FlagKey[];
  pteOk: boolean;
  path: NodeId[];
  console: LabConsole;
}

const SCN: Record<Scn, ScnSpec> = {
  store: {
    code: 'buf[0] = 42',
    kind: 'store to a COW page',
    scause: '15',
    stval: '0x3000',
    va: '0x3000',
    vaOk: true,
    pte: bits('VRUC'),
    pteBad: [],
    pteOk: true,
    path: ['instr', 'scause', 'maxva', 'pte', 'handled'],
    console: {
      text: 'scause 15, va = r_stval() = 0x3000 < MAXVA, PTE has V, U, COW → cowfault() returns 0 → the store re-runs.',
      tone: 'good',
    },
  },
  load: {
    code: 'x = buf[0]',
    kind: 'load from a COW page',
    scause: null,
    stval: '—',
    va: '0x3000',
    vaOk: true,
    pte: bits('VRUC'),
    pteBad: [],
    pteOk: true,
    path: ['instr', 'scause', 'notrap'],
    console: { text: 'R=1, so the load just reads the shared frame. COW pages only fault on writes.', tone: 'good' },
  },
  maxva: {
    code: '*(char*)MAXVA = 1',
    kind: 'store past the top',
    scause: '15',
    stval: '0x4000000000',
    va: '0x4000000000',
    vaOk: false,
    pte: bits(''),
    pteBad: [],
    pteOk: false,
    path: ['instr', 'scause', 'maxva', 'killed'],
    console: {
      text: 'va ≥ MAXVA (1L << 38) → return -1 BEFORE walk(). walk() panics on an out-of-range va, so this check comes first.',
      tone: 'bad',
    },
  },
  text: {
    code: '*(char*)main = 1',
    kind: 'store into read-only TEXT',
    scause: '15',
    stval: '0x0000',
    va: '0x0000',
    vaOk: true,
    pte: bits('VRXU'),
    pteBad: ['COW'],
    pteOk: false,
    path: ['instr', 'scause', 'maxva', 'pte', 'killed'],
    console: { text: 'PTE has COW = 0: a real write to a read-only page. cowfault() returns -1 → setkilled(p).', tone: 'bad' },
  },
};

const EDGES: [NodeId, NodeId, 'h' | 'v'][] = [
  ['instr', 'scause', 'h'],
  ['scause', 'maxva', 'h'],
  ['maxva', 'pte', 'h'],
  ['scause', 'notrap', 'v'],
  ['maxva', 'killed', 'v'],
  ['pte', 'killed', 'v'],
  ['pte', 'handled', 'v'],
];

function nodeState(id: NodeId, scn: Scn | null, lit: number): string {
  if (!scn) return '';
  const spec = SCN[scn];
  const idx = spec.path.indexOf(id);
  if (idx < 0) return 'off';
  if (idx > lit) return '';
  if (id === 'killed') return 'bad';
  if (id === 'handled' || id === 'notrap') return 'good';
  if (id === 'maxva' && !spec.vaOk) return 'bad';
  if (id === 'pte' && !spec.pteOk) return 'bad';
  return 'active';
}

function pipeWires(scn: Scn | null, lit: number): WireSpec[] {
  return EDGES.map(([a, b, dir]) => {
    let tone: Tone = 'muted';
    let style: WireSpec['style'] = 'dashed';
    if (scn) {
      const path = SCN[scn].path;
      const ia = path.indexOf(a);
      const ib = path.indexOf(b);
      if (ia >= 0 && ib === ia + 1 && ib <= lit) {
        tone = b === 'killed' ? 'crimson' : b === 'handled' || b === 'notrap' ? 'emerald' : 'amber';
        style = 'solid';
      }
    }
    return {
      from: `n-${a}`,
      to: `n-${b}`,
      tone,
      style,
      fromSide: dir === 'v' ? 'bottom' : 'right',
      toSide: dir === 'v' ? 'top' : 'left',
    } as WireSpec;
  });
}

function Pipeline({ scn, lit }: { scn: Scn | null; lit: number }) {
  const spec = scn ? SCN[scn] : null;
  const st = (id: NodeId) => nodeState(id, scn, lit);
  const reached = (id: NodeId) => !!spec && spec.path.indexOf(id) >= 0 && spec.path.indexOf(id) <= lit;

  return (
    <div className="pipe">
      {/* Row 1 */}
      <div className={`node ${st('instr')}`} data-anchor="n-instr">
        <span className="kern-tag">U-mode instruction</span>
        <div className="node-code" style={{ fontSize: '1.0625rem', color: 'var(--bone)', fontWeight: 700 }}>
          {spec ? spec.code : 'pick one →'}
        </div>
        <div className="node-sub">{spec ? spec.kind : 'Choose an instruction on the left'}</div>
      </div>

      <div className={`node ${st('scause')}`} data-anchor="n-scause">
        <span className="kern-tag">r_scause()</span>
        {spec && reached('scause') ? (
          spec.scause ? (
            <>
              <div className="pipe-big">{spec.scause}</div>
              <div className="node-sub">store / AMO page fault</div>
            </>
          ) : (
            <>
              <div className="pipe-big">—</div>
              <div className="node-sub">no trap: R = 1</div>
            </>
          )
        ) : (
          <div className="node-code">12 instr · 13 load · 15 store</div>
        )}
      </div>

      <div className={`node ${st('maxva')}`} data-anchor="n-maxva">
        <span className="kern-tag">va &lt; MAXVA ?</span>
        <div className="node-code">va = r_stval()</div>
        {spec && reached('maxva') && (
          <div className="pipe-verdict">
            {spec.va} {spec.vaOk ? '✓' : '✗ too big'}
          </div>
        )}
      </div>

      <div className={`node ${st('pte')}`} data-anchor="n-pte">
        <span className="kern-tag">walk(): V &amp; U &amp; COW</span>
        {spec && reached('pte') ? (
          <>
            <Flags value={spec.pte} bad={spec.pteBad} />
            <div className="pipe-verdict">{spec.pteOk ? 'COW page ✓' : 'COW = 0 ✗'}</div>
          </>
        ) : (
          <div className="node-sub">checked only after the va bound</div>
        )}
      </div>

      {/* Row 2 */}
      <div className="regs">
        <div className="r">
          <span className="k">scause</span>
          <span className="v">{spec && reached('scause') ? spec.scause ?? '—' : '·'}</span>
        </div>
        <div className="r">
          <span className="k">stval</span>
          <span className="v">{spec && reached('scause') ? spec.stval : '·'}</span>
          <span className="n">faulting VA</span>
        </div>
        <div className="r">
          <span className="k">sepc</span>
          <span className="n">PC of the instruction, not the VA</span>
        </div>
      </div>

      <div className={`node ${st('notrap')}`} data-anchor="n-notrap">
        <span className="kern-tag">no trap</span>
        <div className="node-title">Load reads the shared frame</div>
      </div>

      <div className={`node ${st('killed')}`} data-anchor="n-killed">
        <span className="kern-tag">return -1</span>
        <div className="node-title">setkilled(p) → exit(-1)</div>
      </div>

      <div className={`node ${st('handled')}`} data-anchor="n-handled">
        <span className="kern-tag">return 0</span>
        <div className="node-title">cowfault() handled it</div>
        <div className="node-sub">copy, or flip W if ref == 1</div>
      </div>
    </div>
  );
}

/* ==========================================================================
   Beat 2 — ref == 1 shortcut
   ========================================================================== */

const SHARED_PA = '0x80204000';

function memShared(): MemS {
  return {
    p1: {
      name: 'P1',
      sub: 'parent',
      state: 'live',
      ptes: [{ id: 'heap', va: '0x3000', tag: 'HEAP', bits: bits('VRUC'), to: 'old' }],
    },
    p2: {
      name: 'P2',
      sub: 'child',
      state: 'live',
      ptes: [{ id: 'heap', va: '0x3000', tag: 'HEAP', bits: bits('VRUC'), to: 'old' }],
    },
    frames: [{ id: 'old', pa: SHARED_PA, tag: 'HEAP page · shared', value: 'buf[0] = 99', ref: 2, state: 'shared' }],
  };
}

type RefPhase =
  | 'ready'
  | 'copy-fault'
  | 'copy-done'
  | 'exit'
  | 'flip-fault'
  | 'flip-done';

function memRef(phase: RefPhase): MemS {
  const m = memShared();
  switch (phase) {
    case 'copy-fault':
      m.p1.ptes[0].tone = 'bad';
      m.event = { text: 'P1 store · scause 15 · ref = 2 → must copy' };
      break;
    case 'copy-done':
      m.p1.ptes[0] = { id: 'heap', va: '0x3000', tag: 'HEAP', bits: bits('VRWU'), to: 'new', tone: 'good' };
      m.frames = [
        { id: 'old', pa: SHARED_PA, tag: 'HEAP page · P2 only', value: 'buf[0] = 99', ref: 1 },
        { id: 'new', pa: '0x80205000', tag: 'kalloc() copy · P1 only', value: 'buf[0] = 42', ref: 1, state: 'private' },
      ];
      m.event = { text: 'kalloc() + memmove 4096 B · 1 page copied' };
      break;
    case 'exit':
      m.p2!.state = 'gone';
      m.p2!.sub = 'exited';
      m.frames[0] = { id: 'old', pa: SHARED_PA, tag: 'HEAP page · P1 only now', value: 'buf[0] = 99', ref: 1 };
      m.event = { text: 'P2 exit() → uvmunmap() → kfree(): ref 2 → 1 (not freed)' };
      break;
    case 'flip-fault':
      m.p2!.state = 'gone';
      m.p2!.sub = 'exited';
      m.p1.ptes[0].tone = 'bad';
      m.frames[0] = { id: 'old', pa: SHARED_PA, tag: 'HEAP page · P1 only now', value: 'buf[0] = 99', ref: 1 };
      m.event = { text: 'P1 store · scause 15 · ref == 1 → fast path' };
      break;
    case 'flip-done':
      m.p2!.state = 'gone';
      m.p2!.sub = 'exited';
      m.p1.ptes[0] = { id: 'heap', va: '0x3000', tag: 'HEAP', bits: bits('VRWU'), to: 'old', tone: 'good', wire: 'emerald' };
      m.frames[0] = { id: 'old', pa: SHARED_PA, tag: 'same frame · W restored in place', value: 'buf[0] = 42', ref: 1, state: 'good' };
      m.event = { text: 'W = 1, COW = 0 on the SAME PA · 0 bytes copied', tone: 'good' };
      break;
    default:
      break;
  }
  return m;
}

const REF_CONSOLE: Record<RefPhase, LabConsole> = {
  ready: { text: `P1 and P2 share ${SHARED_PA} with W=0, COW=1, ref = 2.` },
  'copy-fault': { text: 'cowfault(): krefcnt(pa) == 2, someone else still maps it. Copy path.' },
  'copy-done': { text: 'Copy path: kalloc() → memmove() → *pte = PA2PTE(mem) | flags → kfree(old): ref 2 → 1.' },
  exit: { text: 'P2 is gone. P1 is now the only process mapping the frame, but its PTE still says W=0, COW=1.' },
  'flip-fault': { text: 'cowfault(): krefcnt(pa) == 1. No one else can see this frame.' },
  'flip-done': {
    text: 'Fast path: *pte |= PTE_W; *pte &= ~PTE_COW. Safe without a lock: single-threaded xv6 cannot fork() mid-fault.',
    tone: 'good',
  },
};

/* ==========================================================================
   Beat 3 — kfree() ordering under OOM
   ========================================================================== */

const BUGGY_LINES = [
  'uint64 pa = PTE2PA(*pte);',
  'kfree((void*)pa);              // Line A',
  'char *mem = kalloc();          // returns 0 (OOM)',
  'if(mem == 0) return -1;        // Line B',
  'memmove(mem, (char*)pa, PGSIZE);',
  '*pte = PA2PTE(mem) | flags;',
  '// usertrap → exit(-1) → uvmunmap → kfree(pa)',
];

const FIXED_LINES = [
  'uint64 pa = PTE2PA(*pte);',
  'char *mem = kalloc();          // returns 0 (OOM)',
  'if(mem == 0) return -1;        // Line B',
  'memmove(mem, (char*)pa, PGSIZE);',
  '*pte = PA2PTE(mem) | flags;',
  'kfree((void*)pa);              // moved: last',
  '// usertrap → exit(-1) → uvmunmap → kfree(pa)',
];

interface TraceStep {
  line: number;
  mark: 'on' | 'bad' | 'good';
  ref: number;
  p2Gone: boolean;
  end?: 'bad' | 'good';
  console: string;
}

const BUGGY_TRACE: TraceStep[] = [
  { line: 0, mark: 'on', ref: 2, p2Gone: false, console: `P2 faults on 0x3000. pa = ${SHARED_PA}, ref = 2.` },
  { line: 1, mark: 'bad', ref: 1, p2Gone: false, console: 'Line A: kfree(pa) drops ref 2 → 1 while P2 still maps pa.' },
  { line: 2, mark: 'on', ref: 1, p2Gone: false, console: 'kalloc() returns 0: out of memory.' },
  { line: 3, mark: 'bad', ref: 1, p2Gone: false, console: 'Line B: return -1 with ref = 1, yet TWO PTEs still map pa.' },
  {
    line: 6,
    mark: 'bad',
    ref: 0,
    p2Gone: true,
    end: 'bad',
    console: "exit(-1) → uvmunmap() → kfree(pa): ref 1 → 0 → FREED. P1's live buf is now junk 0x01.",
  },
];

const FIXED_TRACE: TraceStep[] = [
  { line: 0, mark: 'on', ref: 2, p2Gone: false, console: `P2 faults on 0x3000. pa = ${SHARED_PA}, ref = 2.` },
  { line: 1, mark: 'on', ref: 2, p2Gone: false, console: 'kalloc() returns 0: out of memory.' },
  { line: 2, mark: 'good', ref: 2, p2Gone: false, console: 'Line B: return -1. kfree() never ran, so ref is still 2.' },
  {
    line: 6,
    mark: 'good',
    ref: 1,
    p2Gone: true,
    end: 'good',
    console: 'exit(-1) → kfree(pa): ref 2 → 1. P1 keeps its page. Fix: kfree after *pte = PA2PTE(mem) | flags;',
  },
];

function memOrder(t: TraceStep | null): MemS {
  const m = memShared();
  if (!t) return m;
  m.frames[0] = { ...m.frames[0], ref: t.ref };
  if (t.line <= 3 && t.ref < 2) m.frames[0].state = 'bad';
  m.p2!.ptes[0].tone = t.p2Gone ? undefined : 'hot';
  if (t.p2Gone) {
    m.p2!.state = 'gone';
    m.p2!.sub = 'killed';
  }
  if (t.end === 'bad') {
    m.frames[0] = { id: 'old', pa: SHARED_PA, tag: 'on the freelist · P1 still maps it', value: '01 01 01 01 …', state: 'freed', ref: 0 };
    m.p1.ptes[0] = { ...m.p1.ptes[0], tone: 'bad', wire: 'crimson' };
    m.event = { text: 'Use-after-free: P1 maps a freed frame', tone: 'bad' };
  } else if (t.end === 'good') {
    m.frames[0] = { id: 'old', pa: SHARED_PA, tag: 'HEAP page · P1 only', value: 'buf[0] = 99', state: 'good', ref: 1 };
    m.p1.ptes[0] = { ...m.p1.ptes[0], tone: 'good', wire: 'emerald' };
    m.event = { text: 'P1 survives · ref = 1', tone: 'good' };
  } else {
    m.event = { text: 'kalloc() == 0 · free list empty (OOM)' };
  }
  return m;
}

/* ==========================================================================
   Lab
   ========================================================================== */

interface S {
  scn: Scn | null;
  lit: number;
  tried: Scn[];
  ref: RefPhase;
  didFlip: boolean;
  order: 'buggy' | 'fixed' | null;
  ti: number;
  ran: ('buggy' | 'fixed')[];
}

const init = (): S => ({ scn: null, lit: -1, tried: [], ref: 'ready', didFlip: false, order: null, ti: 0, ran: [] });

export function FaultLab({ onInteract, onFinished }: LabProps) {
  const { step, max, s, setS, go, later } = useLab<S>(3, init);
  const poke = () => onInteract();

  /* ---------- Beat 1 ---------- */
  if (step === 0) {
    const run = (scn: Scn) => {
      poke();
      sound.click();
      const path = SCN[scn].path;
      setS({ ...s, scn, lit: 0, tried: s.tried.includes(scn) ? s.tried : [...s.tried, scn] });
      for (let i = 1; i < path.length; i++) {
        later(i * 420, () => {
          const last = i === path.length - 1;
          if (last) {
            if (path[i] === 'killed') sound.panic();
            else sound.claim();
          } else {
            sound.step();
          }
          setS((p) => ({ ...p, lit: i }));
        });
      }
    };
    const spec = s.scn ? SCN[s.scn] : null;
    const finished = !!spec && s.lit >= spec.path.length - 1;
    const killed = finished && spec!.path[spec!.path.length - 1] === 'killed';
    return (
      <LabShell
        step={step}
        total={3}
        max={max}
        onJump={go}
        kicker="01 · usertrap()"
        title="Four instructions. Only one reaches cowfault()."
        body={
          <>
            A store to a W=0 page traps with <code>scause = 15</code>; the faulting VA is in <code>r_stval()</code>. The handler
            checks <code>va &lt; MAXVA</code> <em>before</em> <code>walk()</code>, then requires V, U and COW.
          </>
        }
        controlsLabel="Execute in P2"
        controls={
          <>
            <Act
              compact
              icon={<Pencil size={18} />}
              label="buf[0] = 42"
              sub="store to a COW page"
              state={s.tried.length === 0 ? 'do' : s.tried.includes('store') ? 'done' : undefined}
              on={s.scn === 'store'}
              onClick={() => run('store')}
            />
            <Act
              compact
              icon={<Eye size={18} />}
              label="x = buf[0]"
              sub="load from the same page"
              state={s.tried.includes('load') ? 'done' : undefined}
              on={s.scn === 'load'}
              onClick={() => run('load')}
            />
            <Act
              compact
              icon={<MapPinOff size={18} />}
              label="*(char*)MAXVA = 1"
              sub="store above the address space"
              variant="danger"
              on={s.scn === 'maxva'}
              onClick={() => run('maxva')}
            />
            <Act
              compact
              icon={<Bug size={18} />}
              label="*(char*)main = 1"
              sub="store into read-only TEXT"
              variant="danger"
              on={s.scn === 'text'}
              onClick={() => run('text')}
            />
          </>
        }
        cta={{
          label: 'Next: the ref == 1 shortcut',
          enabled: s.tried.length >= 2 && finished,
          hint: 'Run at least two instructions',
          onClick: () => {
            sound.step();
            go(1);
          },
        }}
        stageTone={finished ? (killed ? 'danger' : 'fixed') : undefined}
        console={finished && spec ? spec.console : spec ? { text: `usertrap(): decoding ${spec.code} …` } : { text: 'Every U-mode trap lands in usertrap(). Pick an instruction.' }}
        wires={pipeWires(s.scn, s.lit)}
      >
        <Pipeline scn={s.scn} lit={s.lit} />
      </LabShell>
    );
  }

  /* ---------- Beat 2 ---------- */
  if (step === 1) {
    const m = memRef(s.ref);
    const busy = s.ref === 'copy-fault' || s.ref === 'exit' || s.ref === 'flip-fault';
    const copies = s.ref === 'copy-done' ? 1 : s.ref === 'flip-done' ? 0 : null;
    return (
      <LabShell
        step={step}
        total={3}
        max={max}
        onJump={go}
        kicker="02 · cowfault() fast path"
        title="If nobody else maps it, don't copy it"
        body={
          <>
            With <code>ref == 1</code> the faulting process is the only mapper: restore W, clear COW, copy nothing. No lock
            needed, because single-threaded xv6 can&apos;t <code>fork()</code> mid-fault.
          </>
        }
        controlsLabel="P1 writes buf[0] = 42"
        controls={
          <>
            <Act
              compact
              icon={<Pencil size={18} />}
              label="Write while P2 still shares"
              sub="ref = 2 → copy path"
              disabled={busy}
              on={s.ref.startsWith('copy')}
              onClick={() => {
                poke();
                sound.panic();
                setS({ ...s, ref: 'copy-fault' });
                later(1000, () => {
                  sound.step();
                  setS((p) => ({ ...p, ref: 'copy-done' }));
                });
              }}
            />
            <Act
              compact
              icon={<LogOut size={18} />}
              label="P2 exits first, then P1 writes"
              sub="ref = 1 → fast path"
              state={s.didFlip ? 'done' : 'do'}
              disabled={busy}
              on={s.ref === 'exit' || s.ref.startsWith('flip')}
              onClick={() => {
                poke();
                sound.step();
                setS({ ...s, ref: 'exit' });
                later(1100, () => {
                  sound.panic();
                  setS((p) => ({ ...p, ref: 'flip-fault' }));
                });
                later(2100, () => {
                  sound.claim();
                  setS((p) => ({ ...p, ref: 'flip-done', didFlip: true }));
                });
              }}
            />
          </>
        }
        cta={{
          label: 'Next: the OOM ordering trap',
          enabled: s.didFlip && !busy,
          hint: 'Trigger the ref == 1 fast path',
          onClick: () => {
            sound.step();
            go(2);
          },
        }}
        stageTone={s.ref === 'flip-done' ? 'fixed' : undefined}
        console={REF_CONSOLE[s.ref]}
        wires={memWires(m)}
      >
        <div className="row between" style={{ position: 'absolute', top: 16, right: 24, left: 24, pointerEvents: 'none' }}>
          <span />
          {copies !== null && (
            <span className={`copies ${copies === 0 ? 'zero' : 'one'}`}>
              pages copied <b>{copies}</b>
            </span>
          )}
        </div>
        <MemMap m={m} />
      </LabShell>
    );
  }

  /* ---------- Beat 3 ---------- */
  const trace = s.order === 'buggy' ? BUGGY_TRACE : s.order === 'fixed' ? FIXED_TRACE : null;
  const t = trace ? trace[Math.min(s.ti, trace.length - 1)] : null;
  const lines = s.order === 'fixed' ? FIXED_LINES : BUGGY_LINES;
  const marks: Record<number, 'on' | 'bad' | 'good' | 'dim'> = {};
  if (s.order === 'fixed') {
    marks[3] = 'dim';
    marks[4] = 'dim';
    marks[5] = 'dim';
  } else if (s.order === 'buggy') {
    marks[4] = 'dim';
    marks[5] = 'dim';
  }
  if (t) marks[t.line] = t.mark;
  const m = memOrder(t);
  const tracing = !!trace && s.ti < trace.length - 1;
  const ended = !!t && !!t.end;

  const runOrder = (order: 'buggy' | 'fixed') => {
    poke();
    sound.click();
    const tr = order === 'buggy' ? BUGGY_TRACE : FIXED_TRACE;
    setS({ ...s, order, ti: 0, ran: s.ran.includes(order) ? s.ran : [...s.ran, order] });
    for (let i = 1; i < tr.length; i++) {
      later(i * 1000, () => {
        const step = tr[i];
        if (step.end === 'bad') sound.panic();
        else if (step.end === 'good') sound.claim();
        else if (step.mark === 'bad') sound.panic();
        else sound.step();
        setS((p) => ({ ...p, ti: i }));
      });
    }
  };

  return (
    <LabShell
      step={step}
      total={3}
      max={max}
      onJump={go}
      kicker="03 · Exam Q4 trap"
      kickerTone="crimson"
      title="Free the old page last, or OOM frees P1's page"
      body={
        <>
          P2 faults on a shared page while <code>kalloc()</code> returns 0. Run both orderings and watch <code>ref</code> at{' '}
          <strong>Line B</strong> and after <code>exit(-1)</code>.
        </>
      }
      controlsLabel="Run cowfault() under OOM"
      controls={
        <>
          <Act
              compact
            icon={<Bug size={18} />}
            label="Buggy: kfree() first"
            sub="Line A runs before kalloc()"
            variant="danger"
            state={s.ran.length === 0 ? 'do' : undefined}
            disabled={tracing}
            on={s.order === 'buggy'}
            onClick={() => runOrder('buggy')}
          />
          <Act
              compact
            icon={<ShieldCheck size={18} />}
            label="Fixed: kfree() last"
            sub="after *pte = PA2PTE(mem) | flags"
            variant="fix"
            state={s.ran.includes('buggy') && !s.ran.includes('fixed') ? 'do' : undefined}
            disabled={tracing}
            on={s.order === 'fixed'}
            onClick={() => runOrder('fixed')}
          />
        </>
      }
      cta={{
        label: 'Practice Topic 02 questions',
        enabled: s.ran.length === 2 && !tracing,
        hint: 'Run both orderings',
        onClick: () => {
          sound.claim();
          onFinished();
        },
      }}
      stageTone={ended ? (t!.end === 'bad' ? 'danger' : 'fixed') : undefined}
      console={
        t
          ? { text: t.console, tone: t.end === 'bad' || (t.mark === 'bad' && !t.end) ? 'bad' : t.end === 'good' ? 'good' : undefined }
          : { text: `Setup: P1 and P2 share ${SHARED_PA}, ref = 2, kalloc() will return 0.` }
      }
      wires={memWires(m)}
    >
      <div className="stage-pair">
        <Listing lines={lines} marks={marks} />
        <div className="regs-col">
          <div className="reg">
            <span>ref[pa]</span>
            <b style={{ color: t && t.ref === 0 ? 'var(--crimson-hi)' : t && t.ref === 1 ? 'var(--amber)' : 'var(--bone)' }}>
              {t ? t.ref : 2}
            </b>
          </div>
          <div className="reg">
            <span>kalloc()</span>
            <b>0 (OOM)</b>
          </div>
          <div className="reg">
            <span>P2</span>
            <b>{t?.p2Gone ? 'killed' : 'faulting'}</b>
          </div>
        </div>
      </div>
      <MemMap m={m} />
    </LabShell>
  );
}
