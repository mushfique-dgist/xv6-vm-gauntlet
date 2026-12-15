import React from 'react';
import { ArrowRight, Play, ShieldAlert, Zap } from 'lucide-react';
import { OS_A3_SECTORS } from '../courses/os-a3/sectors';
import { OS_A3_BOSSES } from '../courses/os-a3/bosses';
import { UserProgress } from '../engine/types';
import { sound } from '../engine/sound';

interface MissionBriefProps {
  progress: UserProgress;
  projectedScore: number;
  onSelectSector: (sectorId: string) => void;
  onSelectBoss: (bossId: string) => void;
  onStartKillRun: () => void;
  onOpenRedemption: () => void;
}

export function MissionBrief({
  progress,
  projectedScore,
  onSelectSector,
  onSelectBoss,
  onStartKillRun,
  onOpenRedemption,
}: MissionBriefProps) {
  const isSectorCleared = (s: (typeof OS_A3_SECTORS)[number]) =>
    s.challenges.length === 0
      ? progress.simulatorInteracted.includes(s.simulatorId)
      : s.challenges.every((c) => progress.clearedIds.includes(c.id));

  const quizSectors = OS_A3_SECTORS.filter((s) => s.challenges.length > 0);
  const nextSector = OS_A3_SECTORS.find((s) => !isSectorCleared(s)) ?? null;
  const sectorsCleared = quizSectors.filter((s) => isSectorCleared(s)).length;
  const minutesLeft = OS_A3_SECTORS.filter((s) => !isSectorCleared(s)).reduce((a, s) => a + s.estMinutes, 0);
  const bestBoss = Object.values(progress.bossBestScores).reduce((mx, b) => Math.max(mx, b.score), 0);
  const fresh = progress.clearedIds.length === 0 && !progress.simulatorInteracted.includes('vm-basics');

  return (
    <div className="home enter">
      <section className="home-hero">
        <span className="kicker">RISC-V Sv39 · COW Fork · 15 min · 100 pts · closed book</span>
        <h1 className="display">
          Trace every page fault and mapping. <em>Then score 100.</em>
        </h1>
        <p className="lead">
          Start with the 3-minute basics intro, then work through six interactive labs and practice questions.{' '}
          <strong>Hover any word, flag, or address anywhere</strong> for an instant plain-English explanation — then test
          yourself under the 15-minute Timed Mock Quizzes.
        </p>

        <div className="home-actions">
          <button
            className="btn btn-lg btn-primary"
            onClick={() => {
              sound.step();
              if (nextSector) onSelectSector(nextSector.id);
              else onSelectBoss(OS_A3_BOSSES[0].id);
            }}
          >
            <span className="row gap-sm">
              <Play size={19} />
              {nextSector
                ? fresh
                  ? `Start Here: ${nextSector.title}`
                  : `Continue Topic ${nextSector.number}: ${nextSector.title}`
                : 'Start Timed Quiz 1 (15:00)'}
            </span>
            <ArrowRight size={19} />
          </button>
          <div className="row gap-xs wrap">
            <button
              className="btn btn-ghost"
              style={{ flex: 1 }}
              onClick={() => {
                sound.click();
                onStartKillRun();
              }}
            >
              <Zap size={17} /> 5-min quick drill (14 Qs)
            </button>
            {progress.redemptionIds.length > 0 && (
              <button
                className="btn btn-crimson"
                style={{ flex: 1 }}
                onClick={() => {
                  sound.click();
                  onOpenRedemption();
                }}
              >
                <ShieldAlert size={17} /> Review {progress.redemptionIds.length} missed
              </button>
            )}
          </div>
        </div>

        <div className="home-stats">
          <div className="home-stat">
            <b style={{ color: projectedScore >= 90 ? 'var(--emerald)' : 'var(--amber)' }}>{projectedScore}</b>
            <span>projected score</span>
          </div>
          <div className="home-stat">
            <b>
              {sectorsCleared}
              <span style={{ color: 'var(--bone-3)', fontSize: '1.1rem' }}>/6</span>
            </b>
            <span>topics completed</span>
          </div>
          <div className="home-stat">
            <b style={{ color: progress.deaths ? 'var(--crimson-hi)' : undefined }}>{progress.deaths}</b>
            <span>misses</span>
          </div>
          <div className="home-stat">
            <b>{minutesLeft ? `~${minutesLeft}m` : bestBoss ? `${bestBoss}` : '—'}</b>
            <span>{minutesLeft ? 'of labs left' : 'best quiz'}</span>
          </div>
        </div>
      </section>

      <section className="route">
        <div className="stack gap-sm">
          <span className="kicker muted">Topics · study in order</span>
          <div className="route-list">
            {OS_A3_SECTORS.map((sec) => {
              const done = sec.challenges.filter((c) => progress.clearedIds.includes(c.id)).length;
              const cleared = isSectorCleared(sec);
              const isNext = nextSector?.id === sec.id;
              return (
                <button
                  key={sec.id}
                  className={`route-item ${cleared ? 'cleared' : ''} ${isNext ? 'next' : ''}`}
                  onClick={() => {
                    sound.click();
                    onSelectSector(sec.id);
                  }}
                >
                  <span className="route-num">{sec.number}</span>
                  <span className="route-text">
                    <span className="route-title" style={{ display: 'block' }}>
                      {sec.title}
                    </span>
                    <span className="route-sub" style={{ display: 'block' }}>
                      {sec.subtitle}
                    </span>
                  </span>
                  <span className="route-side">
                    <span className="route-weight">{sec.examWeightLabel}</span>
                    <span className="pips" aria-label={`${done} of ${sec.challenges.length} cleared`}>
                      {sec.challenges.map((c) => (
                        <span
                          key={c.id}
                          className={`pip ${progress.clearedIds.includes(c.id) ? 'on' : progress.redemptionIds.includes(c.id) ? 'miss' : ''}`}
                        />
                      ))}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="stack gap-sm">
          <span className="kicker crimson">Timed Mock Quizzes · 15 min · 100 pts each</span>
          <div className="route-list">
            {OS_A3_BOSSES.map((b) => {
              const best = progress.bossBestScores[b.id];
              const felled = !!best && best.score >= 90;
              return (
                <button
                  key={b.id}
                  className={`route-item boss ${felled ? 'cleared' : ''}`}
                  onClick={() => {
                    sound.click();
                    onSelectBoss(b.id);
                  }}
                >
                  <span className="route-num">{b.code.replace(/^QUIZ\s*/i, '')}</span>
                  <span className="route-text">
                    <span className="route-title" style={{ display: 'block' }}>
                      {b.title}
                    </span>
                    <span className="route-sub" style={{ display: 'block' }}>
                      {b.subtitle}
                    </span>
                  </span>
                  <span className="route-side">
                    <span
                      className="route-weight"
                      style={{ color: best ? (felled ? 'var(--emerald)' : 'var(--amber)') : 'var(--crimson-hi)' }}
                    >
                      {best ? `best ${best.score}/100` : '15:00'}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
