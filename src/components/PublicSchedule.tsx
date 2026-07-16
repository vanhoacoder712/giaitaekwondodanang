import React from "react";
import { Match, Bracket } from "../types";
import { compareCompetitionLabels, isTeamCompetitionLabel } from "../utils/vietnamese";
import { Award, Timer, Calendar, CheckCircle, ChevronRight, Play } from "lucide-react";

interface PublicScheduleProps {
  brackets: Record<string, Bracket>;
  matches: Match[];
}

export default function PublicSchedule({ brackets, matches }: PublicScheduleProps) {
  // Identify available dates in matches
  const dates = Array.from(new Set(matches.map((m) => m.date).filter(Boolean))).sort();

  if (dates.length === 0) {
    return (
      <div className="border border-dashed border-slate-800 p-12 text-center rounded-2xl bg-slate-950/10 text-slate-500 font-semibold max-w-xl mx-auto flex flex-col items-center justify-center gap-3">
        <Calendar size={28} className="text-slate-600" />
        <span>Chưa có lịch thi đấu hoặc mã trận nào được công khai trong hệ thống.</span>
      </div>
    );
  }

  return (
    <div className="space-y-8 w-full max-w-6xl mx-auto">
      {dates.map((dateStr) => {
        const dateMatches = matches.filter((m) => m.date === dateStr);
        const courts = Array.from(new Set(dateMatches.map((m) => m.court).filter(Boolean))).sort(
          (a, b) => parseInt(a, 10) - parseInt(b, 10)
        );

        return (
          <section
            key={dateStr}
            className="bg-slate-900 p-5 rounded-md border border-slate-700 space-y-6 shadow-xl relative"
          >
            <div className="border-b border-slate-800 pb-3 flex justify-between items-center flex-wrap gap-2">
              <h3 className="font-sans text-lg font-black text-white tracking-widest flex items-center gap-1.5 uppercase">
                <Calendar size={18} className="text-blue-500" /> NGÀY THI ĐẤU: {dateStr.split("-").reverse().join("/")}
              </h3>
              <span className="text-[10px] bg-slate-950 border border-slate-800 text-blue-400 font-extrabold px-2.5 py-0.5 rounded font-mono tracking-wider uppercase">
                Tổng cộng {dateMatches.length} trận
              </span>
            </div>

            {courts.map((courtNum) => {
              const courtMatches = dateMatches
                .filter((m) => m.court === courtNum)
                .sort((a, b) => (parseInt(a.code, 10) || 999) - (parseInt(b.code, 10) || 999));

              const liveMatch = courtMatches.find((m) => m.status === "LIVE");
              const upcoming = courtMatches
                .filter((m) => m.status === "WAIT" || m.status === "PENDING")
                .slice(0, 3);
              const doneCount = courtMatches.filter((m) => m.status === "DONE").length;

              return (
                <div
                  key={courtNum}
                  className="bg-slate-950 border border-slate-800 rounded-md overflow-hidden space-y-4 pb-4 shadow-inner"
                >
                  {/* Sân Header Banner */}
                  <div className="bg-slate-800/20 p-2.5 px-4 flex justify-between items-center text-xs border-b border-slate-800 bg-slate-800/30">
                    <span className="font-sans font-black text-white tracking-widest uppercase text-sm">
                      SÂN SỐ {courtNum}
                    </span>
                    <span className="text-[10px] bg-slate-900 border border-slate-800 px-2.5 py-0.5 rounded font-mono font-bold text-slate-400">
                      {courtMatches.length} Trận
                    </span>
                  </div>

                  {/* Sân Summary Layout */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 px-4">
                    {/* Live Match Summary Cards */}
                    <div className="col-span-1 md:col-span-2">
                      {liveMatch ? (
                        <div className="bg-emerald-950/20 border border-emerald-500/30 p-3.5 rounded-md space-y-2.5 shadow-lg relative">
                          <span className="text-[9px] font-black bg-red-600 text-white px-2 py-0.5 rounded-md absolute top-3 right-3 animate-pulse">
                            LIVE
                          </span>
                          <span className="text-[10px] text-emerald-400 font-extrabold uppercase block tracking-wider">
                            🔴 Đang thi đấu trên sân {courtNum}
                          </span>
                          <div>
                            <span className="text-sm font-bold text-white font-display uppercase tracking-wide block">
                              MÃ {liveMatch.code} • {liveMatch.title}
                            </span>
                            <span className="text-[10px] text-slate-400 block mt-0.5">
                              {liveMatch.scheduleRound || "Vòng loại"} • {liveMatch.type}
                            </span>
                          </div>
                          {/* Pair match info */}
                          <div className="flex justify-between items-center pt-1.5 border-t border-dashed border-slate-800 text-xs">
                            <span className="font-medium text-blue-400 truncate max-w-[130px] font-display">
                              {liveMatch.athleteB} ({liveMatch.teamB})
                            </span>
                            <div className="text-yellow-400 font-bold font-mono px-2 py-0.5 bg-slate-950 rounded border border-slate-800 tracking-widest text-xs shrink-0 mx-2">
                              {liveMatch.score2} - {liveMatch.score1}
                            </div>
                            <span className="font-medium text-rose-400 truncate max-w-[130px] font-display text-right">
                              {liveMatch.athleteA} ({liveMatch.teamA})
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-slate-900/40 border border-slate-800 p-6 rounded-md flex flex-col justify-center items-center text-center gap-1.5 h-[114px]">
                          <Award size={18} className="text-slate-600 shrink-0" />
                          <span className="text-[11px] text-slate-400 font-extrabold block">SÂN CHƯA CÓ TRẬN LIVE</span>
                          <span className="text-[10px] text-slate-600">
                            {upcoming[0] ? `Chuẩn bị mã ${upcoming[0].code}: ${upcoming[0].athleteB} vs ${upcoming[0].athleteA}` : "Mọi trận đấu đã hoàn tất."}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Bench list up next */}
                    <div className="p-3 bg-slate-900/40 border border-slate-800 rounded-md space-y-2 flex flex-col justify-between">
                      <div className="space-y-1">
                        <span className="text-[9px] text-slate-400 font-extrabold uppercase tracking-wider block">
                          Chuẩn bị tiếp theo
                        </span>
                        {upcoming.length > 0 ? (
                          <div className="space-y-1 max-h-[55px] overflow-auto">
                            {upcoming.map((u) => (
                              <div key={u.id} className="flex justify-between items-center text-[11px] font-medium text-slate-350 font-mono">
                                <span className="font-bold text-amber-500 w-8">{u.code}</span>
                                <span className="truncate flex-1 max-w-[140px]">{u.athleteB || "..."} - {u.athleteA || "..."}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-500 italic block py-2">Không còn trận chờ.</span>
                        )}
                      </div>
                      <span className="block text-[10px] text-slate-500 border-t border-slate-900 pt-1.5 font-bold">
                        Đã kết toán {doneCount}/{courtMatches.length} trận đấu
                      </span>
                    </div>
                  </div>

                  {/* Standard Tabular rows */}
                  <div className="px-4">
                    <div className="overflow-x-auto border border-slate-800 bg-slate-950/30 rounded-md shadow-inner scrollbar-thin">
                      <table className="w-full text-left border-collapse text-xs min-w-[700px]">
                        <thead>
                          <tr className="bg-slate-950 font-bold text-slate-400 border-b border-slate-800 uppercase tracking-wider text-[10px]">
                            <th className="p-2.5 text-center border-b border-slate-800 w-24">Mã Trận</th>
                            <th className="p-2.5 text-center border-b border-slate-800 w-28">Trạng thái</th>
                            <th className="p-2.5 border-b border-slate-800">Nội dung thi đấu</th>
                            <th className="p-2.5 border-b border-slate-800">Vòng đấu</th>
                            <th className="p-2.5 border-b border-slate-800">Cặp đấu (Xanh vs Đỏ)</th>
                            <th className="p-2.5 text-center border-b border-slate-800 w-32">Điểm số</th>
                          </tr>
                        </thead>
                        <tbody>
                          {courtMatches.map((m) => {
                            const isLive = m.status === "LIVE";
                            const isDone = m.status === "DONE";
                            const isWait = m.status === "WAIT";

                            const statusCls = isLive
                              ? "bg-red-500/10 border-red-500/30 text-rose-450"
                              : isDone
                              ? "bg-slate-900 text-slate-500 border-slate-800"
                              : isWait
                              ? "bg-amber-500/10 border-amber-500/30 text-amber-400"
                              : "bg-slate-900/40 text-slate-500 border-slate-800/60";

                            const statusLabel = isLive
                              ? "🔴 LIVE"
                              : isDone
                              ? "✅ ĐÃ XONG"
                              : isWait
                              ? "💛 CHUẨN BỊ"
                              : "⏳ CHỜ ĐẤU";

                            const resultText = isDone
                              ? `${m.score2} - ${m.score1}`
                              : isLive
                              ? `${m.score2} - ${m.score1}`
                              : "—";

                            return (
                              <tr
                                key={m.id}
                                className={`border-b border-slate-900 hover:bg-slate-900/30 font-medium ${
                                  isLive ? "bg-red-500/5" : ""
                                }`}
                              >
                                <td className="p-2.5 text-center font-mono font-black text-amber-400 text-sm tracking-wide">
                                  {m.code}
                                </td>
                                <td className="p-2.5 text-center">
                                  <span className={`inline-block text-[9px] font-bold border p-0.5 px-2 rounded-sm ${statusCls}`}>
                                    {statusLabel}
                                  </span>
                                </td>
                                <td className="p-2.5 text-white font-extrabold uppercase tracking-wide text-xs">
                                  {m.type} • {m.title} {m.age && `• ${m.age}`}
                                </td>
                                <td className="p-2.5 text-slate-400 font-bold">{m.scheduleRound || "Vòng loại"}</td>
                                <td className="p-2.5 text-slate-300">
                                  <span className={`font-semibold ${isLive ? "text-blue-400" : ""}`}>
                                    {m.athleteB || "Chờ góc xanh"}
                                  </span>
                                  <span className="text-slate-600 font-light mx-2">vs</span>
                                  <span className={`font-semibold ${isLive ? "text-red-400" : ""}`}>
                                    {m.athleteA || "Chờ góc đỏ"}
                                  </span>
                                </td>
                                <td className="p-2.5 text-center font-mono font-black text-yellow-500 text-sm">
                                  {resultText}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
