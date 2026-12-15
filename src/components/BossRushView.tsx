import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, Flag, Play, RotateCcw, XCircle } from 'lucide-react';
import { BossExam, GradeResult } from '../engine/types';
import { ChallengeRunner } from './ChallengeRunner';
import { sound } from '../engine/sound';

interface BossRushViewProps {
  boss: BossExam;
  onBack: () => void;
  onChallengeOutcome: (challengeId: string, res: GradeResult) => void;
  onBossComplete: (bossId: string, score: number, timeUsedSec: number, deaths: number) => void;
  onNextBoss?: () => void;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, sec);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

const KIND_LABEL: Record<string, string> = {
  'select-one': 'pick one',
  'code-blanks': 'fill blanks',
  'one-sentence': 'one sentence',
  'hex-trace': 'trace',
  'test-output': 'test output',
};

export function BossRushView({ boss, onBack, onChallengeOutcome, onBossComplete, onNextBoss }: BossRushViewProps) {
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(boss.timeLimitSec);
  const [qIdx, setQIdx] = useState(0);
  const [results, setResults] = useState<Record<string, GradeResult>>({});

  useEffect(() => {
    setStarted(false);
    setFinished(false);
    setSecondsLeft(boss.timeLimitSec);
    setQIdx(0);
    setResults({});
  }, [boss.id, boss.timeLimitSec]);

  useEffect(() => {
    if (!started || finished) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [started, finished]);

  useEffect(() => {
    if (started && !finished && secondsLeft === 0) finalizeBoss();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, started, finished]);

  const totalEarned = boss.challenges.reduce((acc, c) => acc + (results[c.id]?.earnedPoints ?? 0), 0);
  const answeredCount = Object.keys(results).length;
  const totalPts = boss.challenges.reduce((a, c) => a + c.points, 0);

  const finalizeBoss = (latest?: Record<string, GradeResult>) => {
    const map = latest ?? results;
    const score = boss.challenges.reduce((acc, c) => acc + (map[c.id]?.earnedPoints ?? 0), 0);
    const deaths = boss.challenges.filter((c) => !map[c.id]?.passed).length;
    const used = boss.timeLimitSec - secondsLeft;
    setFinished(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (score >= 85) sound.bossFelled();
    else sound.panic();
    onBossComplete(boss.id, score, used, deaths);
  };

  const restart = () => {
    sound.step();
    setStarted(true);
    setFinished(false);
    setSecondsLeft(boss.timeLimitSec);
    setQIdx(0);
    setResults({});
    window.scrollTo({ top: 0 });
  };

  /* ---------- intro ---------- */
  if (!started) {
    return (
      <div className="boss-intro enter">
        <button
          className="btn btn-sm btn-ghost"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => {
            sound.click();
            onBack();
          }}
        >
          <ArrowLeft size={16} /> Topics
        </button>
        <span className="kicker crimson">
          {boss.code} · {fmtTime(boss.timeLimitSec)} · {totalPts} points · {boss.difficulty}
        </span>
        <h1 className="display">{boss.title}</h1>
        <p className="lead">{boss.subtitle}</p>

        <div className="qbar" aria-label="Exam structure">
          {boss.challenges.map((c, i) => (
            <div key={c.id} className="qbar-seg" style={{ flex: c.points, cursor: 'default' }}>
              <b>Q{i + 1}</b>
              <span>
                {c.points} pts · {KIND_LABEL[c.kind]}
              </span>
            </div>
          ))}
        </div>

        <p className="body">
          Strict quiz mode: no hints and no quick-choice chips. Every missed question is saved to Review Missed.
        </p>

        <div>
          <button
            className="btn btn-lg btn-primary"
            onClick={() => {
              sound.step();
              setStarted(true);
            }}
          >
            <Play size={19} /> Start {fmtTime(boss.timeLimitSec)} Quiz
          </button>
        </div>
      </div>
    );
  }

  /* ---------- results ---------- */
  if (finished) {
    const felled = totalEarned >= 90;
    return (
      <div className="boss-intro enter">
        <span className={`kicker ${felled ? 'emerald' : 'crimson'}`}>
          {felled ? <CheckCircle2 size={17} /> : <XCircle size={17} />}
          {boss.code} · {felled ? 'passed (≥90)' : 'review needed'} · time {fmtTime(boss.timeLimitSec - secondsLeft)} / {fmtTime(boss.timeLimitSec)}
        </span>
        <div className="big-score" style={{ color: felled ? 'var(--emerald)' : totalEarned >= 70 ? 'var(--amber)' : 'var(--crimson-hi)' }}>
          {totalEarned}
          <small> / {totalPts}</small>
        </div>

        <div className="result-rows">
          {boss.challenges.map((c, idx) => {
            const r = results[c.id];
            const ok = r?.passed ?? false;
            return (
              <div key={c.id} className={`result-row ${ok ? 'pass' : 'fail'}`}>
                <span className="q">Q{idx + 1}</span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, lineHeight: 1.35 }}>{c.title}</div>
                  {!ok && (
                    <div className="body" style={{ fontSize: '0.9375rem', marginTop: 4 }}>
                      {r ? c.whyItMatters : 'Not answered.'}
                    </div>
                  )}
                </div>
                <span className="score" style={{ color: ok ? 'var(--emerald)' : 'var(--crimson-hi)' }}>
                  {r?.earnedPoints ?? 0}/{c.points}
                </span>
              </div>
            );
          })}
        </div>

        <div className="row gap-sm wrap">
          {onNextBoss && (
            <button
              className="btn btn-lg btn-primary"
              onClick={() => {
                sound.click();
                onNextBoss();
              }}
            >
              <Play size={18} /> Next Timed Quiz
            </button>
          )}
          <button className="btn btn-lg btn-crimson" onClick={restart}>
            <RotateCcw size={17} /> Retake Quiz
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

  /* ---------- running ---------- */
  const active = boss.challenges[qIdx];
  const urgent = secondsLeft < 180;

  return (
    <div className="main-container narrow" style={{ padding: 0 }}>
      <div className="boss-bar">
        <span className={`clock ${urgent ? 'urgent' : ''}`} aria-label="Time left">
          <Clock size={22} />
          {fmtTime(secondsLeft)}
        </span>
        <div className="qbar" role="tablist" aria-label="Questions">
          {boss.challenges.map((c, idx) => {
            const r = results[c.id];
            const cls = idx === qIdx ? 'on' : r ? (r.passed ? 'pass' : 'fail') : '';
            return (
              <button
                key={c.id}
                role="tab"
                aria-selected={idx === qIdx}
                className={`qbar-seg ${cls}`}
                style={{ flex: c.points }}
                onClick={() => {
                  sound.click();
                  setQIdx(idx);
                }}
              >
                <b>Q{idx + 1}</b>
                <span>{r ? `${r.earnedPoints}/${c.points}` : `${c.points} pts`}</span>
              </button>
            );
          })}
        </div>
        <button className="btn btn-crimson" onClick={() => finalizeBoss()} title="Submit the exam now">
          <Flag size={16} /> Submit {answeredCount}/{boss.challenges.length}
        </button>
      </div>

      <ChallengeRunner
        challenge={active}
        strictExamMode={true}
        onResult={(res) => {
          setResults((prev) => ({ ...prev, [active.id]: res }));
          onChallengeOutcome(active.id, res);
        }}
        onNext={() => {
          if (qIdx < boss.challenges.length - 1) {
            setQIdx((i) => i + 1);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else finalizeBoss({ ...results });
        }}
        nextLabel={qIdx < boss.challenges.length - 1 ? `Next: Q${qIdx + 2}` : 'Submit & see score'}
      />
    </div>
  );
}
