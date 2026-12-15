import {
  Challenge,
  CodeBlanksChallenge,
  GradeResult,
  HexTraceChallenge,
  OneSentenceChallenge,
  SelectOneChallenge,
  TestOutputChallenge,
} from './types';

/** Normalize a C expression / token so spacing and trailing semicolons don't cause false negatives */
export function normalizeExpr(raw: string): string {
  return raw
    .trim()
    .replace(/;+$/g, '')
    .replace(/\s+/g, '')
    .replace(/^\((.+)\)$/, '$1')
    .toLowerCase();
}

/** Normalize numeric/output token cleanly */
export function normalizeToken(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

function countSentences(text: string): number {
  const cleaned = text
    .trim()
    .replace(/\be\.g\./gi, 'eg')
    .replace(/\bi\.e\./gi, 'ie')
    .replace(/\bp->[a-z0-9_]+\.[a-z0-9_]+/gi, 'field')
    .replace(/[a-z0-9_]+\.[a-z0-9_]+/gi, 'ident'); // protect kmem.ref, vm.c, trap.c
  const parts = cleaned
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);
  return Math.max(parts.length, cleaned.length > 0 ? 1 : 0);
}

function matchKeywordGroups(
  text: string,
  groups: { label: string; keywords: string[] }[]
): { hitLabels: string[]; missedLabels: string[] } {
  const lower = text.toLowerCase();
  const hitLabels: string[] = [];
  const missedLabels: string[] = [];
  for (const g of groups) {
    const matched = g.keywords.some((kw) => lower.includes(kw.toLowerCase()));
    if (matched) hitLabels.push(g.label);
    else missedLabels.push(g.label);
  }
  return { hitLabels, missedLabels };
}

export function gradeSelectOne(c: SelectOneChallenge, selectedId: string): GradeResult {
  const ok = selectedId === c.correctId;
  const correctOpt = c.options.find((o) => o.id === c.correctId);
  return {
    passed: ok,
    earnedPoints: ok ? c.points : 0,
    maxPoints: c.points,
    feedback: [
      {
        label: 'Selection',
        ok,
        message: ok
          ? `Correct (+${c.points} pts).`
          : `Incorrect. Expected: ${correctOpt?.label ?? c.correctId}`,
        expected: correctOpt?.label,
      },
    ],
  };
}

export function gradeCodeBlanks(
  c: CodeBlanksChallenge,
  values: Record<string, string>
): GradeResult {
  let earned = 0;
  const feedback: GradeResult['feedback'] = [];

  for (const blank of c.blanks) {
    const raw = (values[blank.id] ?? '').trim();
    const norm = normalizeExpr(raw);

    // Reject identifiers that do not match the prompt before grading the expression.
    let trapTriggered: string | undefined;
    if (blank.forbiddenSymbols) {
      for (const f of blank.forbiddenSymbols) {
        if (raw.toLowerCase().includes(f.symbol.toLowerCase())) {
          trapTriggered = `PROMPT-SYMBOL VIOLATION: You wrote "${f.symbol}" — ${f.reason}`;
          break;
        }
      }
    }

    const ok =
      !trapTriggered &&
      blank.accepted.some((acc) => normalizeExpr(acc) === norm);

    if (ok) earned += blank.points;
    feedback.push({
      label: `Blank ${blank.label} (${blank.points} pts)`,
      ok,
      message: ok
        ? `Matched prompt spec (+${blank.points} pts).`
        : trapTriggered
        ? trapTriggered
        : raw.length === 0
        ? 'Empty blank (0 pts).'
        : `Got "${raw}" — expected ${blank.displayAnswer}`,
      expected: blank.displayAnswer,
      trapTriggered,
    });
  }

  return {
    passed: earned === c.points,
    earnedPoints: earned,
    maxPoints: c.points,
    feedback,
  };
}

export function gradeOneSentence(c: OneSentenceChallenge, answer: string): GradeResult {
  const trimmed = answer.trim();
  if (trimmed.length < 8) {
    return {
      passed: false,
      earnedPoints: 0,
      maxPoints: c.points,
      feedback: [
        {
          label: 'One-Sentence Invariant',
          ok: false,
          message: 'Too short — write one crisp causal sentence.',
          expected: c.modelAnswer,
        },
      ],
    };
  }

  const sentences = countSentences(trimmed);
  let trapTriggered: string | undefined;
  if (c.disqualifiers) {
    for (const d of c.disqualifiers) {
      if (trimmed.toLowerCase().includes(d.pattern.toLowerCase())) {
        trapTriggered = `TRAP TRIGGERED: ${d.reason}`;
        break;
      }
    }
  }

  const { hitLabels, missedLabels } = matchKeywordGroups(trimmed, c.requiredGroups);
  const enoughConcepts = hitLabels.length >= c.minGroups;
  const passed = !trapTriggered && enoughConcepts && sentences <= 2;

  // Award partial credit for each required concept group.
  let earned = 0;
  if (trapTriggered) {
    earned = 0;
  } else if (enoughConcepts) {
    earned = sentences <= 1 ? c.points : Math.max(0, c.points - 2);
  } else if (hitLabels.length > 0) {
    earned = Math.round((c.points * hitLabels.length) / Math.max(c.minGroups, 1) * 0.5);
  }

  const sentenceNote =
    sentences > 1
      ? ` (⚠ Detected ${sentences} sentences — quiz rubric limits written answers to ONE sentence!)`
      : '';

  return {
    passed: passed && sentences <= 1,
    earnedPoints: earned,
    maxPoints: c.points,
    feedback: [
      {
        label: `Rubric Concepts (${hitLabels.length}/${c.requiredGroups.length} hit, need ${c.minGroups})`,
        ok: !trapTriggered && enoughConcepts && sentences <= 1,
        message: trapTriggered
          ? trapTriggered
          : enoughConcepts
          ? `Hit: [${hitLabels.join(', ')}]${sentenceNote}`
          : `Hit: [${hitLabels.join(', ') || 'none'}] · Missing key causal idea: [${missedLabels.join(', ')}]${sentenceNote}`,
        expected: c.modelAnswer,
        trapTriggered,
      },
    ],
  };
}

export function gradeHexTrace(
  c: HexTraceChallenge,
  values: Record<string, string>
): GradeResult {
  let earned = 0;
  const feedback: GradeResult['feedback'] = [];

  for (const field of c.fields) {
    const raw = (values[field.id] ?? '').trim();
    const norm = normalizeExpr(raw);

    let trapTriggered: string | undefined;
    if (field.forbiddenPatterns) {
      for (const fp of field.forbiddenPatterns) {
        if (norm.includes(normalizeExpr(fp.pattern))) {
          trapTriggered = `RUBRIC VIOLATION: ${fp.reason}`;
          break;
        }
      }
    }

    const ok =
      !trapTriggered &&
      field.accepted.some((acc) => normalizeExpr(acc) === norm);

    if (ok) earned += field.points;
    feedback.push({
      label: `${field.label} (${field.points} pts)`,
      ok,
      message: ok
        ? `Exact match (+${field.points} pts).`
        : trapTriggered
        ? trapTriggered
        : raw.length === 0
        ? 'Empty field (0 pts).'
        : `Got "${raw}" — expected ${field.displayAnswer}`,
      expected: field.displayAnswer,
      trapTriggered,
    });
  }

  return {
    passed: earned === c.points,
    earnedPoints: earned,
    maxPoints: c.points,
    feedback,
  };
}

export function gradeTestOutput(
  c: TestOutputChallenge,
  outputValues: Record<string, string>,
  cfChoice: 'yes' | 'no' | '',
  cfReason: string
): GradeResult {
  let earned = 0;
  const feedback: GradeResult['feedback'] = [];

  for (const f of c.outputFields) {
    const raw = (outputValues[f.id] ?? '').trim();
    const norm = normalizeToken(raw);
    const ok = f.accepted.some((acc) => normalizeToken(acc) === norm);
    if (ok) earned += f.points;
    feedback.push({
      label: `${f.label} (${f.points} pts)`,
      ok,
      message: ok
        ? `Output token exact (+${f.points} pts).`
        : raw.length === 0
        ? 'Blank output (0 pts).'
        : `Got "${raw}" — expected "${f.displayAnswer}"`,
      expected: f.displayAnswer,
    });
  }

  // Part (b) counterfactual
  const cf = c.counterfactual;
  let cfPts = 0;
  const half = Math.floor(cf.points / 2);
  let choiceOk = true;
  if (cf.yesNoAnswer) {
    choiceOk = cfChoice === cf.yesNoAnswer;
    if (choiceOk) cfPts += half;
  }

  const { hitLabels, missedLabels } = matchKeywordGroups(cfReason, cf.requiredGroups);
  const reasonOk = hitLabels.length >= cf.minGroups;
  const reasonWeight = cf.yesNoAnswer ? cf.points - half : cf.points;
  if (reasonOk) cfPts += reasonWeight;
  earned += cfPts;

  feedback.push({
    label: `Part (b) Counterfactual (${cf.points} pts)`,
    ok: choiceOk && reasonOk,
    message:
      choiceOk && reasonOk
        ? `Verdict and causal explanation correct (+${cfPts} pts).`
        : `${!choiceOk ? `Wrong verdict (expected ${cf.yesNoAnswer?.toUpperCase()}). ` : ''}${
            !reasonOk ? `Missing causal link: [${missedLabels.join(', ')}].` : 'Reason ok.'
          }`,
    expected: cf.modelAnswer,
  });

  return {
    passed: earned === c.points,
    earnedPoints: earned,
    maxPoints: c.points,
    feedback,
  };
}

export function getChallengeMaxPoints(c: Challenge): number {
  return c.points;
}
