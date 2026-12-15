import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, FlaskConical, ListChecks, NotebookPen } from 'lucide-react';
import { GradeResult, Sector, UserProgress } from '../engine/types';
import { VisualStage } from './VisualStage';
import { ChallengeRunner } from './ChallengeRunner';
import { sound } from '../engine/sound';

interface SectorViewProps {
  sector: Sector;
  nextSectorTitle: string | null;
  progress: UserProgress;
  onSimulatorInteract: (simId: string) => void;
  onChallengeResult: (challengeId: string, result: GradeResult) => void;
  onBack: () => void;
  onNextSector: () => void;
}

export function SectorView({
  sector,
  nextSectorTitle,
  progress,
  onSimulatorInteract,
  onChallengeResult,
  onBack,
  onNextSector,
}: SectorViewProps) {
  const hasLab = sector.simulatorId !== 'none';
  const hasQuiz = sector.challenges.length > 0;
  const [phase, setPhase] = useState<'lab' | 'quiz'>(hasLab ? 'lab' : 'quiz');
  const [qIdx, setQIdx] = useState(0);

  React.useEffect(() => {
    setPhase(sector.simulatorId !== 'none' ? 'lab' : 'quiz');
    setQIdx(0);
    window.scrollTo({ top: 0 });
  }, [sector.id, sector.simulatorId]);

  const active = hasQuiz ? sector.challenges[Math.min(qIdx, sector.challenges.length - 1)] : null;
  const clearedCount = sector.challenges.filter((c) => progress.clearedIds.includes(c.id)).length;
  const tip = !hasLab ? sector.briefing[sector.briefing.length - 1] : null;

  return (
    <div>
      <div className="sector-head">
        <div className="sector-head-left">
          <button
            className="btn btn-sm btn-ghost"
            onClick={() => {
              sound.click();
              onBack();
            }}
          >
            <ArrowLeft size={16} /> Topics
          </button>
          <div className="sector-crumb">
            <span className="num">{sector.number}</span>
            <span className="name">{sector.title}</span>
          </div>
        </div>

        <div className="seg" role="tablist" aria-label="Topic mode">
          {hasLab && (
            <button
              role="tab"
              aria-selected={phase === 'lab'}
              className={phase === 'lab' ? 'on' : ''}
              onClick={() => {
                sound.click();
                setPhase('lab');
              }}
            >
              <FlaskConical size={16} /> Lab
            </button>
          )}
          {hasQuiz && (
            <button
              role="tab"
              aria-selected={phase === 'quiz'}
              className={phase === 'quiz' ? 'on' : ''}
              onClick={() => {
                sound.click();
                setPhase('quiz');
              }}
            >
              <ListChecks size={16} /> Exam questions <span className="count">{clearedCount}/{sector.challenges.length}</span>
            </button>
          )}
        </div>
      </div>

      {phase === 'lab' && hasLab ? (
        <VisualStage
          simulatorId={sector.simulatorId}
          onInteract={() => onSimulatorInteract(sector.simulatorId)}
          onFinished={() => {
            if (!hasQuiz) {
              onNextSector();
              return;
            }
            setPhase('quiz');
            setQIdx(0);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      ) : active ? (
        <div className="main-container narrow" style={{ padding: 0 }}>
          {tip && (
            <div className="case-note">
              <NotebookPen size={18} style={{ color: 'var(--amber)', flexShrink: 0, marginTop: 3 }} />
              <span>
                <strong style={{ color: 'var(--bone)' }}>Part (b) formula:</strong> {tip.text}
              </span>
            </div>
          )}
          <div className="q-steps" role="tablist" aria-label="Questions">
            {sector.challenges.map((c, idx) => {
              const isDone = progress.clearedIds.includes(c.id);
              const isMiss = !isDone && progress.redemptionIds.includes(c.id);
              const isCur = idx === qIdx;
              return (
                <button
                  key={c.id}
                  role="tab"
                  aria-selected={isCur}
                  className={`q-step ${isCur ? 'on' : isDone ? 'done' : isMiss ? 'miss' : ''}`}
                  onClick={() => {
                    sound.click();
                    setQIdx(idx);
                  }}
                >
                  {isDone && <CheckCircle2 size={15} />}Q{idx + 1} · {c.points} pts
                </button>
              );
            })}
          </div>

          <ChallengeRunner
            challenge={active}
            alreadyCleared={progress.clearedIds.includes(active.id)}
            onResult={(res) => onChallengeResult(active.id, res)}
            onNext={() => {
              if (qIdx < sector.challenges.length - 1) {
                setQIdx((i) => i + 1);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              } else {
                onNextSector();
              }
            }}
            nextLabel={
              qIdx < sector.challenges.length - 1
                ? `Next question (${qIdx + 2}/${sector.challenges.length})`
                : nextSectorTitle
                  ? `Next: ${nextSectorTitle}`
                  : 'Start Timed Quiz 1 (15:00)'
            }
          />
        </div>
      ) : null}
    </div>
  );
}
