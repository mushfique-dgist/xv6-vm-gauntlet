import React, { useEffect, useMemo, useState } from 'react';
import { OS_A3_SECTORS, getAllSectorChallenges } from './courses/os-a3/sectors';
import { OS_A3_BOSSES } from './courses/os-a3/bosses';
import { Challenge, GradeResult, UserProgress } from './engine/types';
import { loadProgress, resetProgress, saveProgress } from './engine/storage';
import { sound } from './engine/sound';
import { TopHud } from './components/TopHud';
import { MissionBrief } from './components/MissionBrief';
import { SectorView } from './components/SectorView';
import { BossRushView } from './components/BossRushView';
import { MorningKillRunView } from './components/MorningKillRunView';
import { RedemptionArena } from './components/RedemptionArena';
import { KillSheetModal } from './components/KillSheetModal';
import { HoverGlossary } from './components/HoverGlossary';

type ViewState =
  | { kind: 'home' }
  | { kind: 'sector'; sectorId: string }
  | { kind: 'boss'; bossId: string }
  | { kind: 'kill-run' }
  | { kind: 'redemption' };

export function App() {
  const [progress, setProgress] = useState<UserProgress>(() => {
    const p = loadProgress();
    sound.muted = p.muted;
    return p;
  });
  const [view, setView] = useState<ViewState>({ kind: 'home' });
  const [killSheetOpen, setKillSheetOpen] = useState(false);
  const [glossEnabled, setGlossEnabled] = useState(true);

  useEffect(() => {
    saveProgress(progress);
    sound.muted = progress.muted;
  }, [progress]);

  // Global 'K' shortcut for 10 Laws Kill Sheet when not typing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'k' || e.key === 'K') {
        setKillSheetOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const allChallengesById = useMemo(() => {
    const map = new Map<string, Challenge>();
    for (const c of getAllSectorChallenges()) map.set(c.id, c);
    for (const b of OS_A3_BOSSES) {
      for (const c of b.challenges) map.set(c.id, c);
    }
    return map;
  }, []);

  const projectedScore = useMemo(() => {
    const sectorChallenges = getAllSectorChallenges();
    const totalSectorPts = sectorChallenges.reduce((a, c) => a + c.points, 0);
    const clearedSectorPts = sectorChallenges
      .filter((c) => progress.clearedIds.includes(c.id))
      .reduce((a, c) => a + c.points, 0);
    const campaignPart = totalSectorPts > 0 ? Math.round((clearedSectorPts / totalSectorPts) * 75) : 0;

    const bestBoss = Object.values(progress.bossBestScores).reduce((mx, b) => Math.max(mx, b.score), 0);
    const bossBonus = Math.round((bestBoss / 100) * 25);
    return Math.min(100, Math.max(campaignPart + bossBonus, bestBoss));
  }, [progress.clearedIds, progress.bossBestScores]);

  const handleChallengeResult = (challengeId: string, result: GradeResult) => {
    setProgress((prev) => {
      if (result.passed) {
        const nextStreak = prev.streak + 1;
        return {
          ...prev,
          clearedIds: prev.clearedIds.includes(challengeId)
            ? prev.clearedIds
            : [...prev.clearedIds, challengeId],
          redemptionIds: prev.redemptionIds.filter((id) => id !== challengeId),
          streak: nextStreak,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
        };
      }
      return {
        ...prev,
        deaths: prev.deaths + 1,
        streak: 0,
        redemptionIds: prev.redemptionIds.includes(challengeId)
          ? prev.redemptionIds
          : [...prev.redemptionIds, challengeId],
      };
    });
  };

  const handleSimulatorInteract = (simId: string) => {
    setProgress((prev) =>
      prev.simulatorInteracted.includes(simId)
        ? prev
        : { ...prev, simulatorInteracted: [...prev.simulatorInteracted, simId] }
    );
  };

  const handleBossComplete = (bossId: string, score: number, timeUsedSec: number, deaths: number) => {
    setProgress((prev) => {
      const existing = prev.bossBestScores[bossId];
      if (existing && existing.score > score) return prev;
      return {
        ...prev,
        bossBestScores: {
          ...prev.bossBestScores,
          [bossId]: { score, timeUsedSec, deaths, date: new Date().toISOString() },
        },
      };
    });
  };

  const handleKillRunComplete = (score: number, total: number, avgMs: number) => {
    setProgress((prev) => {
      if (prev.killRunBest && prev.killRunBest.score > score) return prev;
      return { ...prev, killRunBest: { score, total, avgMs } };
    });
  };

  const redemptionChallenges = progress.redemptionIds
    .map((id) => allChallengesById.get(id))
    .filter((c): c is Challenge => Boolean(c));

  const activeSectorIdx =
    view.kind === 'sector' ? OS_A3_SECTORS.findIndex((s) => s.id === view.sectorId) : -1;
  const activeSector = activeSectorIdx >= 0 ? OS_A3_SECTORS[activeSectorIdx] : null;
  const nextSector =
    activeSectorIdx >= 0 && activeSectorIdx < OS_A3_SECTORS.length - 1
      ? OS_A3_SECTORS[activeSectorIdx + 1]
      : null;

  const activeBossIdx =
    view.kind === 'boss' ? OS_A3_BOSSES.findIndex((b) => b.id === view.bossId) : -1;
  const activeBoss = activeBossIdx >= 0 ? OS_A3_BOSSES[activeBossIdx] : null;
  const nextBoss =
    activeBossIdx >= 0 && activeBossIdx < OS_A3_BOSSES.length - 1
      ? OS_A3_BOSSES[activeBossIdx + 1]
      : null;

  return (
    <div className="app-shell">
      <TopHud
        progress={progress}
        projectedScore={projectedScore}
        activeView={view.kind}
        glossEnabled={glossEnabled}
        onToggleGloss={() => setGlossEnabled((v) => !v)}
        onGoHome={() => setView({ kind: 'home' })}
        onOpenRedemption={() => setView({ kind: 'redemption' })}
        onOpenKillSheet={() => setKillSheetOpen(true)}
        onToggleMute={() => setProgress((p) => ({ ...p, muted: !p.muted }))}
        onResetAll={() => {
          setProgress(resetProgress());
          setView({ kind: 'home' });
        }}
      />

      <main className="main-container">
        {view.kind === 'home' && (
          <MissionBrief
            progress={progress}
            projectedScore={projectedScore}
            onSelectSector={(sectorId) => setView({ kind: 'sector', sectorId })}
            onSelectBoss={(bossId) => setView({ kind: 'boss', bossId })}
            onStartKillRun={() => setView({ kind: 'kill-run' })}
            onOpenRedemption={() => setView({ kind: 'redemption' })}
          />
        )}

        {view.kind === 'sector' && activeSector && (
          <SectorView
            sector={activeSector}
            nextSectorTitle={nextSector ? `Topic ${nextSector.number}: ${nextSector.title}` : null}
            progress={progress}
            onSimulatorInteract={handleSimulatorInteract}
            onChallengeResult={handleChallengeResult}
            onBack={() => setView({ kind: 'home' })}
            onNextSector={() => {
              if (nextSector) setView({ kind: 'sector', sectorId: nextSector.id });
              else setView({ kind: 'boss', bossId: OS_A3_BOSSES[0].id });
            }}
          />
        )}

        {view.kind === 'boss' && activeBoss && (
          <BossRushView
            boss={activeBoss}
            onBack={() => setView({ kind: 'home' })}
            onChallengeOutcome={handleChallengeResult}
            onBossComplete={handleBossComplete}
            onNextBoss={nextBoss ? () => setView({ kind: 'boss', bossId: nextBoss.id }) : undefined}
          />
        )}

        {view.kind === 'kill-run' && (
          <MorningKillRunView
            onBack={() => setView({ kind: 'home' })}
            onComplete={handleKillRunComplete}
          />
        )}

        {view.kind === 'redemption' && (
          <RedemptionArena
            challenges={redemptionChallenges}
            onResult={handleChallengeResult}
            onBack={() => setView({ kind: 'home' })}
          />
        )}
      </main>

      <KillSheetModal isOpen={killSheetOpen} onClose={() => setKillSheetOpen(false)} />
      <HoverGlossary enabled={glossEnabled} />
    </div>
  );
}

export default App;
