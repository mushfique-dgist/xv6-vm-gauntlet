import React, { useState } from 'react';
import { BookOpen, Cpu, Eye, Layers, ShieldCheck } from 'lucide-react';
import { sound } from '../../engine/sound';
import { Act, bits, FLAG_ORDER, FlagKey, LabShell, useLab } from './primitives';
import { MemMap, MemS, memWires } from './MemMap';

interface LabProps {
  onInteract: () => void;
  onFinished: () => void;
}

interface S {
  activeProc: 'none' | 'p1' | 'p2';
  flags: Record<FlagKey, 0 | 1>;
  toggled: number;
  part: 'cow' | 'super';
}

const init = (): S => ({
  activeProc: 'none',
  flags: bits('VRWU'),
  toggled: 0,
  part: 'cow',
});

const FLAG_DESC: Record<FlagKey, { name: string; on: string; off: string }> = {
  V: {
    name: 'V · Valid (bit 0)',
    on: '1 → Entry points to real RAM. CPU can translate this Virtual Address.',
    off: '0 → Unmapped! Any read or write triggers a page fault immediately.',
  },
  R: {
    name: 'R · Read (bit 1)',
    on: '1 → Program is allowed to read bytes from this 4 KB page.',
    off: '0 → Reading triggers a Load Page Fault (scause = 13).',
  },
  W: {
    name: 'W · Write (bit 2)',
    on: '1 → Program can freely modify bytes on this page with NO trap.',
    off: '0 → CPU hardware BLOCKS writes and traps into usertrap() with scause = 15! That is how COW intercepts writes.',
  },
  X: {
    name: 'X · Execute (bit 3)',
    on: '1 → CPU can run machine code from this page (TEXT has X=1, W=0).',
    off: '0 → Data-only page (HEAP has X=0, W=1).',
  },
  U: {
    name: 'U · User (bit 4)',
    on: '1 → Normal user programs (U-mode) may access this page.',
    off: '0 → Kernel-only page (protects stack guard pages & kernel RAM from user code).',
  },
  COW: {
    name: 'COW · RSW Software Bit 8 (1L << 8)',
    on: '1 → Hardware ignores bit 8, so our OS uses it to remember: "W is 0 ONLY because this page is COW-shared — copy it on write!"',
    off: '0 → Not a COW page. If W is ALSO 0, writing here is illegal and kills the process.',
  },
};

export function BasicsLab({ onInteract, onFinished }: LabProps) {
  const { step, max, s, setS, go } = useLab<S>(3, init);
  const [selectedFlag, setSelectedFlag] = useState<FlagKey>('W');
  const poke = () => onInteract();

  /* ---------- Beat 0: Virtual Address → Page Table → Physical RAM ---------- */
  if (step === 0) {
    const m: MemS = {
      p1: {
        name: 'P1',
        sub: 'Process 1',
        state: 'live',
        ptes: [
          {
            id: 'h',
            va: '0x3000',
            tag: 'HEAP',
            bits: bits('VRWU'),
            tone: s.activeProc === 'p1' ? 'hot' : undefined,
            to: 'f1',
            wire: s.activeProc === 'p1' ? 'amber' : 'muted',
            wireStyle: s.activeProc === 'p1' ? 'flow' : 'solid',
          },
        ],
      },
      p2: {
        name: 'P2',
        sub: 'Process 2',
        state: 'live',
        ptes: [
          {
            id: 'h',
            va: '0x3000',
            tag: 'HEAP',
            bits: bits('VRWU'),
            tone: s.activeProc === 'p2' ? 'hot' : undefined,
            to: 'f2',
            wire: s.activeProc === 'p2' ? 'steel' : 'muted',
            wireStyle: s.activeProc === 'p2' ? 'flow' : 'solid',
          },
        ],
      },
      frames: [
        {
          id: 'f1',
          pa: '0x80101000',
          value: 'buf[0] = 99',
          tag: '4 KB RAM frame (P1 only)',
          ref: 1,
          state: s.activeProc === 'p1' ? 'good' : undefined,
        },
        {
          id: 'f2',
          pa: '0x80102000',
          value: 'buf[0] = 42',
          tag: '4 KB RAM frame (P2 only)',
          ref: 1,
          state: s.activeProc === 'p2' ? 'good' : undefined,
        },
      ],
      event:
        s.activeProc === 'p1'
          ? { text: 'VA 0x3000 (in P1) → PA 0x80101000 → 99', tone: 'good' }
          : s.activeProc === 'p2'
            ? { text: 'VA 0x3000 (in P2) → PA 0x80102000 → 42', tone: 'good' }
            : undefined,
    };

    const con =
      s.activeProc === 'p1'
        ? { text: 'P1’s page table translates VA 0x3000 → physical RAM 0x80101000 (holds 99).', tone: 'good' as const }
        : s.activeProc === 'p2'
          ? { text: 'P2 uses the EXACT SAME VA 0x3000, but its page table points to 0x80102000 (holds 42)!', tone: 'good' as const }
          : { text: 'Hover ANY technical word, flag, or address anywhere on screen for a plain-English explanation.' };

    return (
      <LabShell
        step={step}
        total={3}
        max={max}
        onJump={go}
        kicker="01 · Virtual vs Physical Memory"
        title="Each process has fake addresses mapped to real 4 KB RAM frames"
        body={
          <>
            Every program thinks it owns memory starting at <code>0x0000</code>. The OS slices real RAM into{' '}
            <strong>4 KB frames</strong> (4096 bytes) and gives each process a <strong>Page Table</strong> that translates its
            Virtual Address (<code>VA</code>) to a Physical Address (<code>PA</code>).
          </>
        }
        controlsLabel="Try translating VA 0x3000"
        controls={
          <>
            <Act
              icon={<Eye size={18} />}
              label="P1 reads VA 0x3000"
              sub="follows P1’s page table → PA 0x80101000"
              state={s.activeProc === 'none' ? 'do' : undefined}
              on={s.activeProc === 'p1'}
              onClick={() => {
                poke();
                sound.step();
                setS((x) => ({ ...x, activeProc: 'p1' }));
              }}
            />
            <Act
              icon={<Eye size={18} />}
              label="P2 reads VA 0x3000"
              sub="same VA, completely different RAM frame"
              state={s.activeProc === 'p1' ? 'do' : undefined}
              on={s.activeProc === 'p2'}
              onClick={() => {
                poke();
                sound.step();
                setS((x) => ({ ...x, activeProc: 'p2' }));
              }}
            />
          </>
        }
        cta={{
          label: 'Next: what V, R, W, X, U, COW mean',
          enabled: s.activeProc !== 'none',
          hint: 'Click P1 or P2 first',
          onClick: () => {
            sound.step();
            go(1);
          },
        }}
        console={con}
        wires={memWires(m)}
      >
        <MemMap m={m} />
      </LabShell>
    );
  }

  /* ---------- Beat 1: Interactive 64-bit PTE Flag Explorer ---------- */
  if (step === 1) {
    const f = s.flags;
    const isCowState = f.V === 1 && f.W === 0 && f.COW === 1 && f.U === 1;
    const cpuBehavior =
      f.V === 0
        ? { text: 'V = 0: Page is unmapped. ANY read or write immediately causes a page fault.', tone: 'bad' as const }
        : f.U === 0
          ? { text: 'U = 0: Kernel-only page. User code cannot touch it → traps and kills process.', tone: 'bad' as const }
          : f.W === 1
            ? { text: 'W = 1: Normal writable page. User stores write straight to RAM with NO trap.', tone: 'good' as const }
            : f.COW === 1
              ? { text: 'W = 0 & COW = 1: Store traps with scause = 15 → cowfault() sees COW=1 → copies page & restores W=1!', tone: 'good' as const }
              : { text: 'W = 0 & COW = 0: Truly read-only (TEXT). Store traps with scause = 15 → cowfault() rejects → kills process!', tone: 'bad' as const };

    const toggleFlag = (k: FlagKey) => {
      poke();
      sound.click();
      setSelectedFlag(k);
      setS((x) => ({
        ...x,
        flags: { ...x.flags, [k]: x.flags[k] ? 0 : 1 },
        toggled: x.toggled + 1,
      }));
    };

    return (
      <LabShell
        step={step}
        total={3}
        max={max}
        onJump={go}
        kicker="02 · Inside one Page Table Entry (PTE)"
        title="Click any permission bit to see how the CPU reacts"
        body={
          <>
            Each row in a page table is a 64-bit <strong>PTE</strong>: the physical address (<code>PPN</code>) plus 6 switches.{' '}
            <strong>COW fork works by flipping two switches:</strong> turn <code>W</code> off (so writes trap) and turn{' '}
            <code>COW</code> on (so the kernel knows to copy instead of killing).
          </>
        }
        controlsLabel="Try presets (or click any bit on the right)"
        controls={
          <>
            <Act
              icon={<Cpu size={18} />}
              label="COW state (W=0, COW=1)"
              sub="what uvmcopy() sets on writable HEAP pages"
              state={s.toggled === 0 ? 'do' : undefined}
              on={isCowState}
              onClick={() => {
                poke();
                sound.step();
                setSelectedFlag('COW');
                setS((x) => ({ ...x, flags: bits('VRUC'), toggled: x.toggled + 1 }));
              }}
            />
            <Act
              icon={<ShieldCheck size={18} />}
              label="Read-only TEXT (R=1, X=1, W=0, COW=0)"
              sub="writing here must kill the process"
              variant="danger"
              on={f.W === 0 && f.COW === 0 && f.X === 1}
              onClick={() => {
                poke();
                sound.click();
                setSelectedFlag('W');
                setS((x) => ({ ...x, flags: bits('VRXU'), toggled: x.toggled + 1 }));
              }}
            />
          </>
        }
        cta={{
          label: 'Next: the 2 virtual memory features',
          enabled: s.toggled > 0,
          hint: 'Click a preset or toggle any bit',
          onClick: () => {
            sound.step();
            go(2);
          },
        }}
        console={cpuBehavior}
        stageTone={isCowState ? 'fixed' : f.V === 0 || (f.W === 0 && f.COW === 0) ? 'danger' : undefined}
      >
        <div className="basics-stage">
          <div className="basics-pte-box">
            <div className="basics-pte-head">
              <span className="mono" data-gloss="pte">64-BIT RISC-V Sv39 PTE</span>
              <span className="mono muted" data-gloss="pa">PA = 0x80101000</span>
            </div>

            <div className="basics-pte-strip">
              <div className="basics-ppn" data-gloss="ppn">
                <small>bits 53..10</small>
                <b>PPN: 0x80101</b>
              </div>

              {FLAG_ORDER.map((k) => {
                const on = f[k] === 1;
                const sel = selectedFlag === k;
                const bitNum = k === 'COW' ? 'bit 8' : `bit ${FLAG_ORDER.indexOf(k)}`;
                return (
                  <button
                    key={k}
                    type="button"
                    data-gloss={`flag-${k.toLowerCase()}`}
                    className={`basics-flag-btn ${on ? 'on' : 'off'} ${k === 'COW' && on ? 'cow' : ''} ${k === 'W' && on ? 'w' : ''} ${sel ? 'sel' : ''}`}
                    onClick={() => toggleFlag(k)}
                  >
                    <small>{bitNum}</small>
                    <b>{k}</b>
                    <span>{f[k]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="basics-explain">
            <div className="kicker">{FLAG_DESC[selectedFlag].name}</div>
            <p className="body" style={{ color: 'var(--bone)', marginTop: 4 }}>
              {f[selectedFlag] ? FLAG_DESC[selectedFlag].on : FLAG_DESC[selectedFlag].off}
            </p>
          </div>
        </div>
      </LabShell>
    );
  }

  /* ---------- Beat 2: Virtual memory roadmap ---------- */
  return (
    <LabShell
      step={step}
      total={3}
      max={max}
      onJump={go}
      kicker="03 · Roadmap & Study Method"
      title="Explore COW fork and 2 MB superpages"
      body={
        <>
          Don&apos;t just click through blindly: <strong>hover any unfamiliar word</strong> to learn it on the spot, answer
          each topic&apos;s practice questions from scratch, fix every miss in <strong>Review Missed</strong>, then pass the{' '}
          <strong>15-minute Timed Mock Quizzes</strong>.
        </>
      }
      controlsLabel="Inspect both virtual memory features"
      controls={
        <>
          <Act
            icon={<BookOpen size={18} />}
            label="Part 1: Copy-on-Write Fork"
            sub="Topics 01–03 · uvmcopy(), cowfault(), copyout()"
            on={s.part === 'cow'}
            onClick={() => {
              poke();
              sound.click();
              setS((x) => ({ ...x, part: 'cow' }));
            }}
          />
          <Act
            icon={<Layers size={18} />}
            label="Part 2: 2 MB Superpages"
            sub="Topics 04–05 · Sv39 L1 leaf, walkaddr(), demote()"
            on={s.part === 'super'}
            onClick={() => {
              poke();
              sound.click();
              setS((x) => ({ ...x, part: 'super' }));
            }}
          />
        </>
      }
      cta={{
        label: 'Start Topic 01: COW Fork & Refcounts',
        enabled: true,
        onClick: () => {
          sound.claim();
          onFinished();
        },
      }}
      console={{
        text: 'Goal: Understand the mechanism visually → solve practice Qs → pass Timed Quizzes 1–3 under 15:00.',
        tone: 'good',
      }}
    >
      <div className="basics-stage">
        {s.part === 'cow' ? (
          <div className="basics-card amber">
            <span className="kicker">PART 1 · COPY-ON-WRITE FORK</span>
            <h3 className="headline" style={{ fontSize: '1.45rem' }}>Share physical frames on fork(). Copy ONLY on write.</h3>
            <ul className="basics-list">
              <li><strong>01 COW Fork &amp; Refcounts:</strong> <code>uvmcopy()</code> maps parent frames into child, sets <code>W=0</code> + <code>PTE_COW</code> on writable pages only, and bumps <code>ref</code>. <code>kfree()</code> recycles a frame only at <code>ref == 0</code>.</li>
              <li><strong>02 Store Faults &amp; ref == 1:</strong> Writing a <code>W=0</code> page traps with <code>scause = 15</code> and VA in <code>stval</code>. <code>ref == 1</code> reclaims in place; <code>ref &gt; 1</code> copies and calls <code>kfree(old)</code> last; OOM or <code>!COW</code> kills the process.</li>
              <li><strong>03 Kernel copyout():</strong> Kernel <code>read()</code> writes in Supervisor mode without triggering user page faults, so <code>copyout()</code> must call <code>cowfault()</code> and re-call <code>walkaddr()</code>.</li>
            </ul>
          </div>
        ) : (
          <div className="basics-card steel">
            <span className="kicker steel">PART 2 · 2 MB Sv39 SUPERPAGES</span>
            <h3 className="headline" style={{ fontSize: '1.45rem' }}>Map 512 × 4 KB pages with ONE Level-1 PTE.</h3>
            <ul className="basics-list">
              <li><strong>04 Sv39 L1 Leaf &amp; sbrk():</strong> A Level-1 PTE with any of <code>R/W/X</code> set (<code>PTE_LEAF</code>) maps 2 MB directly (no L0 table). <code>walk()</code> stops at L1; <code>walkaddr()</code> adds the 4 KB sub-page offset; <code>uvmalloc()</code> checks 2 MB alignment and advances <code>SUPERPGSIZE - PGSIZE</code>.</li>
              <li><strong>05 Demotion, Locks &amp; TLB:</strong> Partial <code>sbrk(-n)</code> or 8/8 busy superpages call <code>demote()</code> to split into 512 × 4 KB pages. <code>superfree()</code> keeps <code>ref=1</code> during unlocked 2 MB <code>memset</code>. <code>trampoline.S</code> runs <code>sfence.vma</code> on <code>userret</code>.</li>
              <li><strong>06 Modified cowtest Traces:</strong> Practice the 30-point Q5 output-prediction + counterfactual format.</li>
            </ul>
          </div>
        )}
      </div>
    </LabShell>
  );
}
