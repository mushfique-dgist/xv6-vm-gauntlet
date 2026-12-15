import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, HelpCircle, RotateCcw, XCircle, Terminal } from 'lucide-react';
import {
  Challenge,
  CodeBlanksChallenge,
  GradeResult,
  HexTraceChallenge,
  OneSentenceChallenge,
  SelectOneChallenge,
  TestOutputChallenge,
} from '../engine/types';
import { gradeCodeBlanks, gradeHexTrace, gradeOneSentence, gradeSelectOne, gradeTestOutput } from '../engine/grader';
import { sound } from '../engine/sound';

interface ChallengeRunnerProps {
  challenge: Challenge;
  strictExamMode?: boolean;
  alreadyCleared?: boolean;
  onResult: (result: GradeResult) => void;
  onNext?: () => void;
  nextLabel?: string;
}

/** UI-only sentence estimate (mirrors the grader's protections for kmem.ref, e.g., i.e.). */
function estimateSentences(text: string): number {
  const t = text.trim();
  if (!t) return 0;
  const cleaned = t
    .replace(/\be\.g\./gi, 'eg')
    .replace(/\bi\.e\./gi, 'ie')
    .replace(/\bp->[a-z0-9_]+\.[a-z0-9_]+/gi, 'field')
    .replace(/[a-z0-9_]+\.[a-z0-9_]+/gi, 'ident');
  const parts = cleaned
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);
  return Math.max(parts.length, 1);
}

function SentenceMeter({ text }: { text: string }) {
  const n = estimateSentences(text);
  if (n === 0) return <div className="sentence-meter"><span>Cause → consequence, in one sentence.</span></div>;
  return (
    <div className="sentence-meter">
      <span className={n === 1 ? 'ok' : 'bad'}>
        {n === 1 ? '1 sentence ✓' : `${n} sentences: quiz rubric limits written answers to one`}
      </span>
      <span>{text.trim().split(/\s+/).length} words</span>
    </div>
  );
}

export function ChallengeRunner({
  challenge,
  strictExamMode = false,
  alreadyCleared = false,
  onResult,
  onNext,
  nextLabel = 'Continue',
}: ChallengeRunnerProps) {
  const [selectedId, setSelectedId] = useState('');
  const [blankValues, setBlankValues] = useState<Record<string, string>>({});
  const [activeBlankId, setActiveBlankId] = useState<string>('');
  const [sentenceVal, setSentenceVal] = useState('');
  const [traceValues, setTraceValues] = useState<Record<string, string>>({});
  const [outputValues, setOutputValues] = useState<Record<string, string>>({});
  const [cfChoice, setCfChoice] = useState<'yes' | 'no' | ''>('');
  const [cfReason, setCfReason] = useState('');
  const [showChips, setShowChips] = useState(false);
  const [result, setResult] = useState<GradeResult | null>(null);
  const [flashClass, setFlashClass] = useState('');
  const verdictRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSelectedId('');
    setBlankValues({});
    setActiveBlankId(challenge.kind === 'code-blanks' && challenge.blanks[0] ? challenge.blanks[0].id : '');
    setSentenceVal('');
    setTraceValues({});
    setOutputValues({});
    setCfChoice('');
    setCfReason('');
    setShowChips(false);
    setResult(null);
    setFlashClass('');
  }, [challenge.id]);

  useEffect(() => {
    if (result) verdictRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [result]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (challenge.kind === 'select-one' && !result) {
        const idx = parseInt(e.key, 10) - 1;
        if (idx >= 0 && idx < challenge.options.length) {
          sound.click();
          setSelectedId(challenge.options[idx].id);
        }
      }
      if (e.key === 'Enter' && result && onNext && tag !== 'BUTTON') {
        e.preventDefault();
        sound.click();
        onNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [challenge, result, onNext]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (result) return;
    let res: GradeResult;
    if (challenge.kind === 'select-one') {
      if (!selectedId) return;
      res = gradeSelectOne(challenge, selectedId);
    } else if (challenge.kind === 'code-blanks') {
      res = gradeCodeBlanks(challenge, blankValues);
    } else if (challenge.kind === 'one-sentence') {
      res = gradeOneSentence(challenge, sentenceVal);
    } else if (challenge.kind === 'hex-trace') {
      res = gradeHexTrace(challenge, traceValues);
    } else {
      res = gradeTestOutput(challenge, outputValues, cfChoice, cfReason);
    }

    setResult(res);
    if (res.passed) {
      sound.claim();
      setFlashClass('anim-claim');
    } else {
      sound.panic();
      setFlashClass('anim-panic');
    }
    onResult(res);
  };

  const fbClass = (i: number) => {
    const fb = result?.feedback[i];
    return fb ? (fb.ok ? 'ok' : 'bad') : '';
  };

  /* ---------- kinds ---------- */

  const renderSelectOne = (c: SelectOneChallenge) => (
    <div className="choices" role="radiogroup" aria-label="Answer options">
      {c.options.map((opt, idx) => {
        const isSel = selectedId === opt.id;
        let cls = 'choice';
        if (result) {
          if (opt.id === c.correctId) cls += ' correct';
          else if (isSel) cls += ' wrong';
          else cls += ' faded';
        } else if (isSel) cls += ' selected';
        return (
          <button
            type="button"
            role="radio"
            aria-checked={isSel}
            key={opt.id}
            className={cls}
            disabled={!!result}
            onClick={() => {
              sound.click();
              setSelectedId(opt.id);
            }}
          >
            <span className="keycap">{idx + 1}</span>
            <span style={{ minWidth: 0 }}>
              <span className="choice-label" style={{ display: 'block' }}>
                {opt.label}
              </span>
              {opt.detail && (!strictExamMode || result) && <span className="choice-detail" style={{ display: 'block' }}>{opt.detail}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );

  const renderCodeBlanks = (c: CodeBlanksChallenge) => {
    const parts = c.codeTemplate.split(/(\{\{[a-zA-Z0-9_]+\}\})/g);
    const activeBlank = c.blanks.find((b) => b.id === activeBlankId) ?? c.blanks[0];
    return (
      <div className="stack gap-md">
        <div className="symtab">
          <span className="kicker">Use only these prompt names</span>
          <div className="symtab-grid">
            {c.promptSymbols.map((s) => (
              <div className="sym" key={s.name}>
                <code>{s.name}</code>
                <span>{s.meaning}</span>
              </div>
            ))}
          </div>
        </div>

        <pre className="code-box blanks">
          {parts.map((part, idx) => {
            const match = part.match(/^\{\{([a-zA-Z0-9_]+)\}\}$/);
            if (!match) return <React.Fragment key={idx}>{part}</React.Fragment>;
            const slot = c.blanks.find((b) => b.id === match[1]);
            if (!slot) return null;
            const val = blankValues[slot.id] ?? '';
            const placeholder = `${slot.label} · ${slot.points} pts`;
            return (
              <input
                key={slot.id}
                type="text"
                spellCheck={false}
                autoComplete="off"
                aria-label={`Blank ${slot.label}, ${slot.points} points`}
                className={`blank ${fbClass(c.blanks.indexOf(slot))}`}
                style={{ width: `calc(${Math.max(placeholder.length + 1, val.length + 2)}ch + 26px)` }}
                placeholder={placeholder}
                value={val}
                disabled={!!result}
                onFocus={() => setActiveBlankId(slot.id)}
                onChange={(e) => setBlankValues((prev) => ({ ...prev, [slot.id]: e.target.value }))}
              />
            );
          })}
        </pre>

        {!strictExamMode && !result && activeBlank?.quickChips && (
          <div className="stack gap-sm">
            <button
              type="button"
              className="btn btn-sm btn-quiet"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => {
                sound.click();
                setShowChips((v) => !v);
              }}
            >
              <HelpCircle size={16} /> {showChips ? 'Hide' : 'Stuck? Show'} choices for blank {activeBlank.label}
            </button>
            {showChips && (
              <div className="chips">
                {activeBlank.quickChips.map((chip) => (
                  <button
                    type="button"
                    key={chip}
                    className="chip"
                    onClick={() => {
                      sound.click();
                      setBlankValues((prev) => ({ ...prev, [activeBlank.id]: chip }));
                    }}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderOneSentence = (_c: OneSentenceChallenge) => (
    <div>
      <label className="field-label" htmlFor={`sent-${challenge.id}`}>
        Your answer
      </label>
      <textarea
        id={`sent-${challenge.id}`}
        className={`field-textarea ${fbClass(0)}`}
        placeholder="Because [mechanism], [consequence]."
        value={sentenceVal}
        disabled={!!result}
        onChange={(e) => setSentenceVal(e.target.value)}
      />
      {!result && <SentenceMeter text={sentenceVal} />}
    </div>
  );

  const renderHexTrace = (c: HexTraceChallenge) => {
    const regs = c.setupBanner
      .replace(/^Initial:\s*/i, '')
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
    return (
      <div className="stack gap-lg">
        <div className="regbar" aria-label="Initial state">
          <span className="kicker muted" style={{ alignSelf: 'center', marginRight: 4 }}>
            Initial
          </span>
          {regs.map((r) => {
            const [k, ...v] = r.split('=');
            return v.length ? (
              <span className="reg" key={r}>
                <span>{k.trim()} =</span>
                {v.join('=').trim()}
              </span>
            ) : (
              <span className="reg" key={r}>
                {r}
              </span>
            );
          })}
        </div>

        <div className="split">
          <div>
            <div className="code-cap">
              <span className="kicker">{c.leftTitle}</span>
            </div>
            <pre className="code-box wrap">{c.leftCode}</pre>
          </div>
          <div>
            <div className="code-cap">
              <span className="kicker steel">{c.rightTitle}</span>
            </div>
            <pre className="code-box wrap">{c.rightCode}</pre>
          </div>
        </div>

        <div className="stack gap-md">
          {c.fields.map((f, i) => (
            <div key={f.id}>
              <label className="field-label" htmlFor={`trace-${c.id}-${f.id}`}>
                <span>{f.label}</span>
                <span className="mono">{f.points} pts</span>
              </label>
              <input
                id={`trace-${c.id}-${f.id}`}
                type="text"
                spellCheck={false}
                autoComplete="off"
                className={`field-input ${fbClass(i)}`}
                placeholder={f.placeholder}
                value={traceValues[f.id] ?? ''}
                disabled={!!result}
                onChange={(e) => setTraceValues((prev) => ({ ...prev, [f.id]: e.target.value }))}
              />
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderTestOutput = (c: TestOutputChallenge) => (
    <div className="split code-heavy">
      <div>
        <div className="code-cap">
          <span className="kicker">{c.codeTitle}</span>
        </div>
        <pre className="code-box wrap">{c.code}</pre>
      </div>

      <div className="stack gap-md">
        <div className="terminal">
          <div className="terminal-head">
            <Terminal size={15} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            <b>$</b> ./cowtest — predicted output
          </div>
          {c.outputFields.map((f, i) => (
            <div className="term-line" key={f.id}>
              <label htmlFor={`out-${c.id}-${f.id}`}>
                <span>{f.label}</span>
                <span className="mono">{f.points} pts</span>
              </label>
              <input
                id={`out-${c.id}-${f.id}`}
                type="text"
                spellCheck={false}
                autoComplete="off"
                className={`field-input ${fbClass(i)}`}
                placeholder={f.placeholder}
                value={outputValues[f.id] ?? ''}
                disabled={!!result}
                onChange={(e) => setOutputValues((prev) => ({ ...prev, [f.id]: e.target.value }))}
              />
            </div>
          ))}
        </div>

        <div className="cf-box">
          <div className="row between gap-sm" style={{ alignItems: 'baseline' }}>
            <span className="kicker">Part (b)</span>
            <span className="mono" style={{ color: 'var(--amber)', fontSize: '0.875rem' }}>
              {c.counterfactual.points} pts
            </span>
          </div>
          <div className="cf-prompt">{c.counterfactual.prompt}</div>
          {c.counterfactual.yesNoAnswer && (
            <div className="yn" role="radiogroup" aria-label="Yes or no">
              {(['yes', 'no'] as const).map((choice) => (
                <button
                  type="button"
                  role="radio"
                  aria-checked={cfChoice === choice}
                  key={choice}
                  disabled={!!result}
                  className={`btn ${cfChoice === choice ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => {
                    sound.click();
                    setCfChoice(choice);
                  }}
                >
                  {choice === 'yes' ? 'Yes' : 'No'}
                </button>
              ))}
            </div>
          )}
          <textarea
            className={`field-textarea ${fbClass(c.outputFields.length)}`}
            aria-label="Part (b) reason"
            placeholder="One causal sentence: the mutated line → what changes."
            value={cfReason}
            disabled={!!result}
            onChange={(e) => setCfReason(e.target.value)}
          />
          {!result && <SentenceMeter text={cfReason} />}
        </div>
      </div>
    </div>
  );

  return (
    <form className={`qcard ${flashClass}`} onSubmit={handleSubmit}>
      <div className="q-meta">
        <span className={`kicker ${alreadyCleared ? 'emerald' : ''}`}>
          {challenge.tag}
          {alreadyCleared && (
            <>
              <CheckCircle2 size={15} /> cleared
            </>
          )}
        </span>
        <span className="pts">
          {challenge.points}
          <small>pts</small>
        </span>
      </div>

      <div className="stack gap-sm">
        <h2 className="headline">{challenge.title}</h2>
        <p className="lead">{challenge.prompt}</p>
      </div>

      {challenge.examTrapWarning && !strictExamMode && !result && (
        <div className="trap-line">
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{challenge.examTrapWarning}</span>
        </div>
      )}

      {challenge.kind === 'select-one' && renderSelectOne(challenge)}
      {challenge.kind === 'code-blanks' && renderCodeBlanks(challenge)}
      {challenge.kind === 'one-sentence' && renderOneSentence(challenge)}
      {challenge.kind === 'hex-trace' && renderHexTrace(challenge)}
      {challenge.kind === 'test-output' && renderTestOutput(challenge)}

      {!result ? (
        <div className="q-submit">
          <span className="muted" style={{ fontSize: '0.9375rem' }}>
            {challenge.kind === 'select-one' ? 'Press 1–4 to pick, then check.' : 'Exact tokens matter. Spacing and a trailing ; are ignored.'}
          </span>
          <button type="submit" className="btn btn-lg btn-primary" disabled={challenge.kind === 'select-one' && !selectedId}>
            Check answer <ArrowRight size={19} />
          </button>
        </div>
      ) : (
        <div ref={verdictRef} className={`verdict ${result.passed ? 'pass' : ''}`} role="status">
          <div className="verdict-head">
            <div className="verdict-score">
              {result.passed ? <CheckCircle2 size={26} /> : <XCircle size={26} />}
              <span>
                {result.passed ? 'Correct' : 'Incorrect'} {result.earnedPoints}/{result.maxPoints}
              </span>
              {!result.passed && <small>added to Review Missed</small>}
            </div>
            <div className="row gap-xs">
              {!result.passed && !strictExamMode && (
                <button
                  type="button"
                  className="btn btn-crimson"
                  onClick={() => {
                    sound.click();
                    setResult(null);
                    setFlashClass('');
                  }}
                >
                  <RotateCcw size={16} /> Try again
                </button>
              )}
              {onNext && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    sound.click();
                    onNext();
                  }}
                >
                  {nextLabel} <ArrowRight size={17} />
                </button>
              )}
            </div>
          </div>

          <div className="fb-list">
            {result.feedback.map((fb, i) => (
              <div className="fb" key={i}>
                {fb.ok ? (
                  <CheckCircle2 className="fb-icon" size={18} style={{ color: 'var(--emerald)' }} />
                ) : (
                  <AlertTriangle className="fb-icon" size={18} style={{ color: 'var(--crimson)' }} />
                )}
                <div className="fb-body">
                  <strong>{fb.label}.</strong> {fb.message}
                  {fb.expected && !fb.ok && <div className="fb-answer">Answer: {fb.expected}</div>}
                  {fb.expected &&
                    fb.ok &&
                    (challenge.kind === 'one-sentence' || (challenge.kind === 'test-output' && i === result.feedback.length - 1)) && (
                    <div className="fb-model">
                      <strong>Model answer:</strong> {fb.expected}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <p className="takeaway">
            <b>Why it matters: </b>
            {challenge.whyItMatters}
          </p>
        </div>
      )}
    </form>
  );
}
