import { Participant, MatchNode, Bracket } from "../types";

export function getNextPowerOf2(n: number): number {
  return n <= 2 ? 2 : Math.pow(2, Math.ceil(Math.log2(n)));
}

export function getSeedingMap(size: number): number[] {
  if (size <= 1) return [0];
  let t = [0, 1];
  for (let n = 4; n <= size; n *= 2) {
    const nextArr: number[] = [];
    for (let i = 0; i < t.length; i++) {
      if (i % 2 === 0) {
        nextArr.push(t[i]);
        nextArr.push(n - 1 - t[i]);
      } else {
        nextArr.push(n - 1 - t[i]);
        nextArr.push(t[i]);
      }
    }
    t = nextArr;
  }
  return t;
}

export function generateRounds(initialPoints: MatchNode[]): MatchNode[][] {
  const rounds = [initialPoints];
  const numSteps = Math.log2(initialPoints.length);
  for (let step = 1; step <= numSteps; step++) {
    const prevRound = rounds[step - 1];
    const currentRound: MatchNode[] = [];
    for (let i = 0; i < prevRound.length; i += 2) {
      currentRound.push({
        id: "",
        p1: prevRound[i].winner || null,
        p2: prevRound[i + 1] ? prevRound[i + 1].winner || null : null,
        winner: null,
      });
    }
    rounds.push(currentRound);
  }
  return rounds;
}

export function walkBracketMatches(
  bracket: Bracket,
  callback: (match: MatchNode, side: "left" | "right" | "final", roundIndex: number, matchIndex: number) => void
): void {
  if (!bracket) return;
  (bracket.leftBracket || []).forEach((round, roundIdx) => {
    (round || []).forEach((match, matchIdx) => {
      if (match) callback(match, "left", roundIdx, matchIdx);
    });
  });
  (bracket.rightBracket || []).forEach((round, roundIdx) => {
    (round || []).forEach((match, matchIdx) => {
      if (match) callback(match, "right", roundIdx, matchIdx);
    });
  });
  if (bracket.finalMatch) {
    callback(bracket.finalMatch, "final", 0, 0);
  }
}

export function clearBracketMatchCodes(bracket: Bracket): Bracket {
  const cloned = JSON.parse(JSON.stringify(bracket)) as Bracket;
  walkBracketMatches(cloned, (match) => {
    match.id = "";
  });
  return cloned;
}

export function getRoundName(count: number): string {
  if (count === 32) return "Vòng 1/128";
  if (count === 16) return "Vòng 1/64";
  if (count === 8) return "Vòng 1/32";
  if (count === 4) return "Vòng 1/16";
  if (count === 2) return "Tứ kết";
  if (count === 1) return "Bán kết";
  return "Vòng loại";
}

export function isAutoByeMatch(match: MatchNode, side: string, roundIdx: number): boolean {
  if (!match || side === "final") return false;
  const hasP1 = !!match.p1;
  const hasP2 = !!match.p2;
  return roundIdx === 0 && !(hasP1 && hasP2);
}
