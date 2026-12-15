import React from 'react';
import { Bug, Cpu, Network, Scissors, ShieldCheck, Split, Users } from 'lucide-react';
import { sound } from '../../engine/sound';
import { Act, Flags, Frame, LabConsole, LabShell, WireSpec, bits, useLab } from './primitives';
import { PageGrid } from './Sv39Lab';
import './superpage.css';

interface LabProps {
  onInteract: () => void;
  onFinished: () => void;
}

/* ==========================================================================
   Beat 2: superfree() two-CPU timeline
   ========================================================================== */

type TlMode = 'ok' | 'bug';

interface TlEv {
  lane: 0 | 1;
  col: number; // 1..6
  span?: number;
  body: React.ReactNode;
  cls?: string;
}

const TL: Record<TlMode, TlEv[]> = {
  ok: [
    { lane: 0, col: 1, body: <><code>acquire(<wbr />lock)</code></>, cls: 'lock' },
    { lane: 0, col: 2, body: <><code>ref[3]</code> is 1: keep it, <code>release(<wbr />lock)</code></>, cls: 'lock' },
    { lane: 0, col: 3, span: 3, body: <><code>memset(pa, 1, 2 MB)</code> · slow, no lock held</>, cls: 'long' },
    { lane: 1, col: 3, body: <>takes the lock</>, cls: 'lock' },
    { lane: 1, col: 4, body: <>slot 3 has <code>ref = 1</code>: busy, skip</>, cls: 'good' },
    { lane: 1, col: 5, body: <>picks another slot, releases</>, cls: 'lock' },
    { lane: 0, col: 6, body: <>lock · <code>ref[3] = 0</code> · unlock</>, cls: 'good' },
  ],
  bug: [
    { lane: 0, col: 1, body: <><code>acquire(<wbr />lock)</code></>, cls: 'lock' },
    { lane: 0, col: 2, body: <><code>ref[3] = 0</code>, then <code>release(<wbr />lock)</code></>, cls: 'bad' },
    { lane: 0, col: 3, span: 3, body: <><code>memset(pa, 1, 2 MB)</code> · slow, no lock held</>, cls: 'long' },
    { lane: 1, col: 3, body: <>takes the lock</>, cls: 'lock' },
    { lane: 1, col: 4, body: <>slot 3 has <code>ref = 0</code>: claims it</>, cls: 'bad' },
    { lane: 1, col: 5, body: <>new owner writes its data</>, cls: 'bad' },
    { lane: 0, col: 6, body: <>memset ends: <code>0x01</code> over new data</>, cls: 'bad' },
    { lane: 1, col: 6, body: <>new owner reads junk</>, cls: 'bad' },
  ],
};

const SLOT: Record<TlMode, { ref: number; text: string; tone?: 'bad' | 'good' }[]> = {
  ok: [
    { ref: 1, text: 'In use by the exiting process.' },
    { ref: 1, text: 'CPU 0 holds the lock and starts freeing slot 3.' },
    { ref: 1, text: 'Lock released, but ref = 1 still marks the slot as taken.' },
    { ref: 1, text: 'Being wiped with 0x01. Nobody else can own it.' },
    { ref: 1, text: 'superalloc() sees ref = 1 and moves on.' },
    { ref: 1, text: 'Wipe still running. Still reserved.' },
    { ref: 0, text: 'Wipe finished, then ref = 0 under the lock. Safe to reuse.', tone: 'good' },
  ],
  bug: [
    { ref: 1, text: 'In use by the exiting process.' },
    { ref: 1, text: 'CPU 0 holds the lock and starts freeing slot 3.' },
    { ref: 0, text: 'Marked free before the wipe has even started.', tone: 'bad' },
    { ref: 0, text: 'Being wiped, but it looks free to every other CPU.', tone: 'bad' },
    { ref: 1, text: 'CPU 1 handed slot 3 to a new process mid-wipe.', tone: 'bad' },
    { ref: 1, text: 'New data and 0x01 junk interleave.', tone: 'bad' },
    { ref: 1, text: 'Corrupted: the new owner\'s 2 MB is junk.', tone: 'bad' },
  ],
};

function Timeline({ mode, t }: { mode: TlMode; t: number }) {
  const evs = TL[mode];
  return (
    <div className="tl">
      <span />
      {[1, 2, 3, 4, 5, 6].map((c) => (
        <span key={c} className="tl-head" style={{ gridColumn: c + 1, gridRow: 1, color: c === t ? 'var(--amber)' : undefined }}>
          t{c}
        </span>
      ))}
      <span className="tl-lane c0" style={{ gridColumn: 1, gridRow: 2 }}>
        CPU 0<small>superfree()</small>
      </span>
      <span className="tl-lane c1" style={{ gridColumn: 1, gridRow: 3 }}>
        CPU 1<small>superalloc()</small>
      </span>
      {evs.map((e, i) => {
        const end = e.col + (e.span ?? 1) - 1;
        const hidden = t < e.col;
        const now = !hidden && t <= end;
        return (
          <div
            key={`${mode}-${i}`}
            className={`tl-ev ${e.cls ?? ''} ${hidden ? 'hidden' : ''} ${now ? 'now' : ''}`}
            style={{ gridColumn: `${e.col + 1} / span ${e.span ?? 1}`, gridRow: e.lane + 2 }}
          >
            {e.body}
          </div>
        );
      })}
    </div>
  );
}

/* ==========================================================================
   Lab
   ========================================================================== */

type Trigger = 'shrink' | 'cow';
type TlbMode = 'single' | 'smp' | 'fix';

interface S {
  demote: 'super' | 'split' | 'after';
  trigger: Trigger | null;
  run: number;
  tl: TlMode | null;
  t: number;
  bugSeen: boolean;
  tlb: TlbMode | null;
  tt: number;
  smpSeen: boolean;
}

const init = (): S => ({
  demote: 'super',
  trigger: null,
  run: 0,
  tl: null,
  t: 0,
  bugSeen: false,
  tlb: null,
  tt: 0,
  smpSeen: false,
});

const COW_CELL = 37; // VA 0x225000 → page (0x25000 / 0x1000) = 37 of the superpage

export function LifecycleLab({ onInteract, onFinished }: LabProps) {
  const { step, max, s, setS, go, later } = useLab<S>(3, init);
  const poke = () => onInteract();

  /* ---------------- Beat 1: demote() ---------------- */
  if (step === 0) {
    const split = s.demote !== 'super';
    const after = s.demote === 'after';
    const runDemote = (tr: Trigger) => {
      poke();
      sound.click();
      setS((p) => ({ ...p, demote: 'super', trigger: tr, run: p.run + 1 }));
      later(350, () => {
        sound.panic();
        setS((p) => ({ ...p, demote: 'split' }));
      });
      later(1300, () => {
        sound.claim();
        setS((p) => ({ ...p, demote: 'after' }));
      });
    };
    const wires: WireSpec[] = split
      ? [
          { from: 'n-l1', to: 'n-l0', tone: 'amber', fromSide: 'bottom', toSide: 'top' },
          { from: 'n-l0', to: 'g-all', tone: 'amber' },
        ]
      : [{ from: 'n-l1', to: 'g-all', tone: 'emerald' }];
    const con: LabConsole = !s.trigger
      ? { text: 'p->sz = 0x400000. VA [0x200000, 0x400000) is one 2 MB superpage behind one L1 leaf PTE.' }
      : !after
        ? { text: 'demote(): kalloc() a fresh L0 table, then point its 512 PTEs at 512 private 4 KB pages holding the same bytes.' }
        : s.trigger === 'shrink'
          ? { text: 'uvmdealloc(): sbrk(-4096) ends mid-superpage → demote() → uvmunmap() frees only VA 0x3FF000. p->sz = 0x3FF000.', tone: 'good' }
          : { text: 'COW write at VA 0x225000 with 8/8 superpages busy: superalloc() returns 0 → demote() → ordinary 4 KB COW copies one page.', tone: 'good' };

    return (
      <LabShell
        step={step}
        total={3}
        max={max}
        onJump={go}
        kicker="01 · demote()"
        title="Split one PTE into 512"
        body={
          <>
            A superpage is one L1 leaf PTE: all 2 MB or nothing. <code>demote()</code> swaps it for an L0 table of 512 PTEs.
          </>
        }
        controlsLabel="Trigger a demotion"
        controls={
          <>
            <Act
              icon={<Scissors size={18} />}
              label="sbrk(-4096)"
              sub="shrink 4 KB into the superpage"
              on={s.trigger === 'shrink'}
              state={!s.trigger ? 'do' : undefined}
              disabled={s.trigger !== null && !after}
              onClick={() => runDemote('shrink')}
            />
            <Act
              icon={<Split size={18} />}
              label="COW write, 8/8 superpages busy"
              sub="superalloc() returns 0"
              on={s.trigger === 'cow'}
              disabled={s.trigger !== null && !after}
              onClick={() => runDemote('cow')}
            />
          </>
        }
        cta={{ label: 'Next: superfree() and its lock', enabled: after, onClick: () => { sound.step(); go(1); }, hint: 'Trigger a demotion' }}
        stageTone={after ? 'fixed' : undefined}
        console={con}
        wires={wires}
      >
        <div style={{ minHeight: 40, display: 'flex', justifyContent: 'center' }}>
          {split && (
            <span key={s.demote} className={`event ${after ? 'good' : ''}`}>
              {after
                ? s.trigger === 'shrink'
                  ? 'PTE[511] cleared · that 4 KB page kfree()d'
                  : `page ${COW_CELL} copied privately · the other 511 untouched`
                : '1 L1 leaf → 1 L0 table × 512 PTEs'}
            </span>
          )}
        </div>
        <div className="sv-split" style={{ gridTemplateColumns: 'minmax(0, 0.8fr) minmax(0, 1.2fr)', gap: 64 }}>
          <div className="stack gap-xl">
            <div className={`node ${split ? 'active' : 'good'}`} data-anchor="n-l1">
              <span className="node-title">L1 PTE for VA 0x200000</span>
              <Flags value={split ? bits('V') : bits('VRWU')} show={['V', 'R', 'W', 'X', 'U']} />
              <span className="node-code">{split ? 'R=W=X=0 → branch to L0' : 'R|W ≠ 0 → 2 MB leaf'}</span>
            </div>
            <div
              className={`node ${split ? 'active' : 'off'}`}
              data-anchor="n-l0"
              style={{ borderStyle: split ? undefined : 'dashed' }}
            >
              <span className="node-title">{split ? 'Fresh L0 table' : 'No L0 table'}</span>
              <span className="node-sub">
                {!split
                  ? 'Nothing below the leaf yet.'
                  : after && s.trigger === 'shrink'
                    ? '511 valid PTEs · PTE[511] cleared'
                    : '512 PTEs → 512 private 4 KB pages'}
              </span>
            </div>
          </div>
          <PageGrid
            key={s.run}
            gridAnchor="g-all"
            split={split}
            blockLabel="1 × 2 MB superpage"
            blockSub="[0x200000, 0x400000) · one L1 leaf PTE"
            left="VA 0x200000"
            right="0x3FFFFF"
            cellClass={(i) => {
              if (!after) return '';
              if (s.trigger === 'shrink') return i === 511 ? 'freed' : '';
              return i === COW_CELL ? 'copy' : '';
            }}
          />
        </div>
      </LabShell>
    );
  }

  /* ---------------- Beat 2: superfree() race ---------------- */
  if (step === 1) {
    const playing = s.tl !== null && s.t < 6;
    const runTl = (mode: TlMode) => {
      poke();
      sound.click();
      setS((p) => ({ ...p, tl: mode, t: 1 }));
      for (let k = 2; k <= 6; k++) {
        later((k - 1) * 550, () => {
          if (mode === 'bug' && k >= 4) sound.panic();
          else sound.step();
          setS((p) => ({ ...p, t: k, bugSeen: p.bugSeen || (mode === 'bug' && k === 6) }));
        });
      }
    };
    const slot = s.tl ? SLOT[s.tl][s.t] : SLOT.ok[0];
    const finalBad = s.tl === 'bug' && s.t === 6;
    const finalGood = s.tl === 'ok' && s.t === 6;
    const con: LabConsole = !s.tl
      ? { text: 'Slot 3 of the 8-superpage pool is being freed on CPU 0 while CPU 1 asks for a superpage.' }
      : finalBad
        ? { text: 'superalloc() stole slot 3 mid-wipe; the unlocked memset overwrote the new owner. ref[i] = 0 must come after memset.', tone: 'bad' }
        : finalGood
          ? { text: 'ref[i] = 1 acted as the ownership guard while memset ran outside the lock ✓', tone: 'good' }
          : { text: slot.text, tone: slot.tone === 'bad' ? 'bad' : undefined };

    return (
      <LabShell
        step={step}
        total={3}
        max={max}
        onJump={go}
        kicker="02 · superfree()"
        title="Keep ref = 1 until it's wiped"
        body={
          <>
            <code>superfree()</code> drops the lock before the slow 2 MB <code>memset</code>. <code>ref[i]</code> staying 1 stops{' '}
            <code>superalloc()</code> grabbing the slot mid-wipe.
          </>
        }
        controlsLabel="Replay the race"
        controls={
          <>
            <Act
              icon={<ShieldCheck size={18} />}
              label="Run correct superfree()"
              sub="ref[i] = 0 after memset"
              variant="fix"
              on={s.tl === 'ok'}
              disabled={playing}
              onClick={() => runTl('ok')}
            />
            <Act
              icon={<Bug size={18} />}
              label="Bug: ref[i] = 0 before memset"
              sub="zero it, then release the lock"
              variant="danger"
              on={s.tl === 'bug'}
              state={!s.bugSeen && !playing ? 'do' : undefined}
              disabled={playing}
              onClick={() => runTl('bug')}
            />
          </>
        }
        cta={{ label: 'Next: the TLB', enabled: s.bugSeen, onClick: () => { sound.step(); go(2); }, hint: 'Replay the bug once' }}
        stageTone={finalBad ? 'danger' : finalGood ? 'fixed' : undefined}
        console={con}
      >
        <Timeline mode={s.tl ?? 'ok'} t={s.tl ? s.t : 0} />
        <div className={`slotbox ${slot.tone ?? ''}`} key={`${s.tl}-${s.t}`}>
          <span className="slotbox-name">Slot 3</span>
          <span className="slotbox-text">{slot.text}</span>
          <span className={`ref ${slot.ref >= 1 ? 'two' : slot.tone === 'good' ? '' : 'zero'}`}>ref[3] = {slot.ref}</span>
        </div>
      </LabShell>
    );
  }

  /* ---------------- Beat 3: TLB ---------------- */
  const mode = s.tlb;
  const tt = s.tt;
  const runTlb = (m: TlbMode) => {
    poke();
    sound.click();
    setS((p) => ({ ...p, tlb: m, tt: 0 }));
    later(800, () => {
      sound.step();
      setS((p) => ({ ...p, tt: 1 }));
    });
    later(1700, () => {
      sound.step();
      setS((p) => ({ ...p, tt: 2 }));
    });
    later(2600, () => {
      if (m === 'smp') sound.panic();
      else sound.claim();
      setS((p) => ({ ...p, tt: 3, smpSeen: p.smpSeen || m === 'smp' }));
    });
  };
  const multi = mode === 'smp' || mode === 'fix';
  const pteBits = !mode || tt === 0 ? bits('VRWU') : bits('VRUC');
  // CPU 0 TLB entry
  const tlb0: 'fresh' | 'stale' | 'flushed' | 'refill' = !mode || tt === 0 ? 'fresh' : tt === 1 ? 'stale' : tt === 2 ? 'flushed' : 'refill';
  // CPU 1 TLB entry (multi-threaded only)
  const tlb1: 'fresh' | 'stale' | 'flushed' | 'refill' =
    !multi || tt === 0 ? 'fresh' : tt === 1 ? 'stale' : mode === 'smp' ? 'stale' : tt === 2 ? 'flushed' : 'refill';
  const corrupted = mode === 'smp' && tt === 3;
  const faultedOk = (mode === 'single' || mode === 'fix') && tt === 3;

  const entryText = (st: typeof tlb0) =>
    st === 'flushed' ? 'flushed' : st === 'stale' ? 'VA 0x3000 → W=1 (stale)' : st === 'refill' ? 'VA 0x3000 → W=0' : 'VA 0x3000 → W=1';

  const wires: WireSpec[] = [{ from: 'pte', to: 'frm', tone: 'muted', fromSide: 'bottom', toSide: 'top' }];
  if (tlb0 !== 'flushed') wires.push({ from: 'tlb0', to: 'pte', tone: tlb0 === 'stale' ? 'crimson' : 'amber', style: tlb0 === 'stale' ? 'dashed' : 'solid' });
  if (multi && tlb1 !== 'flushed')
    wires.push({ from: 'tlb1', to: corrupted ? 'frm' : 'pte', tone: tlb1 === 'stale' ? 'crimson' : 'steel', style: tlb1 === 'stale' && !corrupted ? 'dashed' : 'solid' });

  const CON: Record<TlbMode, string[]> = {
    single: [
      'P1 has one thread. CPU 0\'s TLB caches VA 0x3000 → W=1. P1 calls fork().',
      'uvmcopy() clears W in the PTE. No sfence.vma here, so CPU 0\'s TLB entry is now stale.',
      'Return to user: trampoline.S userret runs sfence.vma zero, zero → TLB flushed.',
      'Next store misses the TLB, walks the PTE, sees W=0 → scause 15 → cowfault() ✓',
    ],
    smp: [
      'Thread A forks on CPU 0 while thread B of the same process runs in user mode on CPU 1.',
      'uvmcopy() clears W in the PTE. Both CPUs still cache W=1.',
      'CPU 0 flushes on userret. CPU 1 never entered the kernel, so its TLB still says W=1.',
      'Thread B stores through the stale W=1: no fault, the shared frame is overwritten. Needs a TLB shootdown.',
    ],
    fix: [
      'Same two threads, but the kernel now does TLB shootdowns.',
      'uvmcopy() clears W in the PTE. Both CPUs still cache W=1.',
      'Shootdown: an IPI makes CPU 1 run sfence.vma too → its stale entry is gone.',
      'Thread B\'s store misses the TLB, sees W=0 → scause 15 → cowfault() copies ✓',
    ],
  };
  const con: LabConsole = !mode
    ? { text: 'RISC-V never snoops PTE stores. A TLB entry stays until something runs sfence.vma.' }
    : { text: CON[mode][tt], tone: corrupted ? 'bad' : faultedOk ? 'good' : undefined };

  const event =
    mode && tt === 3
      ? corrupted
        ? { text: 'CPU 1: store hits TLB W=1 → no fault → shared frame written', tone: 'bad' as const }
        : { text: 'TLB miss → walk → W=0 → STORE PAGE FAULT (scause 15)', tone: 'good' as const }
      : mode && tt === 2
        ? { text: mode === 'fix' ? 'IPI → CPU 1: sfence.vma' : 'userret: sfence.vma zero, zero', tone: undefined }
        : null;

  return (
    <LabShell
      step={step}
      total={3}
      max={max}
      onJump={go}
      kicker="03 · TLB"
      title="The TLB still says W=1"
      body={
        <>
          <code>uvmcopy()</code> clears W in memory, not in the TLB. xv6 is safe because <code>trampoline.S</code> runs{' '}
          <code>sfence.vma</code> on every return to user mode.
        </>
      }
      controlsLabel="Run fork()"
      controls={
        <>
          <Act
            compact
            icon={<Cpu size={18} />}
            label="Single-threaded xv6"
            sub="one thread, flush on userret"
            on={mode === 'single'}
            state={!mode ? 'do' : undefined}
            onClick={() => runTlb('single')}
          />
          <Act
            compact
            icon={<Users size={18} />}
            label="Two threads on two CPUs"
            sub="thread B keeps running"
            variant="danger"
            on={mode === 'smp'}
            state={mode === 'single' && !s.smpSeen ? 'do' : undefined}
            onClick={() => runTlb('smp')}
          />
          <Act
            compact
            icon={<Network size={18} />}
            label="Add a TLB shootdown"
            sub="IPI + sfence.vma on every CPU"
            variant="fix"
            on={mode === 'fix'}
            disabled={!s.smpSeen}
            onClick={() => runTlb('fix')}
          />
        </>
      }
      cta={{
        label: 'Practice Topic 05 questions',
        enabled: s.smpSeen,
        hint: 'Run the two-CPU case',
        onClick: () => {
          sound.claim();
          onFinished();
        },
      }}
      stageTone={corrupted ? 'danger' : faultedOk ? 'fixed' : undefined}
      console={con}
      wires={wires}
    >
      <div style={{ minHeight: 40, display: 'flex', justifyContent: 'center' }}>
        {event && (
          <span key={event.text} className={`event ${event.tone ?? ''}`}>
            {event.text}
          </span>
        )}
      </div>
      <div className="tlb-map">
        <div className="cpu c0">
          <span className="cpu-name">CPU 0</span>
          <span className="cpu-sub">{multi ? 'P1 thread A · calls fork()' : 'P1 · calls fork()'}</span>
          <div className={`tlbe ${tlb0}`} data-anchor="tlb0">
            <span className="tlbe-head">
              <span>TLB</span>
              <span>{tlb0 === 'refill' ? 'refilled' : tlb0}</span>
            </span>
            <span className="tlbe-val">{entryText(tlb0)}</span>
          </div>
        </div>

        <div className="stack gap-xl">
          <div className={`node ${mode && tt >= 1 ? 'active' : ''}`} data-anchor="pte">
            <span className="node-title">PTE in memory · VA 0x3000</span>
            <Flags value={pteBits} show={['V', 'R', 'W', 'U', 'COW']} />
          </div>
          <Frame
            anchor="frm"
            pa="0x80101000"
            tag="shared with the child"
            value={corrupted ? 'buf[0] = 42' : 'buf[0] = 99'}
            refcount={mode && tt >= 1 ? 2 : 1}
            state={corrupted ? 'bad' : mode && tt >= 1 ? 'shared' : undefined}
          />
        </div>

        <div className={`cpu c1 ${multi ? '' : 'off'}`}>
          <span className="cpu-name">CPU 1</span>
          <span className="cpu-sub">{multi ? 'P1 thread B · user mode' : 'running some other process'}</span>
          {multi ? (
            <div className={`tlbe ${tlb1}`} data-anchor="tlb1">
              <span className="tlbe-head">
                <span>TLB</span>
                <span>{tlb1 === 'refill' ? 'refilled' : tlb1}</span>
              </span>
              <span className="tlbe-val">{entryText(tlb1)}</span>
            </div>
          ) : (
            <div className="tlbe flushed">
              <span className="tlbe-head">
                <span>TLB</span>
                <span>n/a</span>
              </span>
              <span className="tlbe-val">no P1 entries</span>
            </div>
          )}
        </div>
      </div>
    </LabShell>
  );
}
