import React from 'react';
import { Bug, GitBranch, Layers, Ruler, ShieldCheck, Wrench } from 'lucide-react';
import { sound } from '../../engine/sound';
import { Act, Flags, LabConsole, LabShell, Listing, WireSpec, bits, useLab } from './primitives';
import './superpage.css';

interface LabProps {
  onInteract: () => void;
  onFinished: () => void;
}

/* ==========================================================================
   Shared: 512-cell map of one 2 MB superpage (also used by LifecycleLab)
   ========================================================================== */

export function PageGrid({
  cellClass,
  anchors = {},
  split = true,
  blockLabel,
  blockSub,
  gridAnchor,
  title,
  left,
  right,
}: {
  cellClass?: (i: number) => string;
  anchors?: Record<number, string>;
  /** false = render the merged "one big block" overlay */
  split?: boolean;
  blockLabel?: string;
  blockSub?: string;
  gridAnchor?: string;
  title?: string;
  left?: string;
  right?: string;
}) {
  return (
    <div className="pgrid-wrap">
      {title && <span className="memcol-label">{title}</span>}
      <div className={`pgrid ${split ? 'shattered' : ''}`} data-anchor={gridAnchor}>
        {Array.from({ length: 512 }).map((_, i) => {
          const row = Math.floor(i / 32);
          const col = i % 32;
          return (
            <span
              key={i}
              className={`pcell ${cellClass ? cellClass(i) : ''}`}
              data-anchor={anchors[i]}
              style={{ ['--d' as string]: (row + col) * 9 } as React.CSSProperties}
            />
          );
        })}
        <div className="pgrid-block" aria-hidden={split}>
          <div>
            {blockLabel}
            {blockSub && <small>{blockSub}</small>}
          </div>
        </div>
      </div>
      {(left || right) && (
        <div className="pgrid-caption">
          <span>{left}</span>
          <span>{right}</span>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   Beat 2 helpers: walkaddr listing
   ========================================================================== */

const WALKADDR_FIXED = [
  'pte = walk(pagetable, va, 0);',
  'if(pte == 0 || !(*pte & PTE_V))',
  '  return 0;',
  'pa = PTE2PA(*pte);',
  'if(issuper(pagetable, va))',
  '  pa += PGROUNDDOWN(va)',
  '        - SUPERPGROUNDDOWN(va);',
  'return pa;',
];

const WALKADDR_BUGGY = [
  'pte = walk(pagetable, va, 0);',
  'if(pte == 0 || !(*pte & PTE_V))',
  '  return 0;',
  'pa = PTE2PA(*pte);',
  '// superpage offset: missing',
  'return pa;',
];

/* ==========================================================================
   Beat 3 helpers: uvmalloc() simulation
   ========================================================================== */

const PG = 0x1000;
const SP = 0x200000;
const SPAN = 0x600000; // ruler covers 0 .. 6 MB

interface Seg {
  kind: 'small' | 'super';
  start: number;
  end: number;
}

interface SimResult {
  segs: Seg[];
  holes: number[];
  supers: number;
  smalls: number;
  newsz: number;
}

function simulate(oldsz: number, n: number, loopBug: boolean): SimResult {
  const newsz = oldsz + n;
  const segs: Seg[] = [];
  const holes: number[] = [];
  let supers = 0;
  let smalls = 0;
  let runStart: number | null = null;
  let a = Math.ceil(oldsz / PG) * PG;
  const flush = (end: number) => {
    if (runStart !== null) {
      segs.push({ kind: 'small', start: runStart, end });
      runStart = null;
    }
  };
  while (a < newsz) {
    if (a % SP === 0 && a + SP <= newsz) {
      flush(a);
      segs.push({ kind: 'super', start: a, end: a + SP });
      supers++;
      const next = a + (loopBug ? SP : SP - PG) + PG; // the for-loop adds PGSIZE
      if (loopBug && a + SP < newsz) holes.push(a + SP);
      a = next;
      continue;
    }
    if (runStart === null) runStart = a;
    smalls++;
    a += PG;
  }
  flush(Math.min(a, newsz));
  return { segs, holes, supers, smalls, newsz };
}

const SCENARIOS: { oldsz: number; n: number; label: string; sub: string }[] = [
  { oldsz: 0x4000, n: SP, label: 'sbrk(2 MB) from sz = 0x4000', sub: 'unaligned start' },
  { oldsz: 0x4000, n: 2 * SP, label: 'sbrk(4 MB) from sz = 0x4000', sub: 'unaligned, but bigger' },
  { oldsz: SP, n: 2 * SP, label: 'sbrk(4 MB) from sz = 0x200000', sub: 'aligned start' },
];

const hex = (v: number) => `0x${v.toString(16)}`;
const pct = (v: number) => (v / SPAN) * 100;

const UVMALLOC = [
  'for(a = PGROUNDUP(oldsz); a < newsz;',
  '    a += PGSIZE){',
  '  if(a % SUPERPGSIZE == 0 &&',
  '     a + SUPERPGSIZE <= newsz &&',
  '     (mem = superalloc()) != 0){',
  '    mapsuper(pagetable, a, mem, perm);',
  '    a += SUPERPGSIZE - PGSIZE;',
  '    continue;',
  '  } // else: kalloc() one 4 KB page',
  '}',
];

function SbrkRuler({ sim, oldsz }: { sim: SimResult | null; oldsz: number | null }) {
  return (
    <div className="ruler">
      {[0, SP, 2 * SP, SPAN].map((v, i) => (
        <span
          key={v}
          className={`ruler-tick ${v === SP || v === 2 * SP ? 'major' : ''} ${i === 3 ? 'end' : ''}`}
          style={{ left: i === 3 ? 'calc(100% - 1px)' : `${pct(v)}%` }}
        >
          <span>{v === 0 ? '0x0' : `${hex(v)}${v === SP ? ' · 2 MB' : v === 2 * SP ? ' · 4 MB' : ''}`}</span>
        </span>
      ))}
      <div className="ruler-track">
        {sim &&
          sim.segs.map((s, i) => {
            const w = pct(s.end - s.start);
            const pages = (s.end - s.start) / PG;
            return (
              <div
                key={`${s.kind}-${s.start}-${i}`}
                className={`ruler-seg ${s.kind}`}
                style={{ left: `${pct(s.start)}%`, width: `max(6px, ${w}%)` }}
              >
                {s.kind === 'super' ? (
                  <span>2 MB superpage</span>
                ) : w > 12 ? (
                  <span>{pages} × 4 KB</span>
                ) : null}
              </div>
            );
          })}
        {sim && oldsz !== null && (
          <div className="ruler-span" style={{ left: `${pct(oldsz)}%`, width: `${pct(sim.newsz - oldsz)}%` }} />
        )}
      </div>
      {sim &&
        sim.holes.map((h) => (
          <span key={h} className="ruler-pin" style={{ left: `${pct(h)}%` }}>
            <span>{hex(h)} never mapped</span>
          </span>
        ))}
    </div>
  );
}

/* ==========================================================================
   Lab
   ========================================================================== */

interface S {
  leaf: boolean;
  leafTried: boolean;
  wa: 'idle' | 'bug' | 'fix';
  scen: number | null;
  loopBug: boolean;
  triedScen: number[];
  triedBug: boolean;
}

const init = (): S => ({
  leaf: false,
  leafTried: false,
  wa: 'idle',
  scen: null,
  loopBug: false,
  triedScen: [],
  triedBug: false,
});

export function Sv39Lab({ onInteract, onFinished }: LabProps) {
  const { step, max, s, setS, go } = useLab<S>(3, init);
  const poke = () => onInteract();

  /* ---------------- Beat 1: where the walk stops ---------------- */
  if (step === 0) {
    const leaf = s.leaf;
    const idx: WireSpec[] = [
      { from: 'c-l2', to: 'n-l2', tone: 'amber', style: 'dashed', fromSide: 'bottom', toSide: 'top' },
      { from: 'c-l1', to: 'n-l1', tone: 'amber', style: 'dashed', fromSide: 'bottom', toSide: 'top' },
    ];
    const wires: WireSpec[] = leaf
      ? [
          ...idx,
          { from: 'c-fused', to: 'n-super', tone: 'emerald', style: 'dashed', fromSide: 'bottom', toSide: 'top' },
          { from: 'n-l2', to: 'n-l1', tone: 'amber' },
          { from: 'n-l1', to: 'n-super', tone: 'emerald' },
        ]
      : [
          ...idx,
          { from: 'c-l0', to: 'n-l0', tone: 'amber', style: 'dashed', fromSide: 'bottom', toSide: 'top' },
          { from: 'c-off', to: 'n-page', tone: 'steel', style: 'dashed', fromSide: 'bottom', toSide: 'top' },
          { from: 'n-l2', to: 'n-l1', tone: 'amber' },
          { from: 'n-l1', to: 'n-l0', tone: 'amber' },
          { from: 'n-l0', to: 'n-page', tone: 'amber' },
        ];
    const con: LabConsole = leaf
      ? { text: 'walk(): L1[2] has R|W|X ≠ 0 → PTE_LEAF → stop at level 1. 9 + 12 = 21 offset bits = 2 MB.', tone: 'good' }
      : { text: 'walk(): L2[0] → L1[2] has R=W=X=0, so it points to an L0 table → L0[5] → a 4 KB page.' };

    return (
      <LabShell
        step={step}
        total={3}
        max={max}
        onJump={go}
        kicker="01 · Sv39 walk"
        title="Superpage = leaf at level 1"
        body={
          <>
            No x86 PS bit: an L1 PTE with <strong>R=W=X=0</strong> points to an L0 table; any of <strong>R, W, X</strong> set
            makes it a leaf, and the last 21 bits become the offset.
          </>
        }
        controlsLabel="Flip the L1 PTE"
        controls={
          <>
            <Act
              icon={<GitBranch size={18} />}
              label="L1 PTE: branch (R=W=X=0)"
              sub="points to an L0 table"
              on={!leaf}
              state={leaf ? undefined : s.leafTried ? 'done' : undefined}
              onClick={() => {
                poke();
                sound.click();
                setS({ ...s, leaf: false });
              }}
            />
            <Act
              icon={<Layers size={18} />}
              label="L1 PTE: leaf (set R and W)"
              sub="maps 2 MB directly"
              variant="fix"
              on={leaf}
              state={!s.leafTried ? 'do' : undefined}
              onClick={() => {
                poke();
                sound.claim();
                setS({ ...s, leaf: true, leafTried: true });
              }}
            />
          </>
        }
        cta={{ label: 'Next: the walkaddr() offset bug', enabled: s.leafTried, onClick: () => { sound.step(); go(1); }, hint: 'Make the L1 PTE a leaf' }}
        stageTone={leaf ? 'fixed' : undefined}
        console={con}
        wires={wires}
      >
        <div className="sv-va">
          <span>va =</span>
          <b>0x00405020</b>
          <span>split into Sv39 fields</span>
        </div>
        <div className="sv-walk">
          {/* row 1: VA fields, aligned over the table they index */}
          <div className="sv-cell vpn" data-anchor="c-l2">
            <span className="sv-cell-bits">VPN[2] · bits 38–30</span>
            <span className="sv-cell-val">0</span>
          </div>
          <div className="sv-cell vpn" data-anchor="c-l1">
            <span className="sv-cell-bits">VPN[1] · bits 29–21</span>
            <span className="sv-cell-val">2</span>
          </div>
          {leaf ? (
            <div className="sv-cell fused" data-anchor="c-fused" key="fused">
              <span className="sv-cell-bits">offset · bits 20–0 (21 bits)</span>
              <span className="sv-cell-val">0x05020</span>
            </div>
          ) : (
            <React.Fragment key="split">
              <div className="sv-cell vpn" data-anchor="c-l0">
                <span className="sv-cell-bits">VPN[0] · bits 20–12</span>
                <span className="sv-cell-val">5</span>
              </div>
              <div className="sv-cell off" data-anchor="c-off">
                <span className="sv-cell-bits">offset · bits 11–0</span>
                <span className="sv-cell-val">0x020</span>
              </div>
            </React.Fragment>
          )}

          {/* row 2: the walk */}
          <div className="node active" data-anchor="n-l2">
            <span className="node-title">L2 table</span>
            <span className="node-sub">root from satp · entry [0]</span>
            <span className="node-code">R=W=X=0 → next level</span>
          </div>
          <div className={`node ${leaf ? 'good' : 'active'}`} data-anchor="n-l1">
            <span className="node-title">L1 table · entry [2]</span>
            <Flags value={leaf ? bits('VRWU') : bits('V')} show={['V', 'R', 'W', 'X']} />
            <span className="node-code">{leaf ? 'R|W|X ≠ 0 → LEAF, stop' : 'R=W=X=0 → points to L0'}</span>
          </div>
          {leaf ? (
            <div className="node good sv-node-wide" data-anchor="n-super" key="super">
              <span className="node-title">2 MB superpage · PA 0x87400000 – 0x875FFFFF</span>
              <span className="node-sub">No L0 table exists for this range. All 512 pages share the one L1 PTE.</span>
              <span className="node-code">0x87400000 + 0x05020 = 0x87405020</span>
            </div>
          ) : (
            <React.Fragment key="l0">
              <div className="node active" data-anchor="n-l0">
                <span className="node-title">L0 table · entry [5]</span>
                <span className="node-sub">one PTE per 4 KB page</span>
                <span className="node-code">V R W U → frame</span>
              </div>
              <div className="node active" data-anchor="n-page">
                <span className="node-title">4 KB page</span>
                <span className="node-sub">12-bit offset</span>
                <span className="node-code">frame + 0x020</span>
              </div>
            </React.Fragment>
          )}
        </div>
      </LabShell>
    );
  }

  /* ---------------- Beat 2: walkaddr() offset ---------------- */
  if (step === 1) {
    const st = s.wa;
    const lines = st === 'fix' ? WALKADDR_FIXED : WALKADDR_BUGGY;
    const marks: Record<number, 'on' | 'bad' | 'good'> =
      st === 'fix' ? { 3: 'on', 4: 'good', 5: 'good', 6: 'good', 7: 'on' } : st === 'bug' ? { 3: 'on', 4: 'bad', 5: 'bad' } : {};
    const target = st === 'bug' ? 0 : 5;
    const wires: WireSpec[] =
      st === 'idle' ? [] : [{ from: 'res', to: `cell-${target}`, tone: st === 'bug' ? 'crimson' : 'emerald' }];
    const con: LabConsole =
      st === 'fix'
        ? { text: 'pa = 0x87405000; copyin() adds va − PGROUNDDOWN(va) = 0x20 → 0x87405020 ✓', tone: 'good' }
        : st === 'bug'
          ? { text: 'Every VA in [0x00400000, 0x00600000) lands on page 0 of the superpage. copyin() reads the wrong 4 KB.', tone: 'bad' }
          : { text: 'copyin() on va 0x00405020 asks walkaddr() for the PA of the 4 KB page holding it.' };

    return (
      <LabShell
        step={step}
        total={3}
        max={max}
        onJump={go}
        kicker="02 · walkaddr() offset"
        title="PTE2PA is just the base"
        body={
          <>
            <code>walk()</code> returns one L1 PTE for all 512 pages, so <code>PTE2PA(*pte)</code> is just the 2 MB base.{' '}
            <code>walkaddr()</code> must add the 4 KB page&apos;s offset.
          </>
        }
        controls={
          <>
            <Act
              icon={<Bug size={18} />}
              label="Run buggy walkaddr()"
              sub="va = 0x00405020, no offset added"
              variant="danger"
              on={st === 'bug'}
              state={st === 'idle' ? 'do' : undefined}
              onClick={() => {
                poke();
                sound.panic();
                setS({ ...s, wa: 'bug' });
              }}
            />
            <Act
              icon={<Wrench size={18} />}
              label="Add the offset line"
              sub="pa += offset of the page in the superpage"
              variant="fix"
              on={st === 'fix'}
              state={st === 'bug' ? 'do' : undefined}
              disabled={st === 'idle'}
              onClick={() => {
                poke();
                sound.claim();
                setS({ ...s, wa: 'fix' });
              }}
            />
          </>
        }
        cta={{ label: 'Next: sbrk() alignment', enabled: st === 'fix', onClick: () => { sound.step(); go(2); }, hint: 'Run the bug, then fix it' }}
        stageTone={st === 'bug' ? 'danger' : st === 'fix' ? 'fixed' : undefined}
        console={con}
        wires={wires}
      >
        <div className="mathrow">
          <span className="mathchip">
            <small>va</small>0x00405020
          </span>
          <span className="mathop">→</span>
          <span className="mathchip">
            <small>PGROUNDDOWN(va)</small>0x00405000
          </span>
          <span className="mathop">−</span>
          <span className="mathchip">
            <small>SUPERPGROUNDDOWN(va)</small>0x00400000
          </span>
          <span className="mathop">=</span>
          <span className={`mathchip ${st === 'fix' ? 'hl' : ''}`}>
            <small>page 5 of 512</small>+0x5000
          </span>
        </div>
        <div className="sv-split" style={{ gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)' }}>
          <div className="stack gap-md">
            <Listing lines={lines} marks={marks} />
            <div className={`node ${st === 'bug' ? 'bad' : st === 'fix' ? 'good' : ''}`} data-anchor="res">
              <span className="node-sub">walkaddr(pt, 0x00405020) returns</span>
              <span
                className="frame-val"
                style={{ color: st === 'bug' ? 'var(--crimson-hi)' : st === 'fix' ? 'var(--emerald)' : 'var(--bone-3)' }}
              >
                {st === 'bug' ? '0x87400000' : st === 'fix' ? '0x87405000' : 'not run yet'}
              </span>
            </div>
          </div>
          <PageGrid
            title="2 MB superpage · 512 × 4 KB pages"
            left="PA 0x87400000"
            right="0x875FFFFF"
            anchors={{ 0: 'cell-0', 5: 'cell-5' }}
            cellClass={(i) => {
              if (st === 'bug') return i === 0 ? 'hit-bad' : i === 5 ? 'target' : '';
              if (st === 'fix') return i === 5 ? 'hit-good' : '';
              return '';
            }}
          />
        </div>
      </LabShell>
    );
  }

  /* ---------------- Beat 3: sbrk() alignment + loop advance ---------------- */
  const scen = s.scen;
  const sc = scen !== null ? SCENARIOS[scen] : null;
  const sim = sc ? simulate(sc.oldsz, sc.n, s.loopBug) : null;
  const lines = s.loopBug ? UVMALLOC.map((l, i) => (i === 6 ? '    a += SUPERPGSIZE;' : l)) : UVMALLOC;
  const marks: Record<number, 'on' | 'bad' | 'good'> = {};
  if (sim) {
    if (sim.supers > 0) {
      [2, 3, 4, 5].forEach((i) => (marks[i] = 'on'));
      marks[6] = s.loopBug ? 'bad' : 'good';
    } else {
      marks[3] = 'bad';
      marks[8] = 'on';
    }
  } else if (s.loopBug) {
    marks[6] = 'bad';
  }
  const ok = s.triedScen.includes(0) && s.triedBug;
  const runScen = (i: number) => {
    poke();
    const r = simulate(SCENARIOS[i].oldsz, SCENARIOS[i].n, s.loopBug);
    if (r.supers === 0 || r.holes.length) sound.panic();
    else sound.claim();
    setS({ ...s, scen: i, triedScen: s.triedScen.includes(i) ? s.triedScen : [...s.triedScen, i] });
  };

  let event: { text: string; tone?: 'bad' | 'good' } | null = null;
  let con: LabConsole = { text: 'Pick an sbrk() call. The amber outline is the range [oldsz, newsz) being grown.' };
  if (sim && sc) {
    if (sim.supers === 0) {
      event = { text: `0 superpages: 0x200000 + 2 MB = 0x400000 > newsz ${hex(sim.newsz)}`, tone: 'bad' };
      con = {
        text: s.loopBug
          ? 'No superpage was mapped, so the loop-advance line never even ran.'
          : 'At a = 0x200000: a + 2 MB = 0x400000 > newsz 0x204000 → only 4 KB pages.',
        tone: 'bad',
      };
    } else if (sim.holes.length) {
      event = { text: `a jumped to ${hex(sim.holes[0] + PG)} · page ${hex(sim.holes[0])} never mapped`, tone: 'bad' };
      con = {
        text: 'a += SUPERPGSIZE + the loop’s PGSIZE skips page 0x400000 (faults later).',
        tone: 'bad',
      };
    } else {
      event = { text: `${sim.supers} superpage${sim.supers > 1 ? 's' : ''} · ${sim.smalls} small pages`, tone: 'good' };
      con = {
        text: 'a += SUPERPGSIZE − PGSIZE, then the loop adds PGSIZE: a lands right after the superpage ✓',
        tone: 'good',
      };
    }
  }

  return (
    <LabShell
      step={step}
      total={3}
      max={max}
      onJump={go}
      kicker="03 · sbrk() alignment"
      title="sbrk(2 MB) ≠ a superpage"
      body={
        <>
          Superpage only if <code>a % 2 MB == 0</code> <strong>and</strong> <code>a + 2 MB ≤ newsz</code>. Then{' '}
          <code>a += SUPERPGSIZE − PGSIZE</code>.
        </>
      }
      controlsLabel="Grow the heap"
      controls={
        <>
          {SCENARIOS.map((sc2, i) => (
            <Act
              key={i}
              compact
              icon={<Ruler size={18} />}
              label={sc2.label}
              on={scen === i}
              state={i === 0 && !s.triedScen.includes(0) ? 'do' : undefined}
              onClick={() => runScen(i)}
            />
          ))}
          <Act
            compact
            icon={s.loopBug ? <Bug size={18} /> : <ShieldCheck size={18} />}
            label={s.loopBug ? 'Loop bug ON: a += SUPERPGSIZE' : 'Inject loop bug: a += SUPERPGSIZE'}
            variant="danger"
            on={s.loopBug}
            state={s.triedScen.includes(0) && !s.triedBug ? 'do' : undefined}
            onClick={() => {
              poke();
              const nextBug = !s.loopBug;
              const nextScen = s.scen === null || (nextBug && s.scen === 0) ? 2 : s.scen;
              const r = simulate(SCENARIOS[nextScen].oldsz, SCENARIOS[nextScen].n, nextBug);
              if (r.holes.length) sound.panic();
              else sound.click();
              setS({
                ...s,
                loopBug: nextBug,
                scen: nextScen,
                triedBug: s.triedBug || nextBug,
                triedScen: s.triedScen.includes(nextScen) ? s.triedScen : [...s.triedScen, nextScen],
              });
            }}
          />
        </>
      }
      cta={{
        label: 'Practice Topic 04 questions',
        enabled: ok,
        hint: 'Try the 2 MB case and the loop bug',
        onClick: () => {
          sound.claim();
          onFinished();
        },
      }}
      stageTone={event?.tone === 'bad' ? 'danger' : event?.tone === 'good' ? 'fixed' : undefined}
      console={con}
    >
      <SbrkRuler sim={sim} oldsz={sc ? sc.oldsz : null} />
      <div className="sv-split sv-tight" style={{ gridTemplateColumns: 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: 32 }}>
        <Listing lines={lines} marks={marks} />
        <div className="stack gap-lg" style={{ alignItems: 'center' }}>
          {event && (
            <span key={event.text} className={`event ${event.tone ?? ''}`} style={{ borderRadius: 10 }}>
              {event.text}
            </span>
          )}
          <div className="sv-readouts">
            <div className="home-stat">
              <b style={{ color: sim && sim.supers > 0 ? 'var(--emerald)' : sim ? 'var(--crimson-hi)' : 'var(--bone)' }}>
                {sim ? sim.supers : '–'}
              </b>
              <span>superpages</span>
            </div>
            <div className="home-stat">
              <b>{sim ? sim.smalls : '–'}</b>
              <span>4 KB pages</span>
            </div>
            <div className="home-stat">
              <b style={{ color: sim && sim.holes.length ? 'var(--crimson-hi)' : 'var(--bone)' }}>{sim ? sim.holes.length : '–'}</b>
              <span>holes</span>
            </div>
          </div>
          {sc && sim && (
            <div className="regbar" style={{ justifyContent: 'center' }}>
              <span className="reg">
                <span>sz</span>
                {hex(sc.oldsz)} → {hex(sim.newsz)}
              </span>
            </div>
          )}
        </div>
      </div>
    </LabShell>
  );
}
