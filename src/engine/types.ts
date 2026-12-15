export type QuestionKind =
  | 'select-one'
  | 'code-blanks'
  | 'one-sentence'
  | 'hex-trace'
  | 'test-output';

export interface BaseChallenge {
  id: string;
  sectorId: string;
  kind: QuestionKind;
  points: number;
  tag: string; // e.g. "Q1 · 10 PTS" or "Q2 · PROMPT-RENAMED"
  title: string;
  prompt: string;
  hint?: string;
  whyItMatters: string; // 1-line post-mortem explanation
  examTrapWarning?: string; // Prompt-specific warning shown during practice
}

export interface SelectOneChallenge extends BaseChallenge {
  kind: 'select-one';
  options: { id: string; label: string; detail?: string }[];
  correctId: string;
}

export interface CodeBlankSlot {
  id: string;
  label: string; // e.g. "(1)"
  points: number;
  accepted: string[]; // Normalized C expressions that get full credit
  displayAnswer: string;
  forbiddenSymbols?: { symbol: string; reason: string }[]; // Identifiers excluded by the prompt
  quickChips?: string[]; // Optional toggleable chip assist (disabled in Boss Rush!)
}

export interface CodeBlanksChallenge extends BaseChallenge {
  kind: 'code-blanks';
  promptSymbols: { name: string; meaning: string }[];
  codeTemplate: string; // Uses {{b1}}, {{b2}}, etc.
  blanks: CodeBlankSlot[];
}

export interface OneSentenceChallenge extends BaseChallenge {
  kind: 'one-sentence';
  maxSentences: 1;
  requiredGroups: { label: string; keywords: string[] }[]; // Must hit >= minGroups
  minGroups: number;
  modelAnswer: string;
  rubricNote: string;
  disqualifiers?: { pattern: string; reason: string }[];
}

export interface TraceField {
  id: string;
  label: string;
  points: number;
  accepted: string[];
  displayAnswer: string;
  placeholder: string;
  forbiddenPatterns?: { pattern: string; reason: string }[]; // e.g. hardcoded 0x2a
}

export interface HexTraceChallenge extends BaseChallenge {
  kind: 'hex-trace';
  setupBanner: string;
  leftTitle: string;
  leftCode: string;
  rightTitle: string;
  rightCode: string;
  fields: TraceField[];
}

export interface TestOutputChallenge extends BaseChallenge {
  kind: 'test-output';
  codeTitle: string;
  code: string;
  outputFields: {
    id: string;
    label: string;
    points: number;
    accepted: string[];
    displayAnswer: string;
    placeholder: string;
  }[];
  counterfactual: {
    prompt: string;
    yesNoAnswer?: 'yes' | 'no';
    points: number;
    requiredGroups: { label: string; keywords: string[] }[];
    minGroups: number;
    modelAnswer: string;
  };
}

export type Challenge =
  | SelectOneChallenge
  | CodeBlanksChallenge
  | OneSentenceChallenge
  | HexTraceChallenge
  | TestOutputChallenge;

export type SimulatorId =
  | 'vm-basics'
  | 'cow-memory'
  | 'fault-pipeline'
  | 'copyout-exploit'
  | 'sv39-superpage'
  | 'superpage-lifecycle'
  | 'none';

export interface SectorBriefBullet {
  label: string;
  text: string;
}

export interface Sector {
  id: string;
  number: string; // "01".."06"
  title: string;
  subtitle: string;
  examWeightLabel: string; // e.g. "~25 pts"
  estMinutes: number;
  simulatorId: SimulatorId;
  briefing: SectorBriefBullet[]; // Strictly 3 crisp bullets — zero prose bloat
  challenges: Challenge[];
}

export interface BossExam {
  id: string;
  code: string; // "BOSS I"
  title: string;
  subtitle: string;
  difficulty: string;
  timeLimitSec: number; // 900s = 15 min
  focusTags: string[];
  challenges: Challenge[]; // Exactly Q1(10), Q2(20), Q3(20), Q4(20), Q5(30) = 100 pts
}

export interface KillRunCard {
  id: string;
  category: string;
  prompt: string;
  codeSnippet?: string;
  options: string[];
  correctIndex: number;
  killFact: string;
  timeSec: number;
}

export interface GradeResult {
  passed: boolean;
  earnedPoints: number;
  maxPoints: number;
  feedback: {
    label: string;
    ok: boolean;
    message: string;
    expected?: string;
    trapTriggered?: string;
  }[];
}

export interface UserProgress {
  clearedIds: string[]; // Challenge IDs cleared at full credit
  redemptionIds: string[]; // Challenge IDs missed and awaiting redemption
  deaths: number;
  streak: number;
  bestStreak: number;
  simulatorInteracted: string[]; // Simulator IDs user poked
  bossBestScores: Record<string, { score: number; timeUsedSec: number; deaths: number; date: string }>;
  killRunBest: { score: number; total: number; avgMs: number } | null;
  muted: boolean;
  sessionStartMs: number;
}
