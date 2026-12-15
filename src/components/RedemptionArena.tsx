import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, ShieldAlert } from 'lucide-react';
import { Challenge, GradeResult } from '../engine/types';
import { ChallengeRunner } from './ChallengeRunner';
import { sound } from '../engine/sound';

interface RedemptionArenaProps {
  challenges: Challenge[];
  onResult: (challengeId: string, result: GradeResult) => void;
  onBack: () => void;
}

export function RedemptionArena({ challenges, onResult, onBack }: RedemptionArenaProps) {
  const [idx, setIdx] = useState(0);

  if (challenges.length === 0) {
    return (
      <div className="boss-intro enter" style={{ alignItems: 'flex-start' }}>
        <CheckCircle2 size={44} style={{ color: 'var(--emerald)' }} />
        <h1 className="display">No missed questions left.</h1>
        <p className="lead">Every question you missed has been re-answered at full credit.</p>
        <button
          className="btn btn-lg btn-primary"
          onClick={() => {
            sound.click();
            onBack();
          }}
        >
          <ArrowLeft size={17} /> Back to Topics
        </button>
      </div>
    );
  }

  const safeIdx = Math.min(idx, challenges.length - 1);
  const current = challenges[safeIdx];

  return (
    <div className="main-container narrow" style={{ padding: 0 }}>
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
            <span className="num" style={{ color: 'var(--crimson-hi)' }}>
              <ShieldAlert size={22} style={{ verticalAlign: '-3px' }} />
            </span>
            <span className="name">Review Missed · {challenges.length} remaining</span>
          </div>
        </div>
        <span className="muted" style={{ fontSize: '0.9375rem' }}>
          Answer at full credit to clear from your review list.
        </span>
      </div>

      <ChallengeRunner
        challenge={current}
        onResult={(res) => onResult(current.id, res)}
        onNext={() => {
          if (challenges.length > 1) setIdx((i) => (i + 1) % challenges.length);
          else onBack();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        nextLabel={challenges.length > 1 ? 'Next missed question' : 'All reviewed → Topics'}
      />
    </div>
  );
}
