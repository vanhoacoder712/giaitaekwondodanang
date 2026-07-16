import { Participant, MatchNode, Bracket, ScheduleItem } from "../types";
import { isTeamCompetitionLabel, getCompetitionLabel, getCompetitionKey, compareCompetitionLabels } from "./vietnamese";
import { walkBracketMatches, getRoundName, getNextPowerOf2 } from "./bracketGenerator";

export function getBracketParticipantCount(bracket: Bracket): number {
  const countStr = parseInt(bracket.count, 10);
  if (Number.isFinite(countStr) && countStr > 0) return countStr;
  const uniqueKeys = new Set<string>();
  const addPlayer = (p: Participant | null) => {
    if (p && p.name) {
      uniqueKeys.add(`${getCompetitionKey(p.name)}|${getCompetitionKey(p.unit)}`);
    }
  };
  walkBracketMatches(bracket, (match) => {
    addPlayer(match.p1);
    addPlayer(match.p2);
  });
  return uniqueKeys.size;
}

export function getRoundRank(roundName: string): number {
  const norm = getCompetitionKey(roundName);
  if (norm.includes("vongloai")) return 0;
  if (norm.includes("vong1128")) return 1;
  if (norm.includes("vong164")) return 2;
  if (norm.includes("vong132")) return 3;
  if (norm.includes("vong116")) return 4;
  if (norm.includes("tuket")) return 5;
  if (norm.includes("banket")) return 6;
  if (norm.includes("chungket")) return 7;
  return 20;
}

export function getRoundPhaseRank(roundName: string): number {
  const rank = getRoundRank(roundName);
  if (rank <= 4) return 1; // Vòng loại
  if (rank === 5) return 2; // Tứ kết
  if (rank === 6) return 3; // Bán kết
  if (rank === 7) return 4; // Chung kết
  return 9;
}

export function getRoundPhaseLabel(roundName: string): string {
  const phase = getRoundPhaseRank(roundName);
  if (phase === 1) return "Vòng loại";
  if (phase === 2) return "Tứ kết";
  if (phase === 3) return "Bán kết";
  if (phase === 4) return "Chung kết";
  return "Khác";
}

export function getMinimumRestMatches(category: string): number {
  if (isTeamCompetitionLabel(category)) return 5;
  const key = getCompetitionKey(category);
  if (key.includes("quyen") || key.includes("poomsae")) return 2;
  return 3;
}

export interface UnscheduledMatchNode {
  bracketKey: string;
  category: string;
  match: MatchNode;
  side: "left" | "right" | "final";
  roundIndex: number;
  matchIndex: number;
  roundName: string;
  roundRank: number;
  roundSize: number;
  sideRank: number;
  existingCode: string;
  categoryOrder?: number;
  courtNum?: number;
  participantCount?: number;
  matchCount?: number;
}

export function getRoundMetaForBracket(bracket: Bracket, side: "left" | "right" | "final", roundIndex: number): { name: string; rank: number; roundSize: number } {
  if (side === "final") {
    return { name: "Chung kết", rank: 999, roundSize: 2 };
  }
  const leftLen = (bracket.leftBracket?.[0] || []).length;
  const rightLen = (bracket.rightBracket?.[0] || []).length;
  const i = 2 * (leftLen + rightLen);
  const participantCount = getBracketParticipantCount(bracket);
  const power2 = getNextPowerOf2(Math.max(participantCount, i, 2));
  const roundSize = Math.max(2, power2 / Math.pow(2, roundIndex));

  return {
    name: getRoundName(roundSize),
    rank: roundIndex + 1,
    roundSize,
  };
}

export function collectScheduleMatchesForBracket(categoryKey: string, bracket: Bracket): UnscheduledMatchNode[] {
  const matchesList: UnscheduledMatchNode[] = [];

  const addMatch = (match: MatchNode, side: "left" | "right" | "final", roundIndex: number, matchIndex: number) => {
    if (!match) return;
    // skip bye matches (automatic byes)
    const isBye = roundIndex === 0 && side !== "final" && !(match.p1 && match.p2);
    if (isBye) return;

    const sideRank = side === "left" ? 1 : side === "right" ? 2 : 3;
    const meta = getRoundMetaForBracket(bracket, side, roundIndex);

    matchesList.push({
      bracketKey: categoryKey,
      category: categoryKey,
      match,
      side,
      roundIndex,
      matchIndex,
      roundName: meta.name,
      roundRank: meta.rank,
      roundSize: meta.roundSize,
      sideRank,
      existingCode: String(match.id || "").trim(),
    });
  };

  (bracket.leftBracket || []).forEach((round, roundIdx) => {
    (round || []).forEach((m, matchIdx) => addMatch(m, "left", roundIdx, matchIdx));
  });
  (bracket.rightBracket || []).forEach((round, roundIdx) => {
    (round || []).forEach((m, matchIdx) => addMatch(m, "right", roundIdx, matchIdx));
  });
  if (bracket.finalMatch) {
    addMatch(bracket.finalMatch, "final", 0, 0);
  }

  // Sort by round rank, then side rank, then indices
  return matchesList.sort((a, b) => {
    if (a.roundRank !== b.roundRank) return a.roundRank - b.roundRank;
    if (a.sideRank !== b.sideRank) return a.sideRank - b.sideRank;
    if (a.roundIndex !== b.roundIndex) return a.roundIndex - b.roundIndex;
    return a.matchIndex - b.matchIndex;
  });
}

export interface CategoryMeta {
  key: string;
  participantCount: number;
  matchCount: number;
  isTeam: boolean;
  globalOrder?: number;
  assignedCourt?: number;
}

export function getSmartScheduleCategoryMetas(keys: string[], brackets: Record<string, Bracket>): CategoryMeta[] {
  return keys
    .map((key) => {
      const b = brackets[key];
      if (!b) return null;
      const matches = collectScheduleMatchesForBracket(key, b);
      return {
        key,
        participantCount: getBracketParticipantCount(b),
        matchCount: matches.length,
        isTeam: isTeamCompetitionLabel(key),
      };
    })
    .filter((meta): meta is CategoryMeta => meta !== null)
    .sort((a, b) => {
      if (b.participantCount !== a.participantCount) return b.participantCount - a.participantCount;
      if (b.matchCount !== a.matchCount) return b.matchCount - a.matchCount;
      return compareCompetitionLabels(a.key, b.key);
    });
}

// Option B Balanced courts
export function assignCategoriesToCourts(categoryMetas: CategoryMeta[], courts: number[]): Record<string, number> {
  const result: Record<string, number> = {};
  const activeCourts = courts.slice().sort((a, b) => a - b);
  if (!activeCourts.length) return result;

  const courtLoads = activeCourts.map((c) => ({
    sourceCourt: c,
    load: 0,
    metas: [] as CategoryMeta[],
  }));

  categoryMetas.forEach((meta, idx) => {
    meta.globalOrder = idx;
    const matchCount = Math.max(1, meta.matchCount || 1);
    // Find court with lowest current load
    const target = courtLoads.slice().sort((a, b) => a.load - b.load || a.sourceCourt - b.sourceCourt)[0];
    target.metas.push(meta);
    target.load += matchCount;
  });

  // Re-map to balance court labels
  const sortedLoads = courtLoads.slice().sort((a, b) => b.load - a.load || a.sourceCourt - b.sourceCourt);
  const sortedCourts = activeCourts.slice().sort((a, b) => a - b);

  sortedLoads.forEach((load, idx) => {
    const finalCourtNum = sortedCourts[idx] || load.sourceCourt;
    load.metas.forEach((meta) => {
      result[meta.key] = finalCourtNum;
      meta.assignedCourt = finalCourtNum;
    });
  });

  return result;
}

export function getPlayerLabel(participant: Participant | null, fallback: string = ""): string {
  if (!participant) return fallback;
  const name = (participant.name || "").trim();
  const unit = (participant.unit || "").trim();
  return unit ? `${name} (${unit})` : name;
}

export function getMatchDisplayString(match: MatchNode, p1Fallback: string = "", p2Fallback: string = ""): string {
  const l1 = getPlayerLabel(match.p1, p1Fallback ? `Thắng trận ${p1Fallback}` : "Chờ xác định");
  const l2 = getPlayerLabel(match.p2, p2Fallback ? `Thắng trận ${p2Fallback}` : "Chờ xác định");
  return `${l1}  vs  ${l2}`;
}

export interface RestAwareOutput {
  ordered: UnscheduledMatchNode[];
  warnings: {
    category: string;
    roundName: string;
    gap: number;
    required: number;
    shortfall: number;
    technicalBreakMinutes: number;
  }[];
}

export function buildRestAwareCourtSequence(nodes: UnscheduledMatchNode[]): RestAwareOutput {
  const roundMap = new Map<number, UnscheduledMatchNode[]>();
  nodes.forEach((n) => {
    const rank = getRoundRank(n.roundName) || 99;
    if (!roundMap.has(rank)) {
      roundMap.set(rank, []);
    }
    roundMap.get(rank)!.push(n);
  });

  const orderedList: UnscheduledMatchNode[] = [];
  const lastIndexMap = new Map<string, number>(); // category -> index in orderedList
  const lastRoundRankMap = new Map<string, number>(); // category -> roundRank
  const warnings: RestAwareOutput["warnings"] = [];

  const roundRanks = Array.from(roundMap.keys()).sort((a, b) => a - b);

  for (const rank of roundRanks) {
    const roundNodes = roundMap.get(rank) || [];
    const catQueues = new Map<string, UnscheduledMatchNode[]>();

    // group nodes in this round by category
    roundNodes
      .sort((a, b) => {
        if (a.categoryOrder !== b.categoryOrder) return (a.categoryOrder || 0) - (b.categoryOrder || 0);
        if (a.sideRank !== b.sideRank) return a.sideRank - b.sideRank;
        return a.matchIndex - b.matchIndex;
      })
      .forEach((n) => {
        if (!catQueues.has(n.category)) {
          catQueues.set(n.category, []);
        }
        catQueues.get(n.category)!.push(n);
      });

    while (Array.from(catQueues.values()).some((q) => q.length > 0)) {
      const currentLen = orderedList.length;

      // evaluate candidate categories
      const candidates = Array.from(catQueues.entries())
        .filter(([, queue]) => queue.length > 0)
        .map(([category, queue]) => {
          const firstNode = queue[0];
          const lastIndex = lastIndexMap.has(category) ? lastIndexMap.get(category)! : -99999;
          const lastRoundRank = lastRoundRankMap.get(category);

          const currentGap = currentLen - lastIndex - 1;
          const minRequiredGap = lastRoundRank !== undefined && lastRoundRank < rank ? getMinimumRestMatches(firstNode.category) : 0;
          const eligible = currentGap >= minRequiredGap;
          const isTeam = isTeamCompetitionLabel(category) ? 1 : 0;

          return {
            category,
            node: firstNode,
            queue,
            currentGap,
            minRequiredGap,
            eligible,
            isTeamPriority: isTeam,
          };
        });

      const eligibleCandidates = candidates.filter((c) => c.eligible);
      const selectedCollection = eligibleCandidates.length ? eligibleCandidates : candidates;

      // sort to prioritize rest gap, team category, gap size, then global category order
      selectedCollection.sort((a, b) => {
        if (b.minRequiredGap !== a.minRequiredGap) return b.minRequiredGap - a.minRequiredGap;
        if (b.isTeamPriority !== a.isTeamPriority) return b.isTeamPriority - a.isTeamPriority;
        if (b.currentGap !== a.currentGap) return b.currentGap - a.currentGap;
        return (a.node.categoryOrder || 0) - (b.node.categoryOrder || 0);
      });

      const chosen = selectedCollection[0];
      const itemsInQueue = catQueues.get(chosen.category)!;

      // Take all items currently eligible or just splice the first
      const itemToMove = itemsInQueue.splice(0, 1)[0];

      // Re-evaluate rest gap metrics
      const actualLen = orderedList.length;
      const lastIdx = lastIndexMap.has(itemToMove.category) ? lastIndexMap.get(itemToMove.category)! : -99999;
      const lastRk = lastRoundRankMap.get(itemToMove.category);

      const actualGap = actualLen - lastIdx - 1;
      const reqGap = lastRk !== undefined && lastRk < rank ? getMinimumRestMatches(itemToMove.category) : 0;
      const shortfall = Math.max(0, reqGap - actualGap);
      const breakMinutes = shortfall > 0 ? (isTeamCompetitionLabel(itemToMove.category) ? 15 : getCompetitionKey(itemToMove.category).includes("quyen") ? 5 : 10) : 0;

      if (shortfall > 0) {
        warnings.push({
          category: itemToMove.category,
          roundName: itemToMove.roundName,
          gap: actualGap,
          required: reqGap,
          shortfall,
          technicalBreakMinutes: breakMinutes,
        });
      }

      orderedList.push(itemToMove);
      lastIndexMap.set(itemToMove.category, orderedList.length - 1);
      lastRoundRankMap.set(itemToMove.category, rank);
    }
  }

  return {
    ordered: orderedList,
    warnings,
  };
}
