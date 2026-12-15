import React from 'react';
import { ArrowDownToLine, ArrowUpFromLine, Bug, Download, ShieldCheck } from 'lucide-react';
import { sound } from '../../engine/sound';
import { Act, Frame, LabConsole, LabShell, Proc, Pte, WireSpec, bits, useLab } from './primitives';
import { MemS, ProcS, memWires } from './MemMap';
import './faultCopyout.css';

interface LabProps {
  onInteract: () => void;
  onFinished: () => void;
}

/* ==========================================================================
   Local layout: optional kernel lane above P1 | RAM | P2, event pill below.
   (Own composition so the kernel wire can drop straight into a frame top.)
   ========================================================================== */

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

function CopyMap({ m, lane }: { m: MemS; lane?: React.ReactNode }) {
  return (
    <>
      {lane}
      <div className="memmap">
        <div className="memcol">
          <span className="memcol-label">P1 page table</span>
          <ProcView k="p1" p={m.p1} />
        </div>
        <div className="memcol">
          {m.frames.map((f) => (
            <Frame key={f.id} anchor={`f-${f.id}`} pa={f.pa} tag={f.tag} value={f.value} refcount={f.ref} state={f.state} />
          ))}
        </div>
        {m.p2 && (
          <div className="memcol">
            <span className="memcol-label" style={{ textAlign: 'right' }}>
              P2 page table
            </span>
            <ProcView k="p2" p={m.p2} />
          </div>
        )}
      </div>
      <div style={{ minHeight: 40, display: 'flex', justifyContent: 'center' }}>
        {m.event && (
          <span key={m.event.text} className={`event ${m.event.tone ?? ''}`}>
            {m.event.text}
          </span>
        )}
      </div>
    </>
  );
}

function KernelLane({
  state,
  title,
  sub,
  trap,
}: {
  state: '' | 'active' | 'bad' | 'good';
  title: string;
  sub: string;
  trap?: { state: '' | 'off' | 'active' | 'good'; text: string };
}) {
  return (
    <div className="kern-row">
      <div />
      <div className={`node ${state}`} data-anchor="kern">
        <span className="kern-tag">Kernel · supervisor mode</span>
        <div className="node-code" style={{ color: 'var(--bone)', fontWeight: 700 }}>
          {title}
        </div>
        <div className="node-sub">{sub}</div>
      </div>
      {trap ? (
        <div className={`node ${trap.state}`} style={{ borderStyle: trap.state === 'off' ? 'dashed' : undefined }}>
          <span className="kern-tag">usertrap() · scause 15</span>
          <div className="node-sub">{trap.text}</div>
        </div>
      ) : (
        <div />
      )}
    </div>
  );
}

/* ---------- memory states ---------- */

const OLD_PA = '0x80101000';
const NEW_PA = '0x80102000';

function memShared(): MemS {
  return {
    p1: { name: 'P1', sub: 'parent', state: 'live', ptes: [{ id: 'buf', va: '0x3000', tag: 'buf', bits: bits('VRUC'), to: 'old' }] },
    p2: { name: 'P2', sub: 'child', state: 'live', ptes: [{ id: 'buf', va: '0x3000', tag: 'buf', bits: bits('VRUC'), to: 'old' }] },
    frames: [{ id: 'old', pa: OLD_PA, tag: 'buf page · shared', value: 'buf[0] = 99', ref: 2, state: 'shared' }],
  };
}

/** P2 has its own copy after cowfault(). order decides which frame sits on top (the write target goes on top). */
function memSplit(order: 'old-top' | 'new-top', oldVal = 'buf[0] = 99', newVal = 'buf[0] = 99'): MemS {
  const m = memShared();
  m.p2!.ptes[0] = { id: 'buf', va: '0x3000', tag: 'buf', bits: bits('VRWU'), to: 'new', tone: 'good' };
  const oldF = { id: 'old', pa: OLD_PA, tag: 'buf page · P1 only', value: oldVal, ref: 1 };
  const newF = { id: 'new', pa: NEW_PA, tag: 'cowfault() copy · P2 only', value: newVal, ref: 1, state: 'private' as const };
  m.frames = order === 'old-top' ? [oldF, newF] : [newF, oldF];
  return m;
}

/* ==========================================================================
   Beat 2 — patched copyout(), with and without the re-walk
   ========================================================================== */

const STALE_LINES = [
  'pa0 = walkaddr(pagetable, va0);  // too early',
  'pte = walk(pagetable, va0, 0);',
  'if((*pte & PTE_W) == 0)',
  '  if(cowfault(pagetable, va0) < 0) return -1;',
  'memmove((void*)(pa0 + (dstva - va0)), src, n);',
];

const REWALK_LINES = [
  'pte = walk(pagetable, va0, 0);',
  'if((*pte & PTE_W) == 0)',
  '  if(cowfault(pagetable, va0) < 0) return -1;',
  'pa0 = walkaddr(pagetable, va0);  // re-walk',
  'memmove((void*)(pa0 + (dstva - va0)), src, n);',
];

interface PatchStep {
  line: number;
  mark: 'on' | 'bad' | 'good';
  pa0: string;
  mem: () => MemS;
  target?: 'old' | 'new';
  end?: 'bad' | 'good';
  console: string;
}

const STALE_TRACE: PatchStep[] = [
  {
    line: 0,
    mark: 'on',
    pa0: OLD_PA,
    mem: memShared,
    console: `pa0 = ${OLD_PA}: the shared frame.`,
  },
  {
    line: 3,
    mark: 'on',
    pa0: OLD_PA,
    mem: () => memSplit('old-top'),
    console: `cowfault() gave P2 a private copy at ${NEW_PA}, but pa0 still holds ${OLD_PA}.`,
  },
  {
    line: 4,
    mark: 'bad',
    pa0: OLD_PA,
    target: 'old',
    end: 'bad',
    mem: () => {
      const m = memSplit('old-top', 'buf[0] = 7');
      m.frames[0] = { ...m.frames[0], state: 'bad', tag: "← memmove wrote here: P1's page" };
      m.frames[1] = { ...m.frames[1], tag: "P2's copy · never written" };
      m.p1.ptes[0] = { ...m.p1.ptes[0], tone: 'bad', wire: 'crimson' };
      m.event = { text: 'memmove used a stale pa0', tone: 'bad' };
      return m;
    },
    console: "Stale pa0: P1 now reads 7, and P2's own copy still says 99. Both wrong.",
  },
];

const REWALK_TRACE: PatchStep[] = [
  { line: 1, mark: 'on', pa0: '—', mem: memShared, console: 'PTE has W = 0, so this is a COW page.' },
  {
    line: 2,
    mark: 'on',
    pa0: '—',
    mem: () => memSplit('new-top'),
    console: `cowfault() split the page: P2 now maps ${NEW_PA} with W = 1.`,
  },
  {
    line: 3,
    mark: 'good',
    pa0: NEW_PA,
    mem: () => memSplit('new-top'),
    console: `Re-walk: pa0 = walkaddr(pagetable, va0) = ${NEW_PA}.`,
  },
  {
    line: 4,
    mark: 'good',
    pa0: NEW_PA,
    target: 'new',
    end: 'good',
    mem: () => {
      const m = memSplit('new-top', 'buf[0] = 99', 'buf[0] = 7');
      m.frames[0] = { ...m.frames[0], state: 'good', tag: "← memmove wrote P2's copy" };
      m.frames[1] = { ...m.frames[1], state: 'good' };
      m.event = { text: 'child = 7 · parent = 99', tone: 'good' };
      return m;
    },
    console: 'P2 reads 7, P1 keeps 99. Re-walking after cowfault() is the second trap.',
  },
];

/* ==========================================================================
   Lab
   ========================================================================== */

type B1 = 'ready' | 'write' | 'done';
type B3 = 'ready' | 'copyin' | 'copyout-fault' | 'copyout-done';

interface S {
  b1: B1;
  patch: 'stale' | 'rewalk' | null;
  ti: number;
  ran: ('stale' | 'rewalk')[];
  b3: B3;
  didCopyin: boolean;
}

const init = (): S => ({ b1: 'ready', patch: null, ti: 0, ran: [], b3: 'ready', didCopyin: false });

export function CopyoutLab({ onInteract, onFinished }: LabProps) {
  const { step, max, s, setS, go, later } = useLab<S>(3, init);
  const poke = () => onInteract();

  /* ---------- Beat 1: the backdoor ---------- */
  if (step === 0) {
    const m = memShared();
    let con: LabConsole = { text: 'P1 and P2 share buf (W=0, COW=1, ref = 2). P2 calls read(fds[0], buf, 1); the pipe holds x = 7.' };
    const wires: WireSpec[] = [];
    if (s.b1 !== 'ready') wires.push({ from: 'kern', to: 'f-old', tone: 'crimson', style: 'flow', fromSide: 'bottom', toSide: 'top' });
    if (s.b1 === 'write') {
      con = { text: 'sys_read() → pipe read → copyout(): memmove() straight into the frame through the kernel map.' };
    }
    if (s.b1 === 'done') {
      m.frames[0] = { ...m.frames[0], value: 'buf[0] = 7', state: 'bad', tag: 'still shared · W=0 ignored' };
      m.p1.ptes[0].tone = 'bad';
      m.event = { text: 'parent prints buf[0] = 7 (expected 99)', tone: 'bad' };
      con = {
        text: 'No page fault: the store ran in S-mode, so usertrap() never saw it. Unpatched copyout() corrupts the parent.',
        tone: 'bad',
      };
    }
    return (
      <LabShell
        step={step}
        total={3}
        max={max}
        onJump={go}
        kicker="01 · Supervisor-mode write"
        kickerTone="crimson"
        title="read() corrupts the parent from kernel mode"
        body={
          <>
            <code>read(pipe, buf, n)</code> fills <code>buf</code> via <code>copyout()</code>, in supervisor mode. That store
            never raises a user page fault, so <code>usertrap()</code> can&apos;t split the page.
          </>
        }
        controls={
          <Act
              compact
            icon={<Download size={18} />}
            label="P2 runs read(fds[0], buf, 1)"
            sub="unpatched copyout()"
            state={s.b1 === 'ready' ? 'do' : 'done'}
            disabled={s.b1 !== 'ready'}
            onClick={() => {
              poke();
              sound.step();
              setS({ ...s, b1: 'write' });
              later(1200, () => {
                sound.panic();
                setS((p) => ({ ...p, b1: 'done' }));
              });
            }}
          />
        }
        cta={{
          label: 'Next: patch copyout()',
          enabled: s.b1 === 'done',
          onClick: () => {
            sound.step();
            go(1);
          },
        }}
        stageTone={s.b1 === 'done' ? 'danger' : undefined}
        console={con}
        wires={[...memWires(m), ...wires]}
      >
        <CopyMap
          m={m}
          lane={
            <KernelLane
              state={s.b1 === 'ready' ? '' : s.b1 === 'write' ? 'active' : 'bad'}
              title="copyout(pagetable, buf, &c, 1)"
              sub="writes through the kernel's direct map"
              trap={{ state: s.b1 === 'ready' ? '' : 'off', text: s.b1 === 'ready' ? 'handles U-mode stores' : 'never runs: no U-mode store' }}
            />
          }
        />
      </LabShell>
    );
  }

  /* ---------- Beat 2: patch + re-walk ---------- */
  if (step === 1) {
    const trace = s.patch === 'stale' ? STALE_TRACE : s.patch === 'rewalk' ? REWALK_TRACE : null;
    const t = trace ? trace[Math.min(s.ti, trace.length - 1)] : null;
    const lines = s.patch === 'rewalk' ? REWALK_LINES : STALE_LINES;
    const marks: Record<number, 'on' | 'bad' | 'good' | 'dim'> = {};
    if (t) marks[t.line] = t.mark;
    const m = t ? t.mem() : memShared();
    const tracing = !!trace && s.ti < trace.length - 1;
    const wires: WireSpec[] = [...memWires(m)];
    if (t?.target) {
      wires.push({ from: 'mm', to: `f-${t.target}`, tone: t.end === 'bad' ? 'crimson' : 'emerald', style: 'flow', fromSide: 'bottom', toSide: 'top' });
    }

    const runPatch = (patch: 'stale' | 'rewalk') => {
      poke();
      sound.click();
      const tr = patch === 'stale' ? STALE_TRACE : REWALK_TRACE;
      setS({ ...s, patch, ti: 0, ran: s.ran.includes(patch) ? s.ran : [...s.ran, patch] });
      for (let i = 1; i < tr.length; i++) {
        later(i * 1000, () => {
          const st = tr[i];
          if (st.end === 'bad') sound.panic();
          else if (st.end === 'good') sound.claim();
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
        kicker="02 · The patch"
        title="Fault it by hand, then re-walk the address"
        body={
          <>
            If <code>(*pte &amp; PTE_W) == 0</code>, call <code>cowfault(pagetable, va0)</code> first. It moves the page, so take{' '}
            <code>pa0</code> from <code>walkaddr()</code> <strong>after</strong> it.
          </>
        }
        controlsLabel="P2 runs read(fds[0], buf, 1)"
        controls={
          <>
            <Act
              compact
              icon={<Bug size={18} />}
              label="Patch without re-walk"
              sub="pa0 looked up before cowfault()"
              variant="danger"
              state={s.ran.length === 0 ? 'do' : undefined}
              disabled={tracing}
              on={s.patch === 'stale'}
              onClick={() => runPatch('stale')}
            />
            <Act
              compact
              icon={<ShieldCheck size={18} />}
              label="Patch with re-walk"
              sub="pa0 = walkaddr() after cowfault()"
              variant="fix"
              state={s.ran.includes('stale') && !s.ran.includes('rewalk') ? 'do' : undefined}
              disabled={tracing}
              on={s.patch === 'rewalk'}
              onClick={() => runPatch('rewalk')}
            />
          </>
        }
        cta={{
          label: 'Next: does copyin() need this?',
          enabled: s.ran.length === 2 && !tracing,
          hint: 'Run both patches',
          onClick: () => {
            sound.step();
            go(2);
          },
        }}
        stageTone={t?.end === 'bad' ? 'danger' : t?.end === 'good' ? 'fixed' : undefined}
        console={t ? { text: t.console, tone: t.end } : { text: 'Patched copyout() checks PTE_W before writing. Pick a version.' }}
        wires={wires}
      >
        <div className="stage-pair">
          <pre className="listing">
            {lines.map((l, i) => (
              <span key={i} className={`ln ${marks[i] ?? ''}`} data-anchor={i === 4 ? 'mm' : undefined}>
                {l}
              </span>
            ))}
          </pre>
          <div className="regs-col">
            <div className="reg">
              <span>pa0</span>
              <b style={{ color: t?.end === 'bad' ? 'var(--crimson-hi)' : t?.pa0 === NEW_PA ? 'var(--emerald)' : 'var(--bone)' }}>
                {t ? t.pa0 : '—'}
              </b>
            </div>
            <div className="reg">
              <span>P2 PTE</span>
              <b>{t && t.mem().p2!.ptes[0].to === 'new' ? NEW_PA : OLD_PA}</b>
            </div>
          </div>
        </div>
        <CopyMap m={m} />
      </LabShell>
    );
  }

  /* ---------- Beat 3: copyin() boundary ---------- */
  let m: MemS = memShared();
  const wires: WireSpec[] = [];
  let laneState: '' | 'active' | 'bad' | 'good' = '';
  let laneTitle = 'copyin / copyout';
  let laneSub = 'the kernel touching user memory';
  let con: LabConsole = { text: 'Back to the shared buf (ref = 2). Kernel reads and kernel writes are different.' };

  if (s.b3 === 'copyin') {
    laneState = 'good';
    laneTitle = 'copyin(pagetable, &c, buf, 1)';
    laneSub = 'reads user memory only';
    wires.push({ from: 'f-old', to: 'kern', tone: 'emerald', style: 'flow', fromSide: 'top', toSide: 'bottom' });
    m.frames[0] = { ...m.frames[0], tag: 'buf page · still shared, untouched' };
    m.event = { text: 'copyin() read buf[0] = 99 · no fault, no copy', tone: 'good' };
    con = { text: 'COW copies only on WRITE. copyin() just reads, so P1 and P2 keep sharing one frame (ref = 2).', tone: 'good' };
  } else if (s.b3 === 'copyout-fault') {
    laneState = 'active';
    laneTitle = 'copyout(pagetable, buf, &c, 1)';
    laneSub = 'patched: W = 0 → cowfault() first';
    m.p2!.ptes[0].tone = 'hot';
    m.event = { text: 'copyout() sees W = 0 → cowfault(pagetable, va0)' };
    con = { text: 'Writing is different: the patched copyout() splits the page before memmove().' };
  } else if (s.b3 === 'copyout-done') {
    laneState = 'good';
    laneTitle = 'copyout(pagetable, buf, &c, 1)';
    laneSub = 'patched: re-walked pa0, then wrote';
    m = memSplit('new-top', 'buf[0] = 99', 'buf[0] = 7');
    m.frames[0] = { ...m.frames[0], state: 'good' };
    wires.push({ from: 'kern', to: 'f-new', tone: 'emerald', style: 'flow', fromSide: 'bottom', toSide: 'top' });
    m.event = { text: 'child = 7 · parent = 99', tone: 'good' };
    con = { text: 'Reads share. Writes split. That is the whole COW contract, in user mode and in the kernel.', tone: 'good' };
  }

  const busy = s.b3 === 'copyout-fault';

  return (
    <LabShell
      step={step}
      total={3}
      max={max}
      onJump={go}
      kicker="03 · Boundary check"
      kickerTone="emerald"
      title="copyin() only reads. Sharing stays safe."
      body={
        <>
          <code>write()</code> reads user memory via <code>copyin()</code>. Reads never change a COW frame, so no{' '}
          <code>cowfault()</code>.
        </>
      }
      controlsLabel="Kernel touches P2's buf"
      controls={
        <>
          <Act
              compact
            icon={<ArrowUpFromLine size={18} />}
            label="P2 runs write(fds[1], buf, 1)"
            sub="copyin(): kernel reads"
            state={s.didCopyin ? 'done' : 'do'}
            disabled={busy}
            on={s.b3 === 'copyin'}
            onClick={() => {
              poke();
              sound.claim();
              setS({ ...s, b3: 'copyin', didCopyin: true });
            }}
          />
          <Act
              compact
            icon={<ArrowDownToLine size={18} />}
            label="P2 runs read(fds[0], buf, 1)"
            sub="patched copyout(): kernel writes"
            disabled={busy}
            on={s.b3.startsWith('copyout')}
            onClick={() => {
              poke();
              sound.step();
              setS({ ...s, b3: 'copyout-fault' });
              later(1100, () => {
                sound.claim();
                setS((p) => ({ ...p, b3: 'copyout-done' }));
              });
            }}
          />
        </>
      }
      cta={{
        label: 'Practice Topic 03 questions',
        enabled: s.didCopyin && !busy,
        hint: 'Run copyin() once',
        onClick: () => {
          sound.claim();
          onFinished();
        },
      }}
      stageTone={s.b3 === 'copyin' || s.b3 === 'copyout-done' ? 'fixed' : undefined}
      console={con}
      wires={[...memWires(m), ...wires]}
    >
      <CopyMap m={m} lane={<KernelLane state={laneState} title={laneTitle} sub={laneSub} />} />
    </LabShell>
  );
}
