import React from "react";
import { Bracket, Participant } from "../types";
import { Trophy, Award, Medal, ShieldAlert } from "lucide-react";

interface MedalsWidgetProps {
  brackets: Record<string, Bracket>;
}

export default function MedalsWidget({ brackets }: MedalsWidgetProps) {
  // Medalists aggregator for a specific bracket
  const getBracketMedalists = (b: Bracket) => {
    const final = b.finalMatch;
    if (!final || !final.winner) return null;

    const gold = final.winner;
    const silver = final.p1?.id === gold.id ? final.p2 : final.p1;

    // Semi losers (bronzes)
    const bronzes: Participant[] = [];
    const collectSemiLoser = (rounds: any[][]) => {
      if (!rounds || rounds.length === 0) return;
      const lastRound = rounds[rounds.length - 1];
      if (lastRound && lastRound[0] && lastRound[0].winner) {
        const match = lastRound[0];
        const loser = match.winner?.id === match.p1?.id ? match.p2 : match.p1;
        if (loser) bronzes.push(loser);
      }
    };

    collectSemiLoser(b.leftBracket || []);
    collectSemiLoser(b.rightBracket || []);

    return {
      gold,
      silver,
      bronzes: bronzes.filter((br) => br.id !== gold.id && br.id !== silver?.id),
    };
  };

  // Compile full standings tally table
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

    Object.values(brackets).forEach((b) => {
      const medals = getBracketMedalists(b);
      if (medals) {
        if (medals.gold && medals.gold.unit) {
          const rec = getTallyRecord(medals.gold.unit);
          rec.gold++;
          rec.total++;
        }
        if (medals.silver && medals.silver.unit) {
          const rec = getTallyRecord(medals.silver.unit);
          rec.silver++;
          rec.total++;
        }
        medals.bronzes.forEach((br) => {
          if (br && br.unit) {
            const rec = getTallyRecord(br.unit);
            rec.bronze++;
            rec.total++;
          }
        });
      }
    });

    return Object.values(tally).sort(
      (a, b) => b.gold - a.gold || b.silver - a.silver || b.bronze - a.bronze || b.total - a.total || a.team.localeCompare(b.team, "vi")
    );
  })();

  const topThree = medalStandings.slice(0, 3);
  const restOfTeams = medalStandings.slice(3);

  return (
    <div id="medals-stats-widget" className="bg-slate-900/40 p-5 rounded-xl border border-slate-800 shadow-xl space-y-4 w-full max-w-4xl mx-auto font-sans">
      <div className="flex justify-between items-center border-b border-slate-800 pb-3 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="text-yellow-400 w-5 h-5 animate-pulse" />
          <div>
            <h3 className="font-display tracking-tight font-black text-sm text-yellow-400 uppercase">
              BẢNG TỔNG SẮP HUY CHƯƠNG ĐƠN VỊ
            </h3>
            <p className="text-[10px] text-slate-400">Thống kê tự động từ các sơ đồ đã tranh tài xong</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] bg-amber-500/10 text-amber-400 font-extrabold px-2 py-1 rounded border border-amber-500/20 uppercase tracking-widest">
          <span>REAL-TIME UPDATE</span>
        </div>
      </div>

      {medalStandings.length === 0 ? (
        <div className="bg-slate-950/20 p-8 rounded-xl border border-slate-800 text-center flex flex-col items-center justify-center space-y-2">
          <ShieldAlert className="text-slate-600 w-8 h-8" />
          <span className="text-xs text-slate-400 italic font-semibold">
            Chưa có kết quả tranh ngôi quán quân để tính huy chương. Thông tin sẽ hiển thị khi có trận chung kết hoàn thành.
          </span>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Top 3 podium display (horizontal blocks) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {topThree.map((item, index) => {
              const bgGr = index === 0 
                ? "bg-gradient-to-br from-yellow-500/15 to-yellow-600/5 border-yellow-500/30" 
                : index === 1 
                ? "bg-gradient-to-br from-slate-400/10 to-slate-500/5 border-slate-400/20" 
                : "bg-gradient-to-br from-amber-700/10 to-amber-800/5 border-amber-800/20";
              const decorationColor = index === 0 
                ? "text-yellow-450" 
                : index === 1 
                ? "text-slate-300" 
                : "text-amber-600";
              return (
                <div key={item.team} className={`p-4 rounded-xl border flex items-center justify-between shadow-lg relative overflow-hidden ${bgGr}`}>
                  {/* Subtle rank watermark */}
                  <span className="absolute -right-4 -bottom-6 text-7xl font-black font-display text-white/[0.03] select-none pointer-events-none">
                    #{index + 1}
                  </span>
                  
                  <div className="space-y-1 z-10">
                    <span className="text-[10px] font-black text-slate-400 block uppercase tracking-widest">
                      HẠNG {index + 1}
                    </span>
                    <strong className="text-white font-extrabold font-display uppercase tracking-wide text-xs sm:text-sm truncate block max-w-[160px]">
                      {item.team}
                    </strong>
                    <div className="flex gap-2 text-[11px] font-mono text-slate-300">
                      <span className="flex items-center gap-0.5">🥇 <b className="text-yellow-400">{item.gold}</b></span>
                      <span className="flex items-center gap-0.5">🥈 <b>{item.silver}</b></span>
                      <span className="flex items-center gap-0.5">🥉 <b>{item.bronze}</b></span>
                    </div>
                  </div>

                  <div className="text-right z-10 bg-slate-950/60 p-2.5 rounded-lg border border-slate-800/80 min-w-[50px] flex flex-col items-center justify-center">
                    <span className="text-[9px] text-slate-500 font-bold block uppercase leading-none mb-0.5">TỔNG</span>
                    <strong className="text-base font-black text-white leading-none font-mono">
                      {item.total}
                    </strong>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Table list for remaining units */}
          {restOfTeams.length > 0 && (
            <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950/20">
              <table className="w-full text-center border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-950/80 text-slate-500 border-b border-slate-800">
                    <th className="p-2.5 font-bold text-slate-450 w-16">Hạng</th>
                    <th className="p-2.5 text-left font-bold text-slate-450">Đơn vị / CLB CLB miền Trung</th>
                    <th className="p-2.5 font-bold text-slate-450 w-16">🥇 Vàng</th>
                    <th className="p-2.5 font-bold text-slate-450 w-16">🥈 Bạc</th>
                    <th className="p-2.5 font-bold text-slate-450 w-16">🥉 Đồng</th>
                    <th className="p-2.5 font-bold text-amber-400 w-16 bg-slate-950/10">Tổng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {restOfTeams.map((row, idx) => (
                    <tr key={row.team} className="hover:bg-slate-900/30 font-semibold text-slate-300 transition">
                      <td className="p-2.5 font-mono text-slate-400 font-bold">{idx + 4}</td>
                      <td className="p-2.5 text-left text-white font-extrabold uppercase font-display tracking-wide">{row.team}</td>
                      <td className="p-2.5 text-yellow-400 font-black text-sm">{row.gold}</td>
                      <td className="p-2.5 text-slate-400">{row.silver}</td>
                      <td className="p-2.5 text-amber-600">{row.bronze}</td>
                      <td className="p-2.5 font-black text-white text-sm bg-slate-950/10">{row.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
