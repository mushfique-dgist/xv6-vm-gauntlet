import React from 'react';
import { BookOpen, HelpCircle, LayoutGrid, RotateCcw, AlertCircle, XCircle, Volume2, VolumeX } from 'lucide-react';
import { UserProgress } from '../engine/types';
import { sound } from '../engine/sound';

interface TopHudProps {
  progress: UserProgress;
  projectedScore: number;
  activeView: string;
  glossEnabled: boolean;
  onToggleGloss: () => void;
  onGoHome: () => void;
  onOpenRedemption: () => void;
  onOpenKillSheet: () => void;
  onToggleMute: () => void;
  onResetAll: () => void;
}

export function TopHud({
  progress,
  projectedScore,
  activeView,
  glossEnabled,
  onToggleGloss,
  onGoHome,
  onOpenRedemption,
  onOpenKillSheet,
  onToggleMute,
  onResetAll,
}: TopHudProps) {
  const redCount = progress.redemptionIds.length;
  const hot = projectedScore >= 90;

  return (
    <header className="hud-bar">
      <button
        className="hud-brand"
        onClick={() => {
          sound.click();
          onGoHome();
        }}
        aria-label="xv6 virtual memory gauntlet, back to topics"
      >
        <span className="hud-brand-mark">XV6//VM</span>
        <span className="hud-brand-sub">
          Operating Systems
          <br />
          Virtual Memory
        </span>
      </button>

      <div className="hud-center">
        <div className="hud-score" title="Projected score out of 100 points">
          <span className="hud-score-num" style={{ color: hot ? 'var(--emerald)' : 'var(--amber)' }}>
            {projectedScore}
            <small> / 100</small>
          </span>
          <div className={`hud-meter ${hot ? 'hot' : ''}`} aria-label={`Projected score ${projectedScore} of 100`}>
            <span style={{ width: `${Math.min(100, projectedScore)}%` }} />
          </div>
        </div>
        <span className={`hud-deaths ${progress.deaths > 0 ? 'has' : ''}`} title="Missed attempts">
          <XCircle size={16} /> {progress.deaths} {progress.deaths === 1 ? 'miss' : 'misses'}
        </span>
        {redCount > 0 && (
          <button
            className="btn btn-sm btn-crimson"
            onClick={() => {
              sound.click();
              onOpenRedemption();
            }}
          >
            <AlertCircle size={15} /> {redCount} to review
          </button>
        )}
      </div>

      <div className="hud-actions">
        <button
          className={`btn btn-sm ${glossEnabled ? 'btn-ghost gloss-on' : 'btn-quiet'}`}
          style={{ whiteSpace: 'nowrap' }}
          onClick={() => {
            sound.click();
            onToggleGloss();
          }}
          title="Hover any word, flag, function, or address for a plain-English definition"
        >
          <HelpCircle size={15} /> {glossEnabled ? 'Hover: ON' : 'Hover: OFF'}
        </button>
        {activeView !== 'home' && (
          <button
            className="btn btn-sm btn-ghost"
            onClick={() => {
              sound.click();
              onGoHome();
            }}
          >
            <LayoutGrid size={15} /> Topics
          </button>
        )}
        <button
          className="btn btn-sm btn-ghost"
          onClick={() => {
            sound.click();
            onOpenKillSheet();
          }}
          title="Press K"
        >
          <BookOpen size={15} /> Key Rules <span className="keycap" style={{ width: 22, height: 22, fontSize: '0.875rem', borderBottomWidth: 2 }}>K</span>
        </button>
        <button className="btn btn-sm btn-quiet" onClick={onToggleMute} aria-label={progress.muted ? 'Unmute audio' : 'Mute audio'}>
          {progress.muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
        </button>
        <button
          className="btn btn-sm btn-quiet"
          onClick={() => {
            if (window.confirm('Reset all study progress and score counters?')) onResetAll();
          }}
          aria-label="Reset progress"
          title="Reset progress"
        >
          <RotateCcw size={16} />
        </button>
      </div>
    </header>
  );
}
