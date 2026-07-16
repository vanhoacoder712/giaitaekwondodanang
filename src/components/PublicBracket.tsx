import React, { useState, useEffect } from "react";
import { Bracket, Match, MatchNode, Participant } from "../types";
import { 
  getRoundName, 
  isAutoByeMatch 
} from "../utils/bracketGenerator";
import { 
  compareCompetitionLabels,
  getCompetitionLabel
} from "../utils/vietnamese";
import { Award, Trophy, Medal, MapPin, Printer, Edit2, Check, X, Users, User } from "lucide-react";

interface PublicBracketProps {
  brackets: Record<string, Bracket>;
  setBrackets?: React.Dispatch<React.SetStateAction<Record<string, Bracket>>>;
  athletes?: any[];
  setAthletes?: any;
  matches: Match[];
  selectedCategory: string;
  setSelectedCategory: (catName: string) => void;
  tournamentName: string;
  tournamentDate: string;
  tournamentLogo?: string;
  isLoggedIn: boolean;
  currentUserRole: string;
  onSetNodeWinner: (side: "left" | "right", roundIdx: number, matchIdx: number, playerNum: 1 | 2) => void;
  onSetFinalWinner: (playerNum: 1 | 2) => void;
  onUpdateNodeCode: (side: "left" | "right" | "final", roundIdx: number, matchIdx: number, code: string) => void;
  onTriggerToast?: (msg: string, type: "success" | "error" | "info") => void;
}

export default function PublicBracket({
  brackets,
  setBrackets,
  athletes = [],
  setAthletes,
  matches,
  selectedCategory,
  setSelectedCategory,
  tournamentName,
  tournamentDate,
  tournamentLogo,
  isLoggedIn,
  currentUserRole,
  onSetNodeWinner,
  onSetFinalWinner,
  onUpdateNodeCode,
  onTriggerToast,
}: PublicBracketProps) {
  const [bracketTheme, setBracketTheme] = useState<"light" | "dark">("dark");
  const [bracketScale, setBracketScale] = useState<number>(0.75);
  const [bracketFilter, setBracketFilter] = useState<"all" | "u12" | "u15" | "u18" | "quyen">("all");

  const bracketKeys = Object.keys(brackets).sort(compareCompetitionLabels);

  const filteredBracketKeys = bracketKeys.filter((k) => {
    if (bracketFilter === "all") return true;
    const norm = k.toLowerCase();
    if (bracketFilter === "u12") {
      return norm.includes("cá nhân") && norm.includes("u12");
    }
    if (bracketFilter === "u15") {
      return norm.includes("cá nhân") && norm.includes("u15");
    }
    if (bracketFilter === "u18") {
      return norm.includes("cá nhân") && norm.includes("u18");
    }
    if (bracketFilter === "quyen") {
      return norm.includes("quyen") || norm.includes("quyền") || norm.includes("poomsae");
    }
    return true;
  });

  const activeBracket = selectedCategory ? brackets[selectedCategory] : null;

  const canWrite = isLoggedIn && (currentUserRole === "admin" || currentUserRole?.startsWith("secretary"));

  // Inline editing states for corrections next to brackets display
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [editingUnit, setEditingUnit] = useState("");

  // Manual athlete arrangement states
  const [isManualArrMode, setIsManualArrMode] = useState<boolean>(false);
  const [manualAssignTarget, setManualAssignTarget] = useState<{
    side: "left" | "right" | "final";
    roundIdx: number;
    matchIdx: number;
    playerNum: 1 | 2;
  } | null>(null);
  const [athleteSearchQuery, setAthleteSearchQuery] = useState("");
  const [athleteFilterTab, setAthleteFilterTab] = useState<"category" | "all">("category");

  const handleNodeSlotClick = (side: "left" | "right" | "final", roundIdx: number, matchIdx: number, playerNum: 1 | 2) => {
    if (isManualArrMode) {
      setManualAssignTarget({ side, roundIdx, matchIdx, playerNum });
    } else {
      if (side === "final") {
        onSetFinalWinner(playerNum);
      } else {
        onSetNodeWinner(side, roundIdx, matchIdx, playerNum);
      }
    }
  };

  const handleApplyManualAssignment = (athlete: any | null) => {
    if (!manualAssignTarget || !activeBracket || !setBrackets) return;

    const { side, roundIdx, matchIdx, playerNum } = manualAssignTarget;
    const cloned = JSON.parse(JSON.stringify(activeBracket)) as Bracket;

    let p: Participant | null = null;
    if (athlete) {
      const parentCatLabel = getCompetitionLabel(athlete.cat, athlete.age);
      p = {
        id: athlete.id,
        name: athlete.name,
        unit: athlete.team || athlete.unit || "",
        category: parentCatLabel,
        categoryKey: parentCatLabel,
      };
    }

    if (side === "left") {
      const node = cloned.leftBracket?.[roundIdx]?.[matchIdx];
      if (node) {
        if (playerNum === 1) node.p1 = p;
        else node.p2 = p;
      }
    } else if (side === "right") {
      const node = cloned.rightBracket?.[roundIdx]?.[matchIdx];
      if (node) {
        if (playerNum === 1) node.p1 = p;
        else node.p2 = p;
      }
    } else if (side === "final") {
      const node = cloned.finalMatch;
      if (node) {
        if (playerNum === 1) node.p1 = p;
        else node.p2 = p;
      }
    }

    setBrackets({
      ...brackets,
      [selectedCategory]: cloned
    });

    if (onTriggerToast) {
      onTriggerToast(`Đã xếp ${athlete ? athlete.name : "Trống"} vào nhánh lựa chọn!`, "success");
    }

    setManualAssignTarget(null);
    setAthleteSearchQuery("");
  };

  const startEditing = (ath: any, e: any) => {
    e.stopPropagation();
    setEditingId(ath.id);
    setEditingName(ath.name);
    setEditingUnit(ath.team || ath.unit || "");
  };

  const cancelEditing = (e: any) => {
    e.stopPropagation();
    setEditingId(null);
  };

  const saveEditing = (athleteId: string, e: any) => {
    e.stopPropagation();
    if (!editingName.trim() || !editingUnit.trim()) {
      return;
    }

    if (setAthletes) {
      setAthletes((prev: any[]) => prev.map(ath => {
        if (ath.id === athleteId) {
          return { ...ath, name: editingName.trim(), team: editingUnit.trim() };
        }
        return ath;
      }));
    }

    if (setBrackets) {
      setBrackets((prevBrackets: any) => {
        const updated = { ...prevBrackets };
        Object.keys(updated).forEach(catKey => {
          const b = updated[catKey];
          if (!b) return;
          const bCloned = JSON.parse(JSON.stringify(b)) as Bracket;
          
          const updateParticipant = (p: Participant | null) => {
            if (p && p.id === athleteId) {
              p.name = editingName.trim();
              p.unit = editingUnit.trim();
            }
          };

          (bCloned.leftBracket || []).forEach((round: any[]) => {
            round.forEach((match: any) => {
              updateParticipant(match.p1);
              updateParticipant(match.p2);
              updateParticipant(match.winner);
            });
          });

          (bCloned.rightBracket || []).forEach((round: any[]) => {
            round.forEach((match: any) => {
              updateParticipant(match.p1);
              updateParticipant(match.p2);
              updateParticipant(match.winner);
            });
          });

          if (bCloned.finalMatch) {
            updateParticipant(bCloned.finalMatch.p1);
            updateParticipant(bCloned.finalMatch.p2);
            updateParticipant(bCloned.finalMatch.winner);
          }

          updated[catKey] = bCloned;
        });
        return updated;
      });
    }

    setEditingId(null);
  };

  // Format contestant label
  const formatPlayerLabel = (p: Participant | null) => {
    if (!p) return <span className="text-slate-400 italic font-mono text-[10px] block py-1">Trống</span>;
    return (
      <div className="flex flex-col justify-center select-none">
        <div className="flex items-center gap-1.5">
          {p.isSeed && (
            <span className="text-[9px] font-black text-white bg-red-600 px-1 rounded flex items-center justify-center shrink-0">
              #{p.seedNum}
            </span>
          )}
          <span className="font-extrabold text-sm tracking-wide uppercase truncate max-w-[130px]" title={p.name}>
            {p.name}
          </span>
        </div>
        <span className="text-[10px] text-slate-500 font-semibold block">{p.unit}</span>
      </div>
    );
  };

  // Helper to find live scorecard score of a bracket match-node
  const getLiveNodeDetails = (id: string) => {
    if (!id) return null;
    const cleanId = id.trim();
    return matches.find((m) => m.code === cleanId);
  };

  // Helper to get Poomsae groups
  const getPoomsaeGroups = (b: Bracket, catLabel: string) => {
    const N = parseInt(b.count, 10) || 0;
    const maxInGroup = 4;
    const G = Math.ceil(N / maxInGroup);
    if (G <= 0) return [];

    const leftMatchesCount = b.leftBracket?.[0]?.length || 0;
    const groups: {
      index: number;
      label: string;
      match1: MatchNode | null;
      match2: MatchNode | null;
      matchFinal: MatchNode | null;
      side: "left" | "right" | "final";
      m1Idx: number;
      m2Idx: number;
      mfIdx: number;
      m1Side: "left" | "right";
      m2Side: "left" | "right";
      mfSide: "left" | "right" | "final";
    }[] = [];

    for (let g = 0; g < G; g++) {
      if (G === 1) {
        groups.push({
          index: g,
          label: `Bảng ${g + 1}`,
          match1: b.leftBracket?.[0]?.[0] || null,
          match2: b.rightBracket?.[0]?.[0] || null,
          matchFinal: b.finalMatch || null,
          side: "final",
          m1Idx: 0,
          m2Idx: 0,
          mfIdx: 0,
          m1Side: "left",
          m2Side: "right",
          mfSide: "final",
        });
      } else {
        if (g * 2 < leftMatchesCount) {
          groups.push({
            index: g,
            label: `Bảng ${String.fromCharCode(65 + g)}`,
            match1: b.leftBracket?.[0]?.[g * 2] || null,
            match2: b.leftBracket?.[0]?.[g * 2 + 1] || null,
            matchFinal: b.leftBracket?.[1]?.[g] || null,
            side: "left",
            m1Idx: g * 2,
            m2Idx: g * 2 + 1,
            mfIdx: g,
            m1Side: "left",
            m2Side: "left",
            mfSide: "left",
          });
        } else {
          const relativeG = g - Math.ceil(leftMatchesCount / 2);
          groups.push({
            index: g,
            label: `Bảng ${String.fromCharCode(65 + g)}`,
            match1: b.rightBracket?.[0]?.[relativeG * 2] || null,
            match2: b.rightBracket?.[0]?.[relativeG * 2 + 1] || null,
            matchFinal: b.rightBracket?.[1]?.[relativeG] || null,
            side: "right",
            m1Idx: relativeG * 2,
            m2Idx: relativeG * 2 + 1,
            mfIdx: relativeG,
            m1Side: "right",
            m2Side: "right",
            mfSide: "right",
          });
        }
      }
    }
    return groups;
  };

  // Medalists aggregator
  const getBracketMedalists = (b: Bracket, catLabel?: string) => {
    const isQ = catLabel ? (
      (catLabel.toLowerCase().includes("quyen") || 
       catLabel.toLowerCase().includes("quyền") || 
       catLabel.toLowerCase().includes("poomsae")) &&
      !(catLabel.toLowerCase().includes("ca nhan") ||
        catLabel.toLowerCase().includes("canhan") ||
        catLabel.toLowerCase().includes("cá nhân") ||
        catLabel.toLowerCase().includes("ca nhan"))
    ) : false;

    if (isQ) {
      const gps = getPoomsaeGroups(b, catLabel || "");
      const poomsaeMedalists: { gold: Participant | null, silver: Participant | null, bronzes: Participant[] }[] = [];
      
      gps.forEach((g) => {
        if (g.matchFinal && g.matchFinal.winner) {
          const gold = g.matchFinal.winner;
          const silver = g.matchFinal.p1?.id === gold.id ? g.matchFinal.p2 : g.matchFinal.p1;
          
          const bronzes: Participant[] = [];
          if (g.match1 && g.match1.winner) {
            const loser1 = g.match1.winner.id === g.match1.p1?.id ? g.match1.p2 : g.match1.p1;
            if (loser1) bronzes.push(loser1);
          }
          if (g.match2 && g.match2.winner) {
            const loser2 = g.match2.winner.id === g.match2.p1?.id ? g.match2.p2 : g.match2.p1;
            if (loser2) bronzes.push(loser2);
          }

          poomsaeMedalists.push({
            gold,
            silver,
            bronzes: bronzes.filter(br => br.id !== gold.id && br.id !== silver?.id)
          });
        }
      });

      return {
        isPoomsae: true,
        poomsaeMedalists,
        gold: null,
        silver: null,
        bronzes: []
      };
    }

    const final = b.finalMatch;
    if (!final || !final.winner) return null;

    const gold = final.winner;
    const silver = final.p1?.id === gold.id ? final.p2 : final.p1;

    // Semi losers (bronzes)
    const bronzes: Participant[] = [];
    const collectSemiLoser = (rounds: MatchNode[][]) => {
      if (!rounds || rounds.length === 0) return;
      const lastRound = rounds[rounds.length - 1];
      if (lastRound && lastRound[0] && lastRound[0].winner) {
        const match = lastRound[0];
        const loser = match.winner?.id === match.p1?.id ? match.p2 : match.p1;
        if (loser) bronzes.push(loser);
      }
    };

    collectSemiLoser(b.leftBracket);
    collectSemiLoser(b.rightBracket);

    return {
      isPoomsae: false,
      gold,
      silver,
      bronzes: bronzes.filter((br) => br.id !== gold.id && br.id !== silver?.id),
    };
  };

  // 🏆 CALC MEDAL STANDINGS BOARD FOR ALL DELEGATIONS
  const medalStandings = (() => {
    const tally: Record<string, { team: string; gold: number; silver: number; bronze: number; total: number }> = {};

    const getTallyRecord = (team: string) => {
      const cleanTeam = team.trim();
      const key = cleanTeam.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (!tally[key]) {
        tally[key] = { team: cleanTeam, gold: 0, silver: 0, bronze: 0, total: 0 };
      }
      return tally[key];
    };

    Object.entries(brackets).forEach(([catKey, b]) => {
      const medals = getBracketMedalists(b, catKey);
      if (medals) {
        if (medals.isPoomsae) {
          medals.poomsaeMedalists.forEach((pm) => {
            if (pm.gold) {
              const rec = getTallyRecord(pm.gold.unit);
              rec.gold++;
              rec.total++;
            }
            if (pm.silver) {
              const rec = getTallyRecord(pm.silver.unit);
              rec.silver++;
              rec.total++;
            }
            pm.bronzes.forEach((br) => {
              const rec = getTallyRecord(br.unit);
              rec.bronze++;
              rec.total++;
            });
          });
        } else {
          if (medals.gold) {
            const rec = getTallyRecord(medals.gold.unit);
            rec.gold++;
            rec.total++;
          }
          if (medals.silver) {
            const rec = getTallyRecord(medals.silver.unit);
            rec.silver++;
            rec.total++;
          }
          medals.bronzes.forEach((br) => {
            const rec = getTallyRecord(br.unit);
            rec.bronze++;
            rec.total++;
          });
        }
      }
    });

    return Object.values(tally).sort(
      (a, b) => b.gold - a.gold || b.silver - a.silver || b.bronze - a.bronze || b.total - a.total || a.team.localeCompare(b.team, "vi")
    );
  })();

  // Aggregated general stats
  const aggregateStats = (() => {
    const uniqueTeams = new Set<string>();
    const uniqueCats = new Set<string>();
    let maleCount = 0;
    let femaleCount = 0;

    // We can gather VĐVs from brackets or directly from athletes if passed
    Object.entries(brackets).forEach(([catName, b]) => {
      uniqueCats.add(catName);
      const gatherData = (p: Participant | null) => {
        if (p) {
          uniqueTeams.add(p.unit);
          const key = p.category.toLowerCase();
          if (key.includes("nam")) maleCount++;
          else if (key.includes("nữ") || key.includes("nu")) femaleCount++;
        }
      };

      (b.leftBracket || []).forEach((r) => r.forEach((n) => { gatherData(n.p1); gatherData(n.p2); }));
      (b.rightBracket || []).forEach((r) => r.forEach((n) => { gatherData(n.p1); gatherData(n.p2); }));
      if (b.finalMatch) {
         gatherData(b.finalMatch.p1);
         gatherData(b.finalMatch.p2);
      }
    });

    return {
      delegations: uniqueTeams.size,
      cats: uniqueCats.size,
      males: maleCount,
      females: femaleCount,
    };
  })();

  return (
    <div className="space-y-6 w-full">
      {/* 1. SELECTOR */}
      <div className="bg-slate-900/40 p-4 rounded-xl border border-slate-800 text-center space-y-3 shadow-md">
        <label className="text-xs text-amber-400 font-bold block uppercase tracking-wide">
          CHỌN HẠNG CÂN ĐỂ XEM SƠ ĐỒ NHÁNH:
        </label>
        <div className="flex flex-wrap gap-1 justify-center max-w-lg mx-auto pb-1.5">
          {[
            { id: "all", label: "Tất cả", color: "amber" },
            { id: "u12", label: "Cá nhân U12", color: "blue" },
            { id: "u15", label: "Cá nhân U15", color: "blue" },
            { id: "u18", label: "Cá nhân U18", color: "blue" },
            { id: "quyen", label: "Quyền", color: "purple" },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setBracketFilter(btn.id as any)}
              className={`text-[9px] font-black uppercase p-1.5 px-2.5 rounded-lg transition border cursor-pointer ${
                bracketFilter === btn.id
                  ? btn.color === "amber"
                    ? "bg-amber-500 text-slate-950 border-amber-500 font-extrabold"
                    : btn.color === "purple"
                    ? "bg-purple-600 text-white border-purple-500 font-extrabold"
                    : "bg-blue-600 text-white border-blue-500 font-extrabold"
                  : "bg-slate-950 text-slate-400 border-slate-800/80 hover:bg-slate-900"
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2 justify-center max-w-lg mx-auto">
          <select
            className="flex-1 bg-slate-950 border border-slate-700 text-white p-3 rounded-lg outline-none font-bold text-xs uppercase cursor-pointer focus:border-amber-400 shadow-md"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
          >
            <option value="">-- Chọn Hạng cân/Nội dung --</option>
            {filteredBracketKeys.map((k) => {
              const b = brackets[k];
              const isCompleted = b.finalMatch?.winner;
              return (
                <option key={k} value={k}>
                  {k} ({b.count} VĐV) {isCompleted ? "★ [XÓNG]" : ""}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* 2. SUMMARY DASHBOARD PANEL (Renders underneath selector) */}
      {!selectedCategory && (
        <div className="border border-slate-800/80 bg-slate-950/60 p-5 rounded-2xl space-y-6 shadow-xl relative backdrop-blur-md">
          <div className="flex justify-between items-center gap-3 border-b border-slate-800 pb-3 flex-wrap">
            <h3 className="font-display text-lg font-bold text-amber-400 tracking-wider uppercase flex items-center gap-2">
              <Trophy size={16} /> Tổng hợp thông tin giải Taekwondo
            </h3>
            <span className="text-[10px] text-slate-500 font-bold">Nguồn: Sơ đồ đã công bố ({Object.keys(brackets).length} nội dung)</span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-slate-950/80 p-3 rounded-xl border border-slate-800 text-center shadow-lg">
              <span className="block text-2xl font-bold font-display text-yellow-500">{aggregateStats.delegations}</span>
              <span className="text-[10px] text-slate-500 tracking-wider font-extrabold uppercase">Đoàn CLB</span>
            </div>
            <div className="bg-slate-950/80 p-3 rounded-xl border border-slate-800 text-center shadow-lg">
              <span className="block text-2xl font-bold font-display text-blue-400">{aggregateStats.males}</span>
              <span className="text-[10px] text-slate-500 tracking-wider font-extrabold uppercase">VĐV Nam</span>
            </div>
            <div className="bg-slate-950/80 p-3 rounded-xl border border-slate-800 text-center shadow-lg">
              <span className="block text-2xl font-bold font-display text-rose-400">{aggregateStats.females}</span>
              <span className="text-[10px] text-slate-500 tracking-wider font-extrabold uppercase">VĐV Nữ</span>
            </div>
            <div className="bg-slate-950/80 p-3 rounded-xl border border-slate-800 text-center shadow-lg">
              <span className="block text-2xl font-bold font-display text-emerald-400">{aggregateStats.cats}</span>
              <span className="text-[10px] text-slate-500 tracking-wider font-extrabold uppercase">Hạng đấu</span>
            </div>
          </div>

          {/* Medal Standings Table */}
          <div className="border border-slate-800 bg-slate-950/40 rounded-xl overflow-hidden shadow-inner">
            <div className="bg-slate-900/60 p-3.5 border-b border-slate-800 flex justify-between items-center flex-wrap gap-2 text-xs">
              <strong className="text-yellow-400 uppercase tracking-widest flex items-center gap-1">
                <Award size={14} /> Bảng Tổng Sắp Thành Tích Huy Chương
              </strong>
              <span className="text-[10px] text-slate-400 font-semibold italic">Tự kết toán từ các sơ đồ đã hoàn tất</span>
            </div>

            {medalStandings.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-xs italic">
                Chưa có kết quả sơ đồ chung cuộc nào được công bố để lập huy chương.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-center border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-950 text-slate-500">
                      <th className="p-3 border-b border-slate-800">Hạng</th>
                      <th className="p-3 text-left border-b border-slate-800">Đơn vị / CLB</th>
                      <th className="p-3 border-b border-slate-800">🥇 Vàng</th>
                      <th className="p-3 border-b border-slate-800">🥈 Bạc</th>
                      <th className="p-3 border-b border-slate-800">🥉 Đồng</th>
                      <th className="p-3 border-b border-slate-800 font-bold text-white">Tổng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {medalStandings.map((row, idx) => (
                      <tr key={idx} className="border-b border-slate-900/60 hover:bg-slate-900/30 font-semibold text-slate-300">
                        <td className="p-3 font-mono font-bold">{idx + 1}</td>
                        <td className="p-3 text-left text-white font-extrabold uppercase font-display tracking-wide">{row.team}</td>
                        <td className="p-3 text-yellow-400 font-black text-sm">{row.gold}</td>
                        <td className="p-3 text-slate-400">{row.silver}</td>
                        <td className="p-3 text-amber-600">{row.bronze}</td>
                        <td className="p-3 font-black text-amber-400 text-sm bg-slate-950/20">{row.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. HARDCOPY BRACKET DRAW SECTION */}
      {activeBracket && (
        <div className="w-full mt-2">
          {/* Controls: Zoom slider & Theme toggles */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/40 p-3 rounded-xl border border-slate-800 mb-4 text-xs font-semibold">
            <div className="flex items-center gap-2">
              <span className="text-amber-400 font-bold flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                ⚙️ Tùy chỉnh hiển thị sơ đồ:
              </span>
            </div>
            
            <div className="flex flex-wrap items-center gap-4">
              {/* Zoom control slider */}
              <div className="flex items-center gap-2 bg-slate-950/60 p-1.5 px-3 rounded-lg border border-slate-800/80 font-sans">
                <span className="text-slate-300 font-bold min-w-[124px] text-[11px] text-left">
                  Kích cỡ sơ đồ: <span className="text-amber-400 font-extrabold">{Math.round(bracketScale * 100)}%</span>
                </span>
                <button
                  type="button"
                  onClick={() => setBracketScale(prev => Math.max(0.4, Number((prev - 0.05).toFixed(2))))}
                  className="p-1 px-2.5 rounded bg-slate-800 hover:bg-slate-700 text-white font-black cursor-pointer transition select-none text-[11px]"
                  title="Thu nhỏ"
                >
                  -
                </button>
                <input 
                  type="range" 
                  min="0.4" 
                  max="1.2" 
                  step="0.05" 
                  value={bracketScale} 
                  onChange={(e) => setBracketScale(parseFloat(e.target.value))}
                  className="w-24 accent-amber-500 cursor-pointer h-1 bg-slate-900 rounded-lg appearance-none"
                />
                <button
                  type="button"
                  onClick={() => setBracketScale(prev => Math.min(1.2, Number((prev + 0.05).toFixed(2))))}
                  className="p-1 px-2.5 rounded bg-slate-800 hover:bg-slate-700 text-white font-black cursor-pointer transition select-none text-[11px]"
                  title="Phóng to"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => setBracketScale(0.75)}
                  className="p-1 px-2 rounded bg-slate-900 hover:bg-slate-800 text-[10px] text-slate-400 cursor-pointer transition"
                  title="Mặc định"
                >
                  Mặc định
                </button>
              </div>

              {/* Theme toggle within bracket */}
              <div className="flex items-center gap-1 bg-slate-950/60 p-1 rounded-lg border border-slate-800/80 font-sans">
                <button
                  type="button"
                  onClick={() => setBracketTheme("dark")}
                  className={`px-3 py-1 rounded text-[11px] font-bold transition cursor-pointer ${bracketTheme === "dark" ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-white"}`}
                >
                  Tối (Dark)
                </button>
                <button
                  type="button"
                  onClick={() => setBracketTheme("light")}
                  className={`px-3 py-1 rounded text-[11px] font-bold transition cursor-pointer ${bracketTheme === "light" ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-white"}`}
                >
                  Sáng (Light)
                </button>
              </div>

              {/* Manual Placement Switch for Admin */}
              {canWrite && (
                <div className="flex items-center gap-2 bg-yellow-500/10 p-1.5 px-3 rounded-lg border border-yellow-500/20 font-sans">
                  <span className="text-[11px] text-yellow-400 font-extrabold flex items-center gap-1">
                    🛠️ Sắp xếp VĐV:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsManualArrMode(!isManualArrMode);
                      if (!isManualArrMode) {
                        onTriggerToast?.("Đã bật chế độ 'Xếp nhánh thủ công'. Hãy click vào một ô VĐV trên sơ đồ để bắt đầu xếp!", "info");
                      } else {
                        onTriggerToast?.("Đã tắt chế độ 'Xếp nhánh thủ công'!", "info");
                      }
                    }}
                    className={`px-3 py-1 rounded text-[11.5px] font-black uppercase transition cursor-pointer select-none ${
                      isManualArrMode
                        ? "bg-yellow-500 text-slate-950 font-black shadow-md shadow-yellow-500/20"
                        : "text-slate-400 hover:text-white bg-slate-950/60"
                    }`}
                  >
                    {isManualArrMode ? "BẬT (Click ô sơ đồ)" : "TẮT"}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="w-full overflow-hidden">
            <div className="wt-scroll-pane overflow-x-auto pb-4">
              <div
                id="printableArea"
                className="wt-bracket-container mx-auto"
                data-theme={bracketTheme}
                style={{ zoom: bracketScale }}
              >
            {/* Header Sơ đồ */}
            <div className="wt-header flex items-center justify-between gap-6 border-b border-slate-200/60 dark:border-slate-800/40 pb-4">
              <div className="flex items-center gap-3">
                {tournamentLogo && (
                  <img
                    src={tournamentLogo}
                    alt="Logo giải"
                    className="max-h-16 max-w-20 object-contain p-1 border border-slate-200/40 rounded bg-white shadow-inner shrink-0"
                  />
                )}
                <div className="text-left min-w-0">
                  <h1 className="truncate leading-tight font-black" title={tournamentName}>{tournamentName}</h1>
                  <h2 className="leading-tight text-xs text-slate-500 font-bold" title={tournamentDate}>{tournamentDate}</h2>
                </div>
              </div>

              <div className="text-center font-bold px-4 py-2 bg-slate-100 dark:bg-slate-950 rounded-full border border-slate-200/60 dark:border-slate-850 shrink-0">
                <span className="text-amber-500 font-display font-bold uppercase tracking-wider text-xs">{selectedCategory}</span>
                <span className="text-[10px] text-slate-400 font-semibold border-l border-slate-300 dark:border-slate-800 ml-2 pl-2">VĐV: {activeBracket.count}</span>
              </div>
            </div>

            {/* Tree wrapper or Poomsae Subgroups */}
            {(() => {
              const isQuyen = (selectedCategory.toLowerCase().includes("quyen") || 
                              selectedCategory.toLowerCase().includes("quyền") || 
                              selectedCategory.toLowerCase().includes("poomsae")) &&
                              !(selectedCategory.toLowerCase().includes("ca nhan") ||
                                selectedCategory.toLowerCase().includes("canhan") ||
                                selectedCategory.toLowerCase().includes("cá nhân") ||
                                selectedCategory.toLowerCase().includes("ca nhan"));

              if (isQuyen) {
                const groups = getPoomsaeGroups(activeBracket, selectedCategory);
                return (
                  <div className="space-y-8 mt-8">
                    {groups.map((g) => {
                      const gold = g.matchFinal?.winner || null;
                      const silver = g.matchFinal?.winner ? (g.matchFinal.p1?.id === g.matchFinal.winner.id ? g.matchFinal.p2 : g.matchFinal.p1) : null;
                      
                      let bronze1: Participant | null = null;
                      let bronze2: Participant | null = null;
                      if (g.match1 && g.match1.winner) {
                        bronze1 = g.match1.winner.id === g.match1.p1?.id ? g.match1.p2 : g.match1.p1;
                      }
                      if (g.match2 && g.match2.winner) {
                        bronze2 = g.match2.winner.id === g.match2.p1?.id ? g.match2.p2 : g.match2.p1;
                      }

                      const canWrite = isLoggedIn && (currentUserRole === "TTC" || currentUserRole === "Admin");

                      const renderPlayerSlotInGroup = (
                        p: Participant | null, 
                        match: MatchNode | null, 
                        slotNum: 1 | 2, 
                        matchSide: "left" | "right", 
                        isFinalMatch: boolean, 
                        g_obj: any, 
                        rIdx: number, 
                        mIdx: number
                      ) => {
                        const isWinner = match?.winner?.id === p?.id && p?.id;
                        const liveDetails = match ? getLiveNodeDetails(match.id) : null;
                        const isNodeLive = liveDetails?.status === "LIVE";
                        const isNodeDone = liveDetails?.status === "DONE";

                        return (
                          <div
                            onClick={() => {
                              if (canWrite && p) {
                                if (isFinalMatch) {
                                  if (g_obj.mfSide === "final") {
                                    onSetFinalWinner(slotNum);
                                  } else {
                                    onSetNodeWinner(g_obj.mfSide, 1, g_obj.mfIdx, slotNum);
                                  }
                                } else {
                                  onSetNodeWinner(matchSide, rIdx, mIdx, slotNum);
                                }
                              }
                            }}
                            className={`player-slot w-full relative flex items-center justify-between p-2.5 rounded-lg border transition cursor-pointer select-none font-sans ${
                              isWinner 
                                ? "bg-amber-500/10 border-amber-500 text-amber-300 font-extrabold border-l-4" 
                                : "bg-slate-900 border-slate-800 hover:bg-slate-800 text-slate-300"
                            } ${isNodeLive ? "bg-emerald-500/10" : ""}`}
                          >
                            <div className="flex flex-col text-left min-w-0">
                              <span className="truncate text-xs font-bold font-display uppercase tracking-wide">
                                {p ? p.name : <span className="text-slate-500 italic lowercase font-normal">Trống / BYE</span>}
                              </span>
                              {p && <span className="text-[10px] text-slate-500 font-semibold">{p.unit}</span>}
                            </div>
                            {isNodeDone && liveDetails && (
                              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${slotNum === 1 ? 'text-blue-400 bg-blue-500/10 border border-blue-500/20' : 'text-red-400 bg-red-500/10 border border-red-500/20'}`}>
                                {slotNum === 1 ? liveDetails.score2 : liveDetails.score1}
                              </span>
                            )}
                            {isNodeLive && (
                              <span className="absolute -left-12 top-1/2 -translate-y-1/2 text-[8px] bg-red-650 text-white font-black p-0.5 px-1 rounded animate-pulse shadow-sm">
                                LIVE
                              </span>
                            )}
                          </div>
                        );
                      };

                      return (
                        <div key={g.index} className="bg-slate-900/15 border border-slate-200/40 dark:border-slate-800/60 p-5 rounded-2xl shadow-lg space-y-5">
                          {/* Subgroup Header */}
                          <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-800 pb-2.5 flex-wrap gap-2">
                            <div className="flex items-center gap-2">
                              <Trophy size={16} className="text-amber-500" />
                              <span className="text-xs font-black text-amber-500 uppercase tracking-widest leading-none">
                                {g.label} ({selectedCategory})
                              </span>
                            </div>
                            <div className="text-[9px] text-amber-500 bg-amber-500/10 px-2.5 py-0.5 rounded border border-amber-500/20 font-black uppercase tracking-wider">
                              NỘI DUNG QUYỀN POOMSAE
                            </div>
                          </div>

                          <div className="flex flex-col lg:flex-row gap-5 items-stretch w-full justify-between">
                            {/* Interactive Bracket visual column */}
                            <div className="flex-1 shrink-0 p-4 bg-slate-100/50 dark:bg-slate-950/40 border border-slate-200/60 dark:border-slate-800/60 rounded-xl flex items-center justify-center">
                              <div className="grid grid-cols-1 md:grid-cols-[220px_40px_220px] items-center justify-center gap-3 py-2 w-full max-w-lg">
                                
                                {/* BK 1 & 2 column */}
                                <div className="space-y-4 flex flex-col justify-center h-full">
                                  {/* Match BK 1 */}
                                  {g.match1 && (
                                    <div className="space-y-1.5 p-2 bg-white/40 dark:bg-slate-900/40 rounded-lg border border-slate-200/60 dark:border-slate-800/60 relative">
                                      <div className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block mb-1 text-left">Bán kết 1</div>
                                      {renderPlayerSlotInGroup(g.match1.p1, g.match1, 1, g.m1Side, false, g, 0, g.m1Idx)}
                                      {renderPlayerSlotInGroup(g.match1.p2, g.match1, 2, g.m1Side, false, g, 0, g.m1Idx)}
                                      
                                      <div className="mt-2 flex items-center justify-between gap-2.5 pt-1.5 border-t border-slate-100 dark:border-slate-800/40 text-[10px]">
                                        <span className="text-slate-400 font-bold uppercase tracking-wide">Trận đấu:</span>
                                        <input
                                          type="text"
                                          disabled={!canWrite}
                                          value={g.match1.id || ""}
                                          onChange={(e) => onUpdateNodeCode(g.m1Side, 0, g.m1Idx, e.target.value)}
                                          className="p-1 px-2 rounded bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-white font-mono font-black text-[10px] w-20 text-center uppercase outline-none focus:border-amber-500"
                                          placeholder="Mã trận..."
                                        />
                                      </div>
                                    </div>
                                  )}

                                  {/* Match BK 2 */}
                                  {g.match2 && (
                                    <div className="space-y-1.5 p-2 bg-white/40 dark:bg-slate-900/40 rounded-lg border border-slate-200/60 dark:border-slate-800/60 relative">
                                      <div className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block mb-1 text-left">Bán kết 2</div>
                                      {renderPlayerSlotInGroup(g.match2.p1, g.match2, 1, g.m2Side, false, g, 0, g.m2Idx)}
                                      {renderPlayerSlotInGroup(g.match2.p2, g.match2, 2, g.m2Side, false, g, 0, g.m2Idx)}
                                      
                                      <div className="mt-2 flex items-center justify-between gap-2.5 pt-1.5 border-t border-slate-100 dark:border-slate-800/40 text-[10px]">
                                        <span className="text-slate-400 font-bold uppercase tracking-wide">Trận đấu:</span>
                                        <input
                                          type="text"
                                          disabled={!canWrite}
                                          value={g.match2.id || ""}
                                          onChange={(e) => onUpdateNodeCode(g.m2Side, 0, g.m2Idx, e.target.value)}
                                          className="p-1 px-2 rounded bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-white font-mono font-black text-[10px] w-20 text-center uppercase outline-none focus:border-amber-500"
                                          placeholder="Mã trận..."
                                        />
                                      </div>
                                    </div>
                                  )}
                                </div>

                                {/* SVG Bracket visual link connector */}
                                <div className="hidden md:flex items-center justify-center relative w-10 h-full">
                                  <svg className="w-full h-full min-h-[160px] absolute inset-0 text-slate-300 dark:text-slate-800 stroke-current stroke-2 fill-none overflow-visible">
                                    <path d="M 0,40 L 20,40 L 20,80" />
                                    <path d="M 0,120 L 20,120 L 20,80 L 40,80" />
                                  </svg>
                                </div>

                                {/* Final match column */}
                                <div className="flex flex-col justify-center h-full">
                                  {g.matchFinal && (
                                    <div className="space-y-1.5 p-2 bg-amber-500/[0.03] dark:bg-amber-500/[0.01] rounded-lg border border-amber-500/20 shadow-md relative">
                                      <div className="text-[10px] text-amber-500 font-extrabold uppercase tracking-widest block mb-1 justify-center flex items-center gap-1">
                                        🏆 Chung kết
                                      </div>
                                      {renderPlayerSlotInGroup(g.matchFinal.p1, g.matchFinal, 1, g.mfSide as any, true, g, g.mfSide === "final" ? 0 : 1, g.mfIdx)}
                                      {renderPlayerSlotInGroup(g.matchFinal.p2, g.matchFinal, 2, g.mfSide as any, true, g, g.mfSide === "final" ? 0 : 1, g.mfIdx)}

                                      <div className="mt-2 flex items-center justify-between gap-2.5 pt-1.5 border-t border-amber-500/10 text-[10px]">
                                        <span className="text-amber-500/80 font-bold uppercase tracking-wide">Trận đấu:</span>
                                        <input
                                          type="text"
                                          disabled={!canWrite}
                                          value={g.matchFinal.id || ""}
                                          onChange={(e) => onUpdateNodeCode(g.mfSide, g.mfSide === "final" ? 0 : 1, g.mfIdx, e.target.value)}
                                          className="p-1 px-2 rounded bg-white dark:bg-slate-950 border border-slate-350 dark:border-slate-800 text-slate-700 dark:text-white font-mono font-black text-[10px] w-20 text-center uppercase outline-none focus:border-amber-500"
                                          placeholder="Mã trận..."
                                        />
                                      </div>
                                    </div>
                                  )}
                                </div>

                              </div>
                            </div>

                            {/* Medals Placement standings card table side info */}
                            <div className="w-full lg:w-72 shrink-0 bg-slate-50 dark:bg-slate-950/20 p-4 rounded-xl border border-slate-200 dark:border-slate-850 flex flex-col justify-between space-y-3.5">
                              <div className="border-b border-slate-200 dark:border-slate-800 pb-2">
                                <strong className="text-slate-850 dark:text-slate-300 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                                  🥇 PHÂN HẠNG HUY CHƯƠNG ({g.label})
                                </strong>
                              </div>

                              <div className="space-y-2 text-xs font-semibold">
                                {/* GOLD */}
                                <div className="p-2 py-2 rounded bg-amber-500/10 dark:bg-amber-500/5 border border-amber-500/20 flex items-center justify-between gap-2">
                                  <span className="font-extrabold text-amber-500 flex items-center gap-1">🥇 Vàng</span>
                                  {gold ? (
                                    <div className="text-right min-w-0">
                                      <strong className="uppercase font-display font-black text-[11px] text-slate-800 dark:text-amber-400 block truncate">{gold.name}</strong>
                                      <span className="text-[9px] text-slate-500 uppercase font-mono block truncate">{gold.unit}</span>
                                    </div>
                                  ) : (
                                    <span className="text-slate-400 italic text-[11px]">Chưa xác định</span>
                                  )}
                                </div>

                                {/* SILVER */}
                                <div className="p-2 py-2 rounded bg-slate-500/10 dark:bg-slate-500/5 border border-slate-400/20 flex items-center justify-between gap-2">
                                  <span className="font-extrabold text-slate-600 dark:text-slate-400 flex items-center gap-1">🥈 Bạc</span>
                                  {silver ? (
                                    <div className="text-right min-w-0">
                                      <strong className="uppercase font-display font-black text-[11px] text-slate-800 dark:text-slate-300 block truncate">{silver.name}</strong>
                                      <span className="text-[9px] text-slate-500 uppercase font-mono block truncate">{silver.unit}</span>
                                    </div>
                                  ) : (
                                    <span className="text-slate-400 italic text-[11px]">Chưa xác định</span>
                                  )}
                                </div>

                                {/* BRONZE 1 */}
                                <div className="p-2 py-2 rounded bg-orange-500/10 dark:bg-orange-500/5 border border-orange-500/20 flex items-center justify-between gap-2">
                                  <span className="font-extrabold text-orange-650 dark:text-orange-500 flex items-center gap-1">🥉 Đồng (1)</span>
                                  {bronze1 ? (
                                    <div className="text-right min-w-0">
                                      <strong className="uppercase font-display font-black text-[11px] text-slate-800 dark:text-slate-300 block truncate">{bronze1.name}</strong>
                                      <span className="text-[9px] text-slate-500 uppercase font-mono block truncate">{bronze1.unit}</span>
                                    </div>
                                  ) : (
                                    <span className="text-slate-400 italic text-[11px]">Chưa xác định</span>
                                  )}
                                </div>

                                {/* BRONZE 2 */}
                                <div className="p-2 py-2 rounded bg-orange-500/10 dark:bg-orange-500/5 border border-orange-500/20 flex items-center justify-between gap-2">
                                  <span className="font-extrabold text-orange-650 dark:text-orange-500 flex items-center gap-1">🥉 Đồng (2)</span>
                                  {bronze2 ? (
                                    <div className="text-right min-w-0">
                                      <strong className="uppercase font-display font-black text-[11px] text-slate-800 dark:text-slate-300 block truncate">{bronze2.name}</strong>
                                      <span className="text-[9px] text-slate-500 uppercase font-mono block truncate">{bronze2.unit}</span>
                                    </div>
                                  ) : (
                                    <span className="text-slate-400 italic text-[11px]">Chưa xác định</span>
                                  )}
                                </div>
                              </div>
                            </div>

                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              }

              // Standard (Kyorugi / Đối kháng) Tree view
              return (
                <>
                  <div className={`bracket-wrapper mt-8 ${parseInt(activeBracket.count, 10) > 16 ? "layout-large" : ""}`}>
                    {/* LEFT SIDE BRACKET */}
                    <div className="bracket-side left">
                      {activeBracket.leftBracket?.map((round, roundIdx) => (
                        <div key={`left-r-${roundIdx}`} className="round-col">
                          <div className="round-header">{getRoundName(round.length)}</div>
                          {round.map((matchNode, matchIdx) => {
                            const isP1Winner = matchNode.winner?.id === matchNode.p1?.id;
                            const isP2Winner = matchNode.winner?.id === matchNode.p2?.id;

                            const liveDetails = getLiveNodeDetails(matchNode.id);
                            const isNodeLive = liveDetails?.status === "LIVE";
                            const isNodeDone = liveDetails?.status === "DONE";

                            return (
                              <div key={`left-m-${matchIdx}`} className="match border-0">
                                {/* Player 1 Slot */}
                                <div
                                  onClick={() => {
                                    if (canWrite) handleNodeSlotClick("left", roundIdx, matchIdx, 1);
                                  }}
                                  className={`player-slot slot-top ${isP1Winner ? "winner font-black border-l-4" : ""} ${
                                    isNodeLive ? "bg-emerald-500/10" : ""
                                  } ${isManualArrMode ? "ring-2 ring-yellow-500/60 hover:ring-yellow-400 bg-yellow-500/5 hover:bg-yellow-500/10 cursor-pointer !border-l-4 !border-yellow-500" : ""}`}
                                >
                                  {formatPlayerLabel(matchNode.p1)}
                                  {isNodeDone && liveDetails && (
                                    <span className="absolute right-2 text-[10px] font-black font-mono text-blue-500 bg-slate-950 px-1 border border-slate-800 rounded">
                                      {liveDetails.score2}
                                    </span>
                                  )}
                                </div>

                                {/* Player 2 Slot */}
                                <div
                                  onClick={() => {
                                    if (canWrite) handleNodeSlotClick("left", roundIdx, matchIdx, 2);
                                  }}
                                  className={`player-slot slot-bottom ${isP2Winner ? "winner font-black border-l-4" : ""} ${
                                    isNodeLive ? "bg-emerald-555/10" : ""
                                  } ${isManualArrMode ? "ring-2 ring-yellow-500/60 hover:ring-yellow-400 bg-yellow-500/5 hover:bg-yellow-500/10 cursor-pointer !border-l-4 !border-yellow-500" : ""}`}
                                >
                                  {formatPlayerLabel(matchNode.p2)}
                                  {isNodeDone && liveDetails && (
                                    <span className="absolute right-2 text-[10px] font-black font-mono text-red-500 bg-slate-950 px-1 border border-slate-800 rounded">
                                      {liveDetails.score1}
                                    </span>
                                  )}
                                </div>

                                {/* Match Code Entry input */}
                                <input
                                  type="text"
                                  disabled={!canWrite}
                                  className="match-num-input"
                                  value={matchNode.id || ""}
                                  onChange={(e) => onUpdateNodeCode("left", roundIdx, matchIdx, e.target.value)}
                                />

                                {isNodeLive && (
                                  <span className="absolute -left-[54px] top-[40%] text-[8px] bg-red-600 text-white font-black p-0.5 rounded animate-pulse shadow-sm leading-none tracking-tighter">
                                    LIVE
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>

                    {/* FINAL CENTER SECTION */}
                    <div className="final-center">
                      <div className="round-header" style={{ position: "absolute", top: 0, border: "none", width: "100%", background: "transparent", boxShadow: "none" }}>
                        CHUNG KẾT
                      </div>
                      <div className="final-match">
                        {activeBracket.finalMatch?.winner && <div className="champ-title">CHAMPION</div>}

                        {/* Top final slot */}
                        <div
                          onClick={() => {
                            if (canWrite) handleNodeSlotClick("final", 0, 0, 1);
                          }}
                          className={`final-slot slot-top ${
                            activeBracket.finalMatch?.winner?.id === activeBracket.finalMatch?.p1?.id ? "winner champion champion-top font-black" : ""
                          } ${isManualArrMode ? "ring-2 ring-yellow-500/60 hover:ring-yellow-400 bg-yellow-500/5 hover:bg-yellow-500/10 cursor-pointer !border-l-4 !border-yellow-500" : ""}`}
                        >
                          {formatPlayerLabel(activeBracket.finalMatch?.p1)}
                        </div>

                        <input
                          type="text"
                          disabled={!canWrite}
                          className="match-num-input"
                          style={{ position: "relative", transform: "none", margin: "5px 0", display: "block" }}
                          value={activeBracket.finalMatch?.id || ""}
                          onChange={(e) => onUpdateNodeCode("final", 0, 0, e.target.value)}
                        />

                        {/* Bottom final slot */}
                        <div
                          onClick={() => {
                            if (canWrite) handleNodeSlotClick("final", 0, 0, 2);
                          }}
                          className={`final-slot slot-bottom ${
                            activeBracket.finalMatch?.winner?.id === activeBracket.finalMatch?.p2?.id ? "winner champion champion-bottom font-black" : ""
                          } ${isManualArrMode ? "ring-2 ring-yellow-500/60 hover:ring-yellow-400 bg-yellow-500/5 hover:bg-yellow-500/10 cursor-pointer !border-l-4 !border-yellow-500" : ""}`}
                        >
                          {formatPlayerLabel(activeBracket.finalMatch?.p2)}
                        </div>
                      </div>
                    </div>

                    {/* RIGHT SIDE BRACKET */}
                    <div className="bracket-side right">
                      {activeBracket.rightBracket?.map((round, roundIdx) => (
                        <div key={`right-r-${roundIdx}`} className="round-col">
                          <div className="round-header">{getRoundName(round.length)}</div>
                          {round.map((matchNode, matchIdx) => {
                            const isP1Winner = matchNode.winner?.id === matchNode.p1?.id;
                            const isP2Winner = matchNode.winner?.id === matchNode.p2?.id;

                            const liveDetails = getLiveNodeDetails(matchNode.id);
                            const isNodeLive = liveDetails?.status === "LIVE";
                            const isNodeDone = liveDetails?.status === "DONE";

                            return (
                              <div key={`right-m-${matchIdx}`} className="match border-0">
                                {/* Player 1 Slot */}
                                <div
                                  onClick={() => {
                                    if (canWrite) handleNodeSlotClick("right", roundIdx, matchIdx, 1);
                                  }}
                                  className={`player-slot slot-top ${isP1Winner ? "winner font-black border-r-4" : ""} ${
                                    isNodeLive ? "bg-emerald-510/10" : ""
                                  } ${isManualArrMode ? "ring-2 ring-yellow-500/60 hover:ring-yellow-400 bg-yellow-500/5 hover:bg-yellow-500/10 cursor-pointer !border-r-4 !border-yellow-500" : ""}`}
                                >
                                  {formatPlayerLabel(matchNode.p1)}
                                  {isNodeDone && liveDetails && (
                                    <span className="absolute left-2 text-[10px] font-black font-mono text-blue-500 bg-slate-950 px-1 border border-slate-800 rounded">
                                      {liveDetails.score2}
                                    </span>
                                  )}
                                </div>

                                {/* Player 2 Slot */}
                                <div
                                  onClick={() => {
                                    if (canWrite) handleNodeSlotClick("right", roundIdx, matchIdx, 2);
                                  }}
                                  className={`player-slot slot-bottom ${isP2Winner ? "winner font-black border-r-4" : ""} ${
                                    isNodeLive ? "bg-emerald-520/10" : ""
                                  } ${isManualArrMode ? "ring-2 ring-yellow-500/60 hover:ring-yellow-400 bg-yellow-500/5 hover:bg-yellow-500/10 cursor-pointer !border-r-4 !border-yellow-500" : ""}`}
                                >
                                  {formatPlayerLabel(matchNode.p2)}
                                  {isNodeDone && liveDetails && (
                                    <span className="absolute left-2 text-[10px] font-black font-mono text-red-500 bg-slate-950 px-1 border border-slate-800 rounded">
                                      {liveDetails.score1}
                                    </span>
                                  )}
                                </div>

                                {/* Match Code Entry input */}
                                <input
                                  type="text"
                                  disabled={!canWrite}
                                  className="match-num-input"
                                  value={matchNode.id || ""}
                                  onChange={(e) => onUpdateNodeCode("right", roundIdx, matchIdx, e.target.value)}
                                />

                                {isNodeLive && (
                                  <span className="absolute -right-[54px] top-[40%] text-[8px] bg-red-600 text-white font-black p-0.5 rounded animate-pulse shadow-sm leading-none tracking-tighter">
                                    LIVE
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Medal Placement Results Table */}
                  {activeBracket.finalMatch?.winner && (
                    <div className="medal-results mt-10 pt-5 border-t border-dashed border-slate-300 dark:border-slate-700/60 block">
                      <div className="flex justify-center items-center gap-4 flex-wrap text-xs text-slate-850 dark:text-slate-300">
                        {/* GOLD */}
                        <div className="flex items-center gap-2 bg-yellow-500/5 p-2 px-4 rounded-lg border border-yellow-500/25 border-l-4">
                          <span className="text-base select-none">🥇 Vàng:</span>
                          <strong className="uppercase font-display tracking-wider text-yellow-500">{activeBracket.finalMatch.winner.name}</strong>
                          <span className="text-[10px] text-slate-500">({activeBracket.finalMatch.winner.unit})</span>
                        </div>

                        {/* SILVER */}
                        {(() => {
                          const goldId = activeBracket.finalMatch.winner.id;
                          const silver = activeBracket.finalMatch.p1?.id === goldId ? activeBracket.finalMatch.p2 : activeBracket.finalMatch.p1;
                          if (!silver) return null;
                          return (
                            <div className="flex items-center gap-2 bg-slate-500/5 p-2 px-4 rounded-lg border border-slate-500/25 border-l-4">
                              <span className="text-base select-none">🥈 Bạc:</span>
                              <strong className="uppercase font-display tracking-wider">{silver.name}</strong>
                              <span className="text-[10px] text-slate-500">({silver.unit})</span>
                            </div>
                          );
                        })()}

                        {/* BRONZES (Semi-final losers) */}
                        {(() => {
                          const medalists = getBracketMedalists(activeBracket);
                          if (!medalists || medalists.bronzes.length === 0) return null;
                          return medalists.bronzes.map((br, idx) => (
                            <div key={idx} className="flex items-center gap-2 bg-amber-700/5 p-2 px-4 rounded-lg border border-amber-700/25 border-l-4">
                              <span className="text-base select-none">🥉 Đồng:</span>
                              <strong className="uppercase font-display tracking-wider">{br.name}</strong>
                              <span className="text-[10px] text-slate-500">({br.unit})</span>
                            </div>
                          ));
                        })()}
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      </div>
    </div>
      )}
      {/* MANUAL ASSIGNMENT FLOATING MODAL */}
      {manualAssignTarget && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-sm w-full shadow-2xl flex flex-col max-h-[80vh] text-left antialiased overflow-hidden font-sans">
            
            {/* Header */}
            <div className="p-4 border-b border-slate-800 bg-slate-950 flex justify-between items-center">
              <div>
                <h3 className="text-xs font-black text-yellow-400 uppercase tracking-widest flex items-center gap-1.5">
                  🛡️ Điền VĐV Vào ô Sơ Đồ
                </h3>
                <span className="text-[9px] text-slate-400 font-semibold block mt-0.5">
                  Vị trí: <span className="text-white font-extrabold">{manualAssignTarget.side === "left" ? "Nhánh Trái" : manualAssignTarget.side === "right" ? "Nhánh Phải" : "Chung Kết"}</span> (VĐV {manualAssignTarget.playerNum})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setManualAssignTarget(null)}
                className="text-slate-500 hover:text-white p-1 rounded-lg hover:bg-slate-800 cursor-pointer transition"
              >
                <X size={16} />
              </button>
            </div>

            {/* Clear slot option */}
            <div className="p-3 bg-slate-950/50 border-b border-slate-800/80 flex gap-2">
              <button
                type="button"
                onClick={() => handleApplyManualAssignment(null)}
                className="w-full py-1.5 bg-red-600/10 hover:bg-red-600/25 border border-red-500/20 text-red-350 hover:text-red-300 rounded font-black text-[10.5px] uppercase tracking-wide cursor-pointer transition text-center"
              >
                HỦY CHỌN / ĐỂ TRỐNG Ô NÀY
              </button>
            </div>

            {/* Filters & Search */}
            <div className="p-3 bg-slate-900 space-y-2 border-b border-slate-800">
              <div className="flex bg-slate-950 p-1 rounded border border-slate-800 text-[10px]">
                <button
                  type="button"
                  onClick={() => setAthleteFilterTab("category")}
                  className={`flex-1 py-1 font-bold uppercase rounded transition cursor-pointer select-none ${
                    athleteFilterTab === "category" ? "bg-amber-500 text-slate-950 font-black" : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Cùng hạng
                </button>
                <button
                  type="button"
                  onClick={() => setAthleteFilterTab("all")}
                  className={`flex-1 py-1 font-bold uppercase rounded transition cursor-pointer select-none ${
                    athleteFilterTab === "all" ? "bg-amber-500 text-slate-950 font-black" : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Tất cả ({athletes?.length || 0})
                </button>
              </div>

              <input
                type="text"
                placeholder="Tìm Tên VĐV hoặc Đoàn Đơn vị..."
                value={athleteSearchQuery}
                onChange={(e) => setAthleteSearchQuery(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded p-1.5 text-[11px] text-white outline-none focus:border-amber-500 placeholder:text-slate-600 font-bold"
              />
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-1 bg-slate-950/40">
              {(() => {
                const categoryAthletes = athletes.filter((ath) => {
                  const label = getCompetitionLabel(ath.cat, ath.age);
                  return label.toLowerCase() === selectedCategory.toLowerCase() || ath.cat === selectedCategory;
                });

                const athletesToRender = athleteFilterTab === "category" ? categoryAthletes : athletes;

                const filtered = athletesToRender.filter((ath) => {
                  const query = athleteSearchQuery.toLowerCase().trim();
                  if (!query) return true;
                  return (
                    (ath.name || "").toLowerCase().includes(query) ||
                    (ath.team || ath.unit || "").toLowerCase().includes(query)
                  );
                });

                if (filtered.length === 0) {
                  return (
                    <div className="text-center py-8 text-slate-500 italic text-[11px]">
                      Không tìm thấy vận động viên nào khớp bộ lọc.
                    </div>
                  );
                }

                return filtered.map((ath) => (
                  <button
                    key={ath.id}
                    type="button"
                    onClick={() => handleApplyManualAssignment(ath)}
                    className="w-full text-left p-2 rounded border border-slate-800/40 hover:border-amber-500/50 bg-slate-900/60 hover:bg-slate-900 flex justify-between items-center cursor-pointer transition"
                  >
                    <div>
                      <div className="text-[11px] font-black uppercase text-white tracking-wide">{ath.name}</div>
                      <div className="text-[9px] text-slate-400 font-bold uppercase mt-0.5">{ath.team || ath.unit}</div>
                    </div>
                    <div className="text-right">
                      <span className="text-[8px] bg-slate-950 p-0.5 px-1.5 rounded text-amber-500 border border-slate-850 font-black whitespace-nowrap">
                        {ath.cat} {ath.age}
                      </span>
                    </div>
                  </button>
                ));
              })()}
            </div>

            {/* Footer */}
            <div className="p-2 border-t border-slate-800 bg-slate-950 text-center">
              <button
                type="button"
                onClick={() => setManualAssignTarget(null)}
                className="w-full py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white rounded text-[10px] font-bold uppercase tracking-wider transition cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
