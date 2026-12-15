import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, RotateCcw, XCircle, Zap } from 'lucide-react';
import { MORNING_KILL_RUN } from '../courses/os-a3/killRun';
import { sound } from '../engine/sound';

interface MorningKillRunViewProps {
  onBack: () => void;
  onComplete: (score: number, total: number, avgMs: number) => void;
}

export function MorningKillRunView({ onBack, onComplete }: MorningKillRunViewProps) {
  const [idx, setIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(MORNING_KILL_RUN[0].timeSec);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [times, setTimes] = useState<number[]>([]);
  const [hits, setHits] = useState<boolean[]>([]);
  const [done, setDone] = useState(false);
  const cardStartRef = useRef<number>(Date.now());

  const card = MORNING_KILL_RUN[idx];
  const total = MORNING_KILL_RUN.length;

  useEffect(() => {
    cardStartRef.current = Date.now();
    setTimeLeft(card.timeSec);
    setPicked(null);
  }, [idx, card.timeSec]);

  useEffect(() => {
    if (done || picked !== null) return;
    const id = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          window.clearInterval(id);
          sound.panic();
          setPicked(-1);
          setHits((h) => [...h, false]);
          setTimes((prev) => [...prev, card.timeSec * 1000]);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [done, picked, card.timeSec]);

  const choose = (optIdx: number) => {
    if (picked !== null) return;
    const elapsed = Date.now() - cardStartRef.current;
    setPicked(optIdx);
    setTimes((prev) => [...prev, elapsed]);
    const ok = optIdx === card.correctIndex;
    setHits((h) => [...h, ok]);
    if (ok) {
      sound.claim();
      setScore((s) => s + 1);
    } else {
      sound.panic();
    }
  };

  const advance = () => {
    sound.click();
    if (idx < total - 1) {
      setIdx((i) => i + 1);
    } else {
      const avg = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0;
      setDone(true);
      if (score >= 12) sound.bossFelled();
      onComplete(score, total, avg);
    }
  };

  const restart = () => {
    sound.step();
    setIdx(0);
    setScore(0);
    setTimes([]);
    setHits([]);
    setDone(false);
    setPicked(null);
    setTimeLeft(MORNING_KILL_RUN[0].timeSec);
    cardStartRef.current = Date.now();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (done) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (picked === null) {
        const n = parseInt(e.key, 10) - 1;
        if (n >= 0 && n < card.options.length) choose(n);
      } else if ((e.key === 'Enter' || e.key === ' ') && tag !== 'BUTTON') {
        e.preventDefault();
        advance();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, picked, idx, score, times]);

  if (done) {
    const avgSec = times.length ? (times.reduce((a, b) => a + b, 0) / times.length / 1000).toFixed(1) : '0.0';
    const perfect = score === total;
    return (
      <div className="boss-intro enter">
        <span className={`kicker ${score >= 12 ? 'emerald' : ''}`}>
          <Zap size={17} /> Quick drill complete · avg {avgSec}s per question
        </span>
        <div className="big-score" style={{ color: perfect ? 'var(--emerald)' : score >= 12 ? 'var(--amber)' : 'var(--crimson-hi)' }}>
          {score}
          <small> / {total}</small>
        </div>
        <div className="pips" style={{ gap: 6 }} aria-label="Per-question results">
          {hits.map((h, i) => (
            <span key={i} className={`pip ${h ? 'on' : 'miss'}`} style={{ width: 22, height: 22, borderRadius: 5 }} />
          ))}
        </div>
        <p className="lead">
          {perfect
            ? 'All 14/14 correct. Every trap code, alignment rule, and lock invariant is solid.'
            : 'Run through once more before the quiz until you hit 14/14.'}
        </p>
        <div className="row gap-sm wrap">
          <button className="btn btn-lg btn-primary" onClick={restart}>
            <RotateCcw size={17} /> Drill again
          </button>
          <button
            className="btn btn-lg btn-ghost"
            onClick={() => {
              sound.click();
              onBack();
            }}
          >
            Back to Topics
          </button>
        </div>
      </div>
    );
  }

  const pct = (timeLeft / card.timeSec) * 100;
  const urgent = timeLeft <= 4;
  const hit = picked !== null && picked === card.correctIndex;

  return (
    <div className="boss-intro" style={{ marginTop: 0 }}>
      <div className="row between gap-md wrap">
        <button
          className="btn btn-sm btn-ghost"
          onClick={() => {
            sound.click();
            onBack();
          }}
        >
          <ArrowLeft size={16} /> Topics
        </button>
        <div className="row gap-lg">
          <span className="mono" style={{ color: 'var(--bone-3)', fontWeight: 700 }}>
            {String(idx + 1).padStart(2, '0')} / {total}
          </span>
          <span className="mono" style={{ color: 'var(--emerald)', fontWeight: 700 }}>
            {score} correct
          </span>
          <span className={`clock ${urgent ? 'urgent' : ''}`} style={{ fontSize: '1.75rem' }}>
            <Clock size={20} />
            {timeLeft}s
          </span>
        </div>
      </div>

      <div className={`drain ${urgent ? 'urgent' : ''}`}>
        <span style={{ width: `${picked !== null ? (timeLeft / card.timeSec) * 100 : pct}%` }} />
      </div>

      <div className="qcard enter" key={card.id}>
        <span className="kicker">{card.category} · press 1–4</span>
        <h2 className="headline">{card.prompt}</h2>
        {card.codeSnippet && <pre className="code-box">{card.codeSnippet}</pre>}

        <div className="choices">
          {card.options.map((opt, i) => {
            let cls = 'choice';
            if (picked !== null) {
              if (i === card.correctIndex) cls += ' correct';
              else if (i === picked) cls += ' wrong';
              else cls += ' faded';
            }
            return (
              <button key={opt} className={cls} disabled={picked !== null} onClick={() => choose(i)}>
                <span className="keycap">{i + 1}</span>
                <span className="choice-label">{opt}</span>
              </button>
            );
          })}
        </div>

        {picked !== null && (
          <div className={`verdict ${hit ? 'pass' : ''}`}>
            <div className="verdict-head">
              <div className="verdict-score" style={{ fontSize: '1.4rem' }}>
                {hit ? <CheckCircle2 size={22} /> : <XCircle size={22} />}
                {picked === -1 ? 'Time out' : hit ? 'Correct' : 'Incorrect'}
              </div>
              <button className="btn btn-primary" onClick={advance}>
                {idx < total - 1 ? 'Next question' : 'Finish'} <ArrowRight size={17} />
                <span className="keycap" style={{ width: 'auto', padding: '0 6px', height: 24, fontSize: '0.875rem' }}>
                  ↵
                </span>
              </button>
            </div>
            <p className="takeaway">{card.killFact}</p>
          </div>
        )}
      </div>
    </div>
  );
}
