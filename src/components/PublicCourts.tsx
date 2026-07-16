import React from "react";
import { Match, TournamentInfo } from "../types";
import { ArrowLeft, Play, Award, Trophy, Timer } from "lucide-react";

interface PublicCourtsProps {
  matches: Match[];
  isLoggedIn: boolean;
  currentUserRole: string;
  onModifyScore: (matchId: string, playerNum: 1 | 2, diff: number) => void;
  onUpdateStatus: (matchId: string, status: "WAIT" | "LIVE" | "DONE") => void;
  onEditMatch: (matchId: string) => void;
  onDeleteMatch: (matchId: string) => void;
}

export default function PublicCourts({
  matches,
  isLoggedIn,
  currentUserRole,
  onModifyScore,
  onUpdateStatus,
  onEditMatch,
  onDeleteMatch,
}: PublicCourtsProps) {
  // Group matches by active courts
  const courtIds = ["1", "2", "3", "4"];
  const matchesByCourt = courtIds.map((courtNum) => {
    const courtMatches = matches.filter((m) => String(m.court) === courtNum);
    
    const liveMatch = courtMatches.find((m) => m.status === "LIVE");
    const waitMatch = courtMatches.find((m) => m.status === "WAIT" && !liveMatch);
    
    // Sort upcoming and finished matches
    const upcoming = courtMatches
      .filter((m) => (m.status === "WAIT" && m.id !== waitMatch?.id) || m.status === "PENDING")
      .sort((a, b) => (parseInt(a.code, 10) || 999) - (parseInt(b.code, 10) || 999))
      .slice(0, 3);

    const completed = courtMatches
      .filter((m) => m.status === "DONE")
      .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0))
      .slice(0, 2);

    return {
      courtNum,
      liveMatch,
      waitMatch,
      upcoming,
      completed,
    };
  });

  const hasWritePermission = (courtNum: string | number) => {
    if (!isLoggedIn) return false;
    if (currentUserRole === "admin") return true;
    return currentUserRole === `secretary${courtNum}`;
  };

  const formatRefsList = (match: Match) => {
    if (!match.assignedRefs || match.assignedRefs.length === 0) {
      if (match.assigned) {
        return (
          <div className="grid grid-cols-2 gap-1.5 mt-2.5 pt-2.5 border-t border-dashed border-slate-700">
            {match.assigned.split(" | ").map((chunk, idx) => (
              <span key={idx} className="text-[10px] text-slate-400 bg-slate-950/40 p-1 rounded px-2 border border-slate-800">
                {chunk}
              </span>
            ))}
          </div>
        );
      }
      return <div className="text-[10px] text-amber-500 font-bold text-center mt-2">Chờ phân công trọng tài</div>;
    }
    return (
      <div className="grid grid-cols-2 gap-1.5 mt-2.5 pt-2.5 border-t border-dashed border-slate-700">
        {match.assignedRefs.map((ar, idx) => {
          const isTtc = ar.role === "TTC";
          return (
            <span
              key={idx}
              className={`text-[10px] p-1 px-2 rounded border flex flex-col ${
                isTtc
                  ? "bg-amber-500/5 text-amber-300 border-amber-500/20"
                  : "bg-slate-950/30 text-slate-300 border-slate-800"
              }`}
            >
              <b className="text-[9px] uppercase text-slate-500">{ar.role}</b>
              <span className="truncate">{ar.name}</span>
            </span>
          );
        })}
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2 gap-6 pb-12">
      {matchesByCourt.map(({ courtNum, liveMatch, waitMatch, upcoming, completed }) => {
        const activeMain = liveMatch || waitMatch;
        const courtCanWrite = hasWritePermission(courtNum);
        return (
          <div
            key={courtNum}
            className="bg-slate-900 border border-slate-700 rounded-md shadow-xl overflow-hidden flex flex-col justify-between"
          >
            {/* Header sân */}
            <div className="bg-slate-800/40 px-4 py-3 border-b border-slate-800 flex justify-between items-center bg-slate-800/30">
              <span className="font-sans text-lg font-black uppercase text-white tracking-widest flex items-baseline gap-2">
                SÂN SỐ {courtNum}
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded border font-mono tracking-wider ${
                activeMain ? (activeMain.status === "LIVE" ? "text-yellow-500 bg-yellow-500/10 border-yellow-500/20" : "text-yellow-500/80 bg-yellow-500/5 border-yellow-500/10") : "text-slate-500 bg-slate-500/10 border-slate-500/20"
              }`}>
                {activeMain ? (activeMain.status === "LIVE" ? "ĐANG THI ĐẤU" : "CHUẨN BỊ") : "TRỐNG SÂN"}
              </span>
            </div>

            {/* Trận đang đấu hoặc chuẩn bị nạp */}
            <div className="flex-1 flex flex-col">
              {activeMain ? (
                <div className="relative flex-1 flex flex-col">
                  {/* Actions buttons */}
                  {courtCanWrite && (
                    <div className="absolute top-3 right-3 flex gap-1 z-30">
                      <button
                        onClick={() => onEditMatch(activeMain.id)}
                        className="bg-slate-800 border border-slate-700 text-amber-400 text-[10px] px-2 py-1 rounded hover:bg-slate-700 transition"
                      >
                        Sửa
                      </button>
                      <button
                        onClick={() => onDeleteMatch(activeMain.id)}
                        className="bg-slate-800 border border-slate-700 text-red-500 hover:text-red-400 text-[10px] px-2 py-1 rounded hover:bg-slate-700 transition"
                      >
                        Xóa
                      </button>
                    </div>
                  )}

                  {/* Bảng điểm trực tiếp chia 2 cột */}
                  <div className="flex-1 grid grid-cols-2 border-b border-slate-800">
                    {/* BLUE (XANH) */}
                    <div className="border-r border-slate-800 flex flex-col items-center justify-center p-4 bg-blue-600/10 min-h-[150px] relative">
                      <span className="text-[10px] text-blue-400 font-bold mb-1 tracking-wider uppercase">BLUE (XANH)</span>
                      <div className="text-lg font-black text-white text-center px-1 truncate w-full" title={activeMain.athleteB}>
                        {activeMain.athleteB || "CHỜ ĐẤU"}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono truncate w-full text-center" title={activeMain.teamB}>
                        ĐT: {activeMain.teamB || "N/A"}
                      </div>
                      <div className="mt-2 text-6xl font-mono font-black text-blue-500 tracking-tighter">
                        {activeMain.score2}
                      </div>

                      {courtCanWrite && activeMain.status === "LIVE" && (
                        <div className="flex items-center gap-1.5 mt-2">
                          <button
                            onClick={() => onModifyScore(activeMain.id, 2, 1)}
                            className="w-10 h-10 bg-blue-600 hover:bg-blue-500 text-white font-extrabold rounded shadow text-lg flex items-center justify-center cursor-pointer transition select-none active:scale-95 z-20"
                          >
                            +
                          </button>
                          <button
                            onClick={() => onModifyScore(activeMain.id, 2, -1)}
                            className="w-8 h-8 bg-slate-850 border border-slate-700 text-slate-400 font-extrabold rounded hover:bg-slate-700 transition text-sm flex items-center justify-center cursor-pointer select-none active:scale-95 z-20"
                          >
                            -
                          </button>
                        </div>
                      )}
                    </div>

                    {/* RED (ĐỎ) */}
                    <div className="flex flex-col items-center justify-center p-4 bg-red-600/10 min-h-[150px] relative">
                      <span className="text-[10px] text-red-400 font-bold mb-1 tracking-wider uppercase">RED (ĐỎ)</span>
                      <div className="text-lg font-black text-white text-center px-1 truncate w-full" title={activeMain.athleteA}>
                        {activeMain.athleteA || "CHỜ ĐẤU"}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono truncate w-full text-center" title={activeMain.teamA}>
                        ĐT: {activeMain.teamA || "N/A"}
                      </div>
                      <div className="mt-2 text-6xl font-mono font-black text-red-500 tracking-tighter">
                        {activeMain.score1}
                      </div>

                      {courtCanWrite && activeMain.status === "LIVE" && (
                        <div className="flex items-center gap-1.5 mt-2">
                          <button
                            onClick={() => onModifyScore(activeMain.id, 1, 1)}
                            className="w-10 h-10 bg-rose-600 hover:bg-rose-500 text-white font-extrabold rounded shadow text-lg flex items-center justify-center cursor-pointer transition select-none active:scale-95 z-20"
                          >
                            +
                          </button>
                          <button
                            onClick={() => onModifyScore(activeMain.id, 1, -1)}
                            className="w-8 h-8 bg-slate-850 border border-slate-700 text-slate-400 font-extrabold rounded hover:bg-slate-700 transition text-sm flex items-center justify-center cursor-pointer select-none active:scale-95 z-20"
                          >
                            -
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Thông số trận */}
                  <div className="p-3 bg-slate-800/50 flex justify-around items-center border-b border-slate-800 text-center gap-2">
                    <div className="text-center">
                      <div className="text-[9px] text-slate-500 uppercase font-mono">NỘI DUNG</div>
                      <div className="text-xs font-bold text-slate-200">{activeMain.type}</div>
                    </div>
                    
                    <div className="text-center font-mono text-2xl font-black text-white bg-slate-950 border border-slate-800 px-4 rounded min-w-[80px]">
                      {activeMain.code}
                    </div>

                    <div className="text-center">
                      <div className="text-[9px] text-slate-500 uppercase font-mono">HẠNG CÂN / VÒNG</div>
                      <div className="text-xs font-bold text-yellow-500">
                        {activeMain.title} {activeMain.scheduleRound && `• ${activeMain.scheduleRound}`}
                      </div>
                    </div>
                  </div>

                  {/* Danh sách trọng tài (chỉ hiển thị khi có quyền chỉnh sửa/trọng tài quản lý) */}
                  {courtCanWrite && (
                    <div className="px-4 py-2 bg-slate-900/50">
                      {formatRefsList(activeMain)}
                    </div>
                  )}

                  {/* Controls thay đổi status */}
                  {courtCanWrite && (
                    <div className="p-4 pt-1 border-t border-slate-800/60 bg-slate-905">
                      {activeMain.status === "WAIT" ? (
                        <button
                          onClick={() => onUpdateStatus(activeMain.id, "LIVE")}
                          className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase rounded-md shadow flex items-center justify-center gap-1 cursor-pointer transition select-none"
                        >
                          <Play size={12} className="fill-current" /> BẮT ĐẦU TRẬN ĐẤU
                        </button>
                      ) : (
                        <button
                          onClick={() => onUpdateStatus(activeMain.id, "DONE")}
                          className="w-full py-2 bg-slate-800 border border-slate-700 hover:border-slate-600 text-white font-bold text-xs uppercase rounded-md flex items-center justify-center gap-1 cursor-pointer transition select-none"
                        >
                          KẾT THÚC TRẬN ĐẤU
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex-1 min-h-[290px] flex flex-col items-center justify-center text-center p-8 border border-dashed border-slate-800 rounded bg-slate-950/10 text-slate-500 text-xs italic gap-2">
                  <Timer size={24} className="text-slate-600 animate-pulse mb-1" />
                  <span className="font-extrabold uppercase tracking-widest text-slate-400">TRỐNG SÂN</span>
                  <span className="text-[10px] text-slate-500 max-w-[220px]">Chưa có trận nào đang trực tiếp hoặc chuẩn bị trên sân này.</span>
                </div>
              )}

              {/* Các trận sắp tới */}
              <div className="p-4 pt-4 border-t border-slate-800/40 space-y-2">
                <span className="text-[10px] text-slate-500 font-extrabold uppercase tracking-wide block">
                  Trận sắp tới ({upcoming.length})
                </span>
                <div className="h-[185px] overflow-y-auto pr-1 space-y-2.5 custom-scrollbar">
                  {upcoming.length > 0 ? (
                    upcoming.map((u) => (
                      <div
                        key={u.id}
                        className="flex justify-between items-center text-xs p-2.5 rounded-lg border border-slate-800/80 bg-slate-950/30 hover:bg-slate-950/50 transition"
                      >
                        <div className="flex items-center gap-2">
                          <b className="font-display text-xs text-yellow-400 font-bold block min-w-[32px]">{u.code}</b>
                          <div className="min-w-0">
                            <span className="text-slate-300 font-semibold truncate block max-w-[200px]">
                              {u.athleteB || "Chờ đấu"} vs {u.athleteA || "Chờ đấu"}
                            </span>
                            <span className="text-[10px] text-slate-500 truncate block max-w-[240px]">
                              Hạng cân: {u.title} {u.scheduleRound && `• ${u.scheduleRound}`}
                            </span>
                          </div>
                        </div>
                        {courtCanWrite && (
                          <button
                            onClick={() => onUpdateStatus(u.id, "LIVE")}
                            title="Gọi lên sân trực tiếp"
                            className="bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-400 font-bold text-[9px] px-2 py-1 rounded shrink-0"
                          >
                            LÊN SÂN
                          </button>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="text-[10px] text-slate-600 italic py-4 text-center">Chưa có trận tiếp theo trong dải nạp lịch.</div>
                  )}
                </div>
              </div>

              {/* Trận vừa xong */}
              <div className="p-4 pt-3 border-t border-slate-800/60 space-y-2">
                <span className="text-[10px] text-slate-500 font-extrabold uppercase tracking-wide block">
                  Kết quả gần nhất ({completed.length})
                </span>
                <div className="h-[145px] overflow-y-auto pr-1 space-y-2.5 custom-scrollbar">
                  {completed.length > 0 ? (
                    completed.map((c) => {
                      const redWin = c.score1 > c.score2;
                      return (
                        <div
                          key={c.id}
                          className="flex justify-between items-center text-xs p-2.5 rounded-lg border border-slate-900 bg-slate-950/20"
                        >
                          <div className="flex items-center gap-2">
                            <b className="font-display text-xs text-slate-400 font-bold min-w-[32px]">{c.code}</b>
                            <div className="min-w-0">
                              <span className="text-slate-400 font-medium block truncate max-w-[200px]">
                                <span className={!redWin ? "text-blue-400 font-extrabold" : ""}>{c.athleteB}</span>
                                <span className="text-slate-600 mx-1">vs</span>
                                <span className={redWin ? "text-rose-450 font-extrabold" : ""}>{c.athleteA}</span>
                              </span>
                            </div>
                          </div>
                          <div className="font-mono font-black text-amber-500 text-xs whitespace-nowrap bg-slate-950 p-1 px-2 rounded border border-slate-800 shrink-0">
                            {c.score2} - {c.score1}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-[10px] text-slate-600 italic py-4 text-center">Sân chưa có kết quả trận nào được lưu.</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
