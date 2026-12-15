import React from 'react';
import { Bug, Cpu, GitFork, Pencil, ShieldCheck, Trash2, Zap } from 'lucide-react';
import { sound } from '../../engine/sound';
import { Act, LabConsole, LabShell, bits, useLab } from './primitives';
import { MemMap, MemS, memWires } from './MemMap';

interface LabProps {
  onInteract: () => void;
  onFinished: () => void;
}

/* ---------- memory states ---------- */

const TEXT_VAL = 'main(): code';

function memBoot(): MemS {
  return {
    p1: {
      name: 'P1',
      sub: 'parent',
      state: 'live',
      ptes: [
        { id: 'text', va: '0x0000', tag: 'TEXT', bits: bits('VRXU'), to: 'text' },
        { id: 'heap', va: '0x3000', tag: 'HEAP', bits: bits('VRWU'), to: 'heap' },
      ],
    },
    p2: { name: 'P2', sub: 'child', state: 'ghost', ptes: [] },
    frames: [
      { id: 'text', pa: '0x80100000', tag: 'TEXT page (read-only)', value: TEXT_VAL, ref: 1 },
      { id: 'heap', pa: '0x80101000', tag: 'HEAP page', value: 'buf[0] = 99', ref: 1 },
    ],
  };
}

function memForked(): MemS {
  return {
    p1: {
      name: 'P1',
      sub: 'parent',
      state: 'live',
      ptes: [
        { id: 'text', va: '0x0000', tag: 'TEXT', bits: bits('VRXU'), to: 'text' },
        { id: 'heap', va: '0x3000', tag: 'HEAP', bits: bits('VRUC'), to: 'heap', tone: 'hot' },
      ],
    },
    p2: {
      name: 'P2',
      sub: 'child',
      state: 'live',
      ptes: [
        { id: 'text', va: '0x0000', tag: 'TEXT', bits: bits('VRXU'), to: 'text' },
        { id: 'heap', va: '0x3000', tag: 'HEAP', bits: bits('VRUC'), to: 'heap', tone: 'hot' },
      ],
    },
    frames: [
      { id: 'text', pa: '0x80100000', tag: 'TEXT page (read-only)', value: TEXT_VAL, ref: 2, state: 'shared' },
      { id: 'heap', pa: '0x80101000', tag: 'HEAP page', value: 'buf[0] = 99', ref: 2, state: 'shared' },
    ],
  };
}

function memChildFault(): MemS {
  const m = memForked();
  m.p2!.ptes[1].tone = 'bad';
  m.event = { text: 'STORE PAGE FAULT · scause = 15 · stval = 0x3000' };
  return m;
}

function memChildSplit(): MemS {
  const m = memForked();
  m.p1.ptes[1].tone = undefined;
  m.p2!.ptes[1] = { id: 'heap', va: '0x3000', tag: 'HEAP', bits: bits('VRWU'), to: 'heap2', tone: 'good' };
  m.frames[1] = { id: 'heap', pa: '0x80101000', tag: 'HEAP page · now P1 only', value: 'buf[0] = 99', ref: 1 };
  m.frames.push({ id: 'heap2', pa: '0x80102000', tag: 'fresh kalloc() copy · P2 only', value: 'buf[0] = 42', ref: 1, state: 'private' });
  m.event = { text: 'cowfault(): kalloc() → memmove 4096 B → remap W=1, COW=0', tone: 'good' };
  return m;
}

type BugId = 'A' | 'B' | 'C' | 'fix';

function memBugA(stage: 0 | 1): MemS {
  const m = memForked();
  m.p1.ptes[1] = { id: 'heap', va: '0x3000', tag: 'HEAP', bits: bits('VRWU'), bad: ['W'], to: 'heap', tone: 'bad' };
  if (stage === 1) {
    m.frames[1] = { id: 'heap', pa: '0x80101000', tag: 'HEAP page · still shared', value: 'buf[0] = 42', ref: 2, state: 'bad' };
    m.p2!.ptes[1].tone = 'bad';
    m.event = { text: 'P1 stores buf[0] = 42 · W=1 → NO fault fires', tone: 'bad' };
  }
  return m;
}

function memBugB(stage: 0 | 1): MemS {
  const m = memForked();
  if (stage === 1) {
    m.p2!.state = 'gone';
    m.p2!.sub = 'exited';
    m.p1.ptes = m.p1.ptes.map((p) => ({ ...p, tone: 'bad' as const, wire: 'crimson' as const }));
    m.frames = [
      { id: 'text', pa: '0x80100000', tag: 'on the freelist · P1 still maps it', value: '01 01 01 01 …', state: 'freed' },
      { id: 'heap', pa: '0x80101000', tag: 'on the freelist · P1 still maps it', value: '01 01 01 01 …', state: 'freed' },
    ];
    m.event = { text: 'P2 exit() → uvmunmap() → kfree() frees without checking ref', tone: 'bad' };
  }
  return m;
}

function memBugC(stage: 0 | 1): MemS {
  const m = memForked();
  m.p1.ptes[0] = { id: 'text', va: '0x0000', tag: 'TEXT', bits: bits('VRXUC'), bad: ['COW'], to: 'text', tone: 'bad' };
  m.p2!.ptes[0] = { id: 'text', va: '0x0000', tag: 'TEXT', bits: bits('VRXUC'), bad: ['COW'], to: 'text', tone: 'bad' };
  if (stage === 1) {
    m.p2!.ptes[0] = { id: 'text', va: '0x0000', tag: 'TEXT', bits: bits('VRWXU'), bad: ['W'], to: 'text2', tone: 'bad', wire: 'crimson' };
    m.frames[0] = { ...m.frames[0], ref: 1 };
    m.frames.push({ id: 'text2', pa: '0x80102000', tag: 'writable copy of code (!)', value: 'P2 rewrote main()', ref: 1, state: 'bad' });
    m.event = { text: 'P2 stores into TEXT → cowfault() sees COW → copies it', tone: 'bad' };
  }
  return m;
}

function memFix(stage: 0 | 1): MemS {
  const m = memForked();
  if (stage === 1) {
    m.p1.ptes[1] = { id: 'heap', va: '0x3000', tag: 'HEAP', bits: bits('VRWU'), to: 'heap2', tone: 'good', wire: 'emerald' };
    m.p2!.ptes[1].tone = 'good';
    m.frames[1] = { id: 'heap', pa: '0x80101000', tag: 'HEAP page · P2 only', value: 'buf[0] = 99', ref: 1, state: 'good' };
    m.frames.push({ id: 'heap2', pa: '0x80102000', tag: 'fresh copy · P1 only', value: 'buf[0] = 42', ref: 1, state: 'good' });
    m.event = { text: 'P1 store hits W=0 → scause 15 → cowfault() copies', tone: 'good' };
  }
  return m;
}

const BUG_FN: Record<BugId, (s: 0 | 1) => MemS> = { A: memBugA, B: memBugB, C: memBugC, fix: memFix };

const BUG_CONSOLE: Record<BugId, [string, string]> = {
  A: [
    'uvmcopy() cleared W on the child only. P1 keeps W=1 on the shared frame...',
    'P2 reads buf[0] = 42, expected 99. No fault fired because P1 still had W=1. Both PTEs must drop W.',
  ],
  B: [
    'kfree() ignores ref. P2 is about to exit...',
    'Use-after-free: P1 now executes and reads freed junk (0x01). kfree() may free only when --ref hits 0.',
  ],
  C: [
    'uvmcopy() set COW on every page, including read-only TEXT...',
    'P2 rewrote its own code and survived. Correct: TEXT never gets COW, so cowfault() returns -1 and P2 is killed.',
  ],
  fix: [
    'Correct kernel: both PTEs have W=0, COW=1. P1 writes buf[0] = 42...',
    'P1 got a private copy. P2 still reads 99. ref: 2 → 1 on the old frame. Isolation holds.',
  ],
};

/* ---------- RAM budget (step 1) ---------- */

type RamMode = 'idle' | 'eager' | 'cow';

function RamBudget({ mode }: { mode: RamMode }) {
  // Scale: 0..192 MB so the overflow past 128 MB stays inside the stage.
  const pct = (mb: number) => `${(mb / 192) * 100}%`;
  const limit = pct(128);
  return (
    <div className="stack gap-xl" style={{ padding: '8px 4px' }}>
      <div style={{ position: 'relative', paddingTop: 44 }}>
        <div
          style={{
            position: 'absolute',
            left: limit,
            top: 0,
            bottom: -10,
            width: 0,
            borderLeft: '2px dashed var(--bone-3)',
            zIndex: 3,
          }}
        >
          <span
            className="mono"
            style={{
              position: 'absolute',
              top: 0,
              right: 10,
              whiteSpace: 'nowrap',
              fontSize: '0.875rem',
              fontWeight: 700,
              color: 'var(--bone-2)',
            }}
          >
            128 MB = all physical RAM
          </span>
        </div>
        <div className="rambar">
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: limit,
              right: 0,
              top: 0,
              bottom: 0,
              borderRadius: '0 10px 10px 0',
              background: 'repeating-linear-gradient(-45deg, var(--ink-1) 0 6px, transparent 6px 12px)',
            }}
          />
          <div className="rambar-seg p1" style={{ width: pct(85.3) }}>
            P1 · 85.3 MB
          </div>
          <div
            className="rambar-seg p2"
            style={{ width: mode === 'eager' ? pct(42.7) : mode === 'cow' ? pct(1.6) : '0%', padding: mode === 'cow' ? 0 : undefined }}
          >
            {mode === 'eager' ? 'P2 copy…' : ''}
          </div>
          <div className="rambar-seg over" style={{ width: mode === 'eager' ? pct(42.6) : '0%', padding: mode === 'eager' ? undefined : 0 }}>
            {mode === 'eager' ? (
              <span style={{ background: 'var(--ink-0)', color: 'var(--crimson-hi)', padding: '2px 8px', borderRadius: 5 }}>+42.6 MB ✗</span>
            ) : (
              ''
            )}
          </div>
        </div>
        <div className="rambar-scale">
          <span>0</span>
          <span>{mode === 'cow' ? 'P2 adds only page tables' : mode === 'eager' ? 'P2 needs a full copy' : 'free: 42.7 MB'}</span>
          <span>192 MB</span>
        </div>
      </div>

      <div className="row gap-xl wrap" style={{ justifyContent: 'center' }}>
        <div className="home-stat">
          <b>128 MB</b>
          <span>physical RAM</span>
        </div>
        <div className="home-stat">
          <b style={{ color: mode === 'eager' ? 'var(--crimson-hi)' : mode === 'cow' ? 'var(--emerald)' : 'var(--bone)' }}>
            {mode === 'eager' ? '170.6 MB' : '85.3 MB'}
          </b>
          <span>needed after fork()</span>
        </div>
        <div className="home-stat">
          <b style={{ color: mode === 'eager' ? 'var(--crimson-hi)' : mode === 'cow' ? 'var(--emerald)' : 'var(--bone)' }}>
            {mode === 'eager' ? '21,845' : '0'}
          </b>
          <span>4 KB pages copied</span>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', minHeight: 40 }}>
        {mode === 'eager' && <span className="event bad">panic: out of memory · fork() fails</span>}
        {mode === 'cow' && <span className="event good">fork() returns · 0 pages copied</span>}
      </div>
    </div>
  );
}

/* ---------- lab ---------- */

interface S {
  ram: RamMode;
  forked: boolean;
  write: 'ready' | 'fault' | 'split';
  bug: BugId | null;
  bugStage: 0 | 1;
  tried: BugId[];
}

const init = (): S => ({ ram: 'idle', forked: false, write: 'ready', bug: null, bugStage: 0, tried: [] });

export function CowLab({ onInteract, onFinished }: LabProps) {
  const { step, max, s, setS, go, later } = useLab<S>(4, init);
  const poke = () => onInteract();

  if (step === 0) {
    const con: LabConsole =
      s.ram === 'eager'
        ? { text: 'uvmcopy() needs 21,845 fresh pages; fewer than 11,000 are free. kalloc() returns 0, fork() fails.', tone: 'bad' }
        : s.ram === 'cow'
          ? { text: 'COW fork(): child shares every frame. Nothing is copied until someone writes.', tone: 'good' }
          : { text: 'simpletest: sbrk(85.3 MB) succeeded. Now it calls fork().' };
    return (
      <LabShell
        step={step}
        total={4}
        max={max}
        onJump={go}
        kicker="01 · The problem"
        title="fork() tries to copy 85 MB into 43 MB of free RAM"
        body={
          <>
            xv6 has only <strong>128 MB</strong> of physical RAM. When a program (<code>simpletest</code>) allocates 85 MB and
            calls <code>fork()</code> to clone itself, original xv6 tries to duplicate all 85 MB immediately — and runs out of RAM.
          </>
        }
        controls={
          <>
            <Act
              icon={<GitFork size={18} />}
              label="fork() — original xv6"
              sub="uvmcopy() copies every page now"
              state={s.ram === 'idle' ? 'do' : 'done'}
              onClick={() => {
                poke();
                sound.panic();
                setS({ ...s, ram: 'eager' });
              }}
            />
            <Act
              icon={<Zap size={18} />}
              label="fork() — copy-on-write"
              sub="share frames, copy only on write"
              state={s.ram === 'eager' ? 'do' : s.ram === 'cow' ? 'done' : undefined}
              disabled={s.ram === 'idle'}
              onClick={() => {
                poke();
                sound.claim();
                setS({ ...s, ram: 'cow' });
              }}
            />
          </>
        }
        cta={{ label: 'Next: how the sharing works', enabled: s.ram === 'cow', onClick: () => { sound.step(); go(1); }, hint: 'Try both forks' }}
        stageTone={s.ram === 'eager' ? 'danger' : s.ram === 'cow' ? 'fixed' : undefined}
        console={con}
      >
        <RamBudget mode={s.ram} />
      </LabShell>
    );
  }

  if (step === 1) {
    const m = s.forked ? memForked() : memBoot();
    return (
      <LabShell
        step={step}
        total={4}
        max={max}
        onJump={go}
        kicker="02 · uvmcopy() under COW"
        title="Share the frame. Revoke write. Tag it COW."
        body={
          <>
            Instead of copying RAM, <code>uvmcopy()</code> points the child&apos;s page table at the <em>same</em> physical frames
            and bumps <code>ref</code> (1 → 2). Writable pages lose <strong>W</strong> in <em>both</em> tables and get tagged{' '}
            <strong>COW</strong> (RSW bit 8, <code>1L &lt;&lt; 8</code>). Read-only <code>TEXT</code> never gets COW.
          </>
        }
        controls={
          <Act
            icon={<GitFork size={18} />}
            label="Run fork() with COW uvmcopy()"
            sub="watch W, COW and ref change"
            state={s.forked ? 'done' : 'do'}
            disabled={s.forked}
            onClick={() => {
              poke();
              sound.step();
              setS({ ...s, forked: true });
            }}
          />
        }
        cta={{ label: 'Next: the child writes', enabled: s.forked, onClick: () => { sound.step(); go(2); } }}
        console={
          s.forked
            ? { text: 'HEAP had W=1 → W=0, COW=1 in both PTEs. TEXT had W=0 → shared as-is. ref 1 → 2 on both frames.', tone: 'good' }
            : { text: 'P1 maps TEXT (R-X) and HEAP (RW-) with buf[0] = 99.' }
        }
        wires={memWires(m)}
      >
        <MemMap m={m} />
      </LabShell>
    );
  }

  if (step === 2) {
    const m = s.write === 'ready' ? memForked() : s.write === 'fault' ? memChildFault() : memChildSplit();
    return (
      <LabShell
        step={step}
        total={4}
        max={max}
        onJump={go}
        kicker="03 · Store page fault"
        title="The first write splits the page"
        body={
          <>
            Because <strong>W=0</strong>, when the child writes to <code>buf[0]</code>, the CPU pauses it and traps into the
            kernel (<code>scause = 15</code>, faulting address in <code>stval</code>). <code>cowfault()</code> allocates a new
            4 KB frame, copies the data, restores <strong>W=1</strong> / clears <strong>COW</strong>, and drops old{' '}
            <code>ref</code> 2 → 1.
          </>
        }
        controls={
          <Act
            icon={<Pencil size={18} />}
            label="Child P2 runs buf[0] = 42"
            sub="a user-mode store to VA 0x3000"
            state={s.write === 'ready' ? 'do' : 'done'}
            disabled={s.write !== 'ready'}
            onClick={() => {
              poke();
              sound.panic();
              setS({ ...s, write: 'fault' });
              later(1100, () => {
                sound.claim();
                setS((p) => ({ ...p, write: 'split' }));
              });
            }}
          />
        }
        cta={{ label: 'Next: common COW bugs', enabled: s.write === 'split', onClick: () => { sound.step(); go(3); } }}
        console={
          s.write === 'split'
            ? { text: 'P1 still has W=0, COW=1 with ref = 1. Its next write takes the ref == 1 shortcut (Topic 02).', tone: 'good' }
            : s.write === 'fault'
              ? { text: 'usertrap(): r_scause() == 15, va = r_stval() = 0x3000 → cowfault(p->pagetable, va)' }
              : { text: 'Both processes share HEAP 0x80101000 with W=0, COW=1, ref = 2.' }
        }
        wires={memWires(m)}
      >
        <MemMap m={m} />
      </LabShell>
    );
  }

  // step 3 — sabotage
  const m = s.bug ? BUG_FN[s.bug](s.bugStage) : memForked();
  const runBug = (b: BugId) => {
    poke();
    sound.click();
    setS({ ...s, bug: b, bugStage: 0, tried: s.tried.includes(b) ? s.tried : [...s.tried, b] });
    later(900, () => {
      if (b === 'fix') sound.claim();
      else sound.panic();
      setS((p) => ({ ...p, bugStage: 1 }));
    });
  };
  const isBad = s.bug && s.bug !== 'fix' && s.bugStage === 1;
  const isFixed = s.bug === 'fix' && s.bugStage === 1;

  return (
    <LabShell
      step={step}
      total={4}
      max={max}
      onJump={go}
      kicker="04 · Common COW Bugs"
      kickerTone="crimson"
      title="Break one rule. Watch what corrupts."
      body={
        <>
          Each switch replays the fork with one exam-favourite bug. Then run the correct kernel and watch isolation hold.
        </>
      }
      controlsLabel="Inject a bug"
      controls={
        <>
          <Act
            icon={<Bug size={18} />}
            label="Parent keeps W=1"
            sub="uvmcopy() clears W on the child only"
            variant="danger"
            compact
            on={s.bug === 'A'}
            state={s.tried.length === 0 ? 'do' : undefined}
            onClick={() => runBug('A')}
          />
          <Act
            icon={<Trash2 size={18} />}
            label="kfree() ignores ref"
            sub="frees the frame on every call"
            variant="danger"
            compact
            on={s.bug === 'B'}
            onClick={() => runBug('B')}
          />
          <Act
            icon={<Cpu size={18} />}
            label="COW on read-only TEXT"
            sub="uvmcopy() tags every page"
            variant="danger"
            compact
            on={s.bug === 'C'}
            onClick={() => runBug('C')}
          />
          <Act
            icon={<ShieldCheck size={18} />}
            label="Correct kernel"
            sub="parent writes, gets its own copy"
            variant="fix"
            compact
            on={s.bug === 'fix'}
            onClick={() => runBug('fix')}
          />
        </>
      }
      cta={{
        label: 'Practice Topic 01 questions',
        enabled: s.tried.length > 0,
        hint: 'Inject at least one bug',
        onClick: () => {
          sound.claim();
          onFinished();
        },
      }}
      stageTone={isBad ? 'danger' : isFixed ? 'fixed' : undefined}
      console={
        s.bug
          ? { text: BUG_CONSOLE[s.bug][s.bugStage], tone: s.bugStage === 1 ? (s.bug === 'fix' ? 'good' : 'bad') : undefined }
          : { text: 'Forked: both PTEs W=0, COW=1, ref = 2. Pick a bug on the left.' }
      }
      wires={memWires(m)}
    >
      <MemMap m={m} />
    </LabShell>
  );
}
