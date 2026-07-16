import React, { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import { Match, Athlete, Bracket, AssignedRef } from "../types";
import { 
  normalizeCompetitionField, 
  getCompetitionKey, 
  getCompetitionLabel,
  splitCompetitionLabel 
} from "../utils/vietnamese";
import { walkBracketMatches, getRoundName } from "../utils/bracketGenerator";
import { Plus, Trash2, Calendar, Layout, HelpCircle, FileSpreadsheet, RotateCcw } from "lucide-react";

interface AdminMatchesProps {
  matches: Match[];
  setMatches: (matches: Match[]) => void;
  athletes: Athlete[];
  brackets: Record<string, Bracket>;
  editingMatch: Match | null;
  setEditingMatch: (match: Match | null) => void;
  onTriggerToast: (msg: string, type?: "success" | "error" | "info") => void;
  onClearMatches: () => void;
  onAutoFillCode: (court: string, date: string) => string;
  currentUserRole?: string;
}

export default function AdminMatches({
  matches,
  setMatches,
  athletes,
  brackets,
  editingMatch,
  setEditingMatch,
  onTriggerToast,
  onClearMatches,
  onAutoFillCode,
  currentUserRole,
}: AdminMatchesProps) {
  const [matchDate, setMatchDate] = useState(new Date().toISOString().slice(0, 10));
  const [matchCourt, setMatchCourt] = useState("1");
  const [matchCode, setMatchCode] = useState("");
  const [matchType, setMatchType] = useState<"Đối kháng" | "Quyền">("Đối kháng");

  // Selection inputs
  const [selectedCat, setSelectedCat] = useState("");
  const [selectedAge, setSelectedAge] = useState("");

  const [teamBlue, setTeamBlue] = useState("");
  const [athleteBlue, setAthleteBlue] = useState("");
  const [teamRed, setTeamRed] = useState("");
  const [athleteRed, setAthleteRed] = useState("");

  const [roundBadge, setRoundBadge] = useState("");

  // Extract list of all teams
  const uniqueTeams = Array.from(new Set(athletes.map((a) => a.team))).sort();

  // Categories and ages matching the selected type
  const availableCats = Array.from(
    new Set(
      athletes
        .filter((a) => {
          const key = getCompetitionKey(a.cat);
          const isQuyen = key.includes("quyen") || key.includes("poomsae");
          return matchType === "Quyền" ? isQuyen : !isQuyen;
        })
        .map((a) => normalizeCompetitionField(a.cat, "cat"))
    )
  ).sort();

  const availableAges = Array.from(
    new Set(athletes.filter((a) => normalizeCompetitionField(a.cat, "cat") === selectedCat).map((a) => normalizeCompetitionField(a.age, "age")))
  ).sort();

  // Sync state with editingMatch
  useEffect(() => {
    if (editingMatch) {
      setMatchDate(editingMatch.date);
      setMatchCourt(editingMatch.court);
      setMatchCode(editingMatch.code);
      setMatchType(editingMatch.type as any);
      setSelectedCat(editingMatch.title);
      setSelectedAge(editingMatch.age);
      setTeamRed(editingMatch.teamA);
      setAthleteRed(editingMatch.athleteA);
      setTeamBlue(editingMatch.teamB);
      setAthleteBlue(editingMatch.athleteB);
    } else {
      resetForm();
    }
  }, [editingMatch]);

  // Handle auto code suggestion on court or date changes
  useEffect(() => {
    if (!editingMatch) {
      const suggest = onAutoFillCode(matchCourt, matchDate);
      setMatchCode(suggest);
    }
  }, [matchCourt, matchDate, editingMatch]);

  // Autofill players list based on selected team & category
  const playersRed = athletes.filter(
    (a) =>
      a.team === teamRed &&
      (!selectedCat || getCompetitionKey(a.cat) === getCompetitionKey(selectedCat)) &&
      (!selectedAge || getCompetitionKey(a.age) === getCompetitionKey(selectedAge))
  );

  const playersBlue = athletes.filter(
    (a) =>
      a.team === teamBlue &&
      (!selectedCat || getCompetitionKey(a.cat) === getCompetitionKey(selectedCat)) &&
      (!selectedAge || getCompetitionKey(a.age) === getCompetitionKey(selectedAge))
  );

  // Auto fill athlete selections if team changes
  useEffect(() => {
    if (playersRed.length > 0 && !athleteRed) {
      setAthleteRed(playersRed[0].name);
    }
  }, [teamRed, selectedCat, selectedAge]);

  useEffect(() => {
    if (playersBlue.length > 0 && !athleteBlue) {
      setAthleteBlue(playersBlue[0].name);
    }
  }, [teamBlue, selectedCat, selectedAge]);

  // Search round badge when code is entered
  useEffect(() => {
    if (!matchCode.trim()) {
      setRoundBadge("");
      return;
    }
    let foundRound = "";
    Object.entries(brackets).forEach(([bracketName, b]) => {
      // Find matching code within brackets
      walkBracketMatches(b, (matchNode, side, roundIdx) => {
        if (String(matchNode.id).trim() === matchCode.trim()) {
          foundRound = side === "final" ? "Chung kết" : getRoundName(b.leftBracket?.[roundIdx]?.length || b.rightBracket?.[roundIdx]?.length);
        }
      });
    });
    setRoundBadge(foundRound);
  }, [matchCode, brackets]);

  const handleAutoFillFromBracket = (targetCode?: string, silent = false) => {
    const code = (targetCode !== undefined ? targetCode : matchCode).trim();
    if (!code) return;

    let possibleNodes: { node: any; catKey: string; bracketName: string }[] = [];

    Object.entries(brackets).forEach(([bracketName, b]) => {
      // Filter out wrong court/date if bracket has scheduled dates
      const bDate = b.matchDate || b.scheduleDate;
      if (bDate && bDate !== matchDate) return;
      const bCourt = (b.court || b.scheduleCourt || "").replace(/sân\s*/i, "").trim();
      if (bCourt && bCourt !== matchCourt) return;

      walkBracketMatches(b, (matchNode) => {
        if (String(matchNode.id).trim() === code) {
          possibleNodes.push({ node: matchNode, catKey: getCompetitionKey(bracketName), bracketName });
        }
      });
    });

    if (possibleNodes.length === 1) {
      const { node, bracketName } = possibleNodes[0];
      const splitted = splitCompetitionLabel(bracketName);

      setSelectedCat(splitted.cat);
      setSelectedAge(splitted.age);

      if (node.p1) {
        setTeamBlue(node.p1.unit);
        setAthleteBlue(node.p1.name);
      } else {
        setTeamBlue("");
        setAthleteBlue("");
      }
      if (node.p2) {
        setTeamRed(node.p2.unit);
        setAthleteRed(node.p2.name);
      } else {
        setTeamRed("");
        setAthleteRed("");
      }
      if (!silent) {
        onTriggerToast(`Đã tự động nạp VĐV từ sơ đồ nhánh "${bracketName}"!`, "success");
      }
    } else if (possibleNodes.length > 1) {
      if (!silent) {
        onTriggerToast(`Mã trận ${code} có mặt ở ${possibleNodes.length} sơ đồ. Vui lòng chọn bên dưới để lọc chính xác!`, "info");
      }
    } else {
      // Look globally
      let globalNodes: { node: any; bracketName: string }[] = [];
      Object.entries(brackets).forEach(([bracketName, b]) => {
        walkBracketMatches(b, (matchNode) => {
          if (String(matchNode.id).trim() === code) {
            globalNodes.push({ node: matchNode, bracketName });
          }
        });
      });
      if (globalNodes.length > 0) {
        const { node, bracketName } = globalNodes[0];
        const splitted = splitCompetitionLabel(bracketName);

        setSelectedCat(splitted.cat);
        setSelectedAge(splitted.age);

        if (node.p1) {
          setTeamBlue(node.p1.unit);
          setAthleteBlue(node.p1.name);
        } else {
          setTeamBlue("");
          setAthleteBlue("");
        }
        if (node.p2) {
          setTeamRed(node.p2.unit);
          setAthleteRed(node.p2.name);
        } else {
          setTeamRed("");
          setAthleteRed("");
        }
        if (!silent) {
          const listStr = globalNodes.map(g => `Sơ đồ ${g.bracketName}`).join(", ");
          onTriggerToast(`Đã tự động nạp VĐV (mã trận này tìm thấy ở: ${listStr})`, "info");
        }
      } else {
        if (!silent) {
          onTriggerToast(`Không tìm thấy trận nào ứng với mã ${code} trên sơ đồ.`, "info");
        }
      }
    }
  };

  // Find all match nodes in brackets that have a valid id (match code) but do not exist in matches state yet
  const getUnscheduledMatchesFromBrackets = () => {
    const list: { id: string; bracketName: string; p1: any; p2: any }[] = [];
    Object.entries(brackets).forEach(([bracketName, b]) => {
      // Filter by date / court if set on bracket
      const bDate = b.matchDate || b.scheduleDate;
      if (bDate && bDate !== matchDate) return;
      const bCourt = (b.court || b.scheduleCourt || "").replace(/sân\s*/i, "").trim();
      if (bCourt && bCourt !== matchCourt) return;

      walkBracketMatches(b, (matchNode) => {
        const idStr = String(matchNode.id).trim();
        if (idStr && idStr !== "0" && idStr !== "") {
          const alreadyExists = matches.some((m) => m.code === idStr && m.date === matchDate && m.court === matchCourt);
          if (!alreadyExists && matchNode.p1 && matchNode.p2) {
            list.push({
              id: idStr,
              bracketName,
              p1: matchNode.p1,
              p2: matchNode.p2
            });
          }
        }
      });
    });

    return list.sort((a, b) => {
      const numA = parseInt(a.id, 10);
      const numB = parseInt(b.id, 10);
      if (Number.isFinite(numA) && Number.isFinite(numB)) {
        return numA - numB;
      }
      return a.id.localeCompare(b.id);
    });
  };

  const handleSelectItemToLoad = (item: { id: string; bracketName: string; p1: any; p2: any }) => {
    setMatchCode(item.id);
    const splitted = splitCompetitionLabel(item.bracketName);
    
    // Auto change matchType based on category key
    const bKey = getCompetitionKey(item.bracketName);
    const isPoomsae = bKey.includes("quyen") || bKey.includes("poomsae");
    setMatchType(isPoomsae ? "Quyền" : "Đối kháng");
    
    setSelectedCat(splitted.cat);
    setSelectedAge(splitted.age);

    if (item.p1) {
      setTeamBlue(item.p1.unit);
      setAthleteBlue(item.p1.name);
    } else {
      setTeamBlue("");
      setAthleteBlue("");
    }

    if (item.p2) {
      setTeamRed(item.p2.unit);
      setAthleteRed(item.p2.name);
    } else {
      setTeamRed("");
      setAthleteRed("");
    }

    onTriggerToast(`Đã nạp nhanh trận số ${item.id} (${item.p1?.name} vs ${item.p2?.name})`, "success");
  };

  const handleSaveMatch = () => {
    if (!matchCode.trim() || !athleteRed || !athleteBlue || !matchDate) {
      onTriggerToast("Vui lòng nhập đủ Mã trận, VĐV Đỏ & Xanh, và Ngày thi đấu!", "error");
      return;
    }

    // Verify duplicate code on same court/date
    const duplicate = matches.find(
      (m) =>
        m.id !== (editingMatch?.id || "") &&
        m.date === matchDate &&
        m.court === matchCourt &&
        m.code === matchCode
    );
    if (duplicate) {
      onTriggerToast(`Lỗi: Mã trận ${matchCode} đã có trên Sân ${matchCourt} cùng ngày!`, "error");
      return;
    }

    const title = selectedCat || "Hạng tự do";
    const age = selectedAge || "";

    const newMatchData: Match = {
      id: editingMatch?.id || `match-${Date.now()}`,
      date: matchDate,
      court: matchCourt,
      code: matchCode,
      type: matchType,
      title,
      age,
      teamA: teamRed,
      athleteA: athleteRed,
      teamB: teamBlue,
      athleteB: athleteBlue,
      score1: editingMatch?.score1 || 0,
      score2: editingMatch?.score2 || 0,
      status: editingMatch?.status || "WAIT",
      assignedRefs: editingMatch?.assignedRefs || [],
      scheduleCategory: getCompetitionLabel(title, age),
      scheduleRound: roundBadge || undefined,
    };

    if (editingMatch) {
      setMatches(matches.map((m) => (m.id === editingMatch.id ? newMatchData : m)));
      onTriggerToast(`Đã cập nhật trận đấu ${matchCode}!`, "success");
      setEditingMatch(null);
    } else {
      setMatches([...matches, newMatchData]);
      onTriggerToast(`Đã thêm trận đấu ${matchCode} vào Sân ${matchCourt}!`, "success");
      
      // Auto suggestion for next match
      const nextCode = String(parseInt(matchCode, 10) + 1);
      setMatchCode(nextCode);
    }
  };

  const resetForm = () => {
    setEditingMatch(null);
    setTeamRed("");
    setAthleteRed("");
    setTeamBlue("");
    setAthleteBlue("");
    setRoundBadge("");
    
    // Auto suggestion
    const suggest = onAutoFillCode(matchCourt, matchDate);
    setMatchCode(suggest);
  };

  const handleExcelExport = () => {
    if (matches.length === 0) {
      onTriggerToast("Chưa có danh sách trận đấu nào để xuất Excel!", "error");
      return;
    }

    const dataRows = [
      ["Ngày Thi Đấu", "Sân", "Mã Trận", "Nội Dung / Hạng Cân", "Nhóm vòng", "VĐV Đỏ", "Đơn Vị Đỏ", "Điểm Đỏ", "Điểm Xanh", "VĐV Xanh", "Đơn Vị Xanh", "Trạng Thái", "Kết Quả"],
    ];

    matches
      .slice()
      .sort((a, b) => parseInt(a.court) - parseInt(b.court) || parseInt(a.code) - parseInt(b.code))
      .forEach((m) => {
        let result = "";
        if (m.status === "DONE") {
          result = m.score1 > m.score2 ? "Đỏ thắng" : m.score2 > m.score1 ? "Xanh thắng" : "Hòa";
        }
        const stateStr = m.status === "DONE" ? "Đã xong" : m.status === "LIVE" ? "Đang đấu" : m.status === "WAIT" ? "Chuẩn bị" : "Chờ xếp";
        dataRows.push([
          m.date.split("-").reverse().join("/"),
          `Sân ${m.court}`,
          m.code,
          `${m.type} | ${getCompetitionLabel(m.title, m.age)}`,
          m.scheduleRound || "Vòng loại",
          m.athleteA,
          m.teamA,
          String(m.score1),
          String(m.score2),
          m.athleteB,
          m.teamB,
          stateStr,
          result,
        ]);
      });

    const sheet = XLSX.utils.aoa_to_sheet(dataRows);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "KetQuaTaekwondo");
    XLSX.writeFile(book, `Taekwondo_Matches_Results_${new Date().toISOString().slice(0, 10)}.xlsx`);
    onTriggerToast("Đã tải xuống danh sách kết quả Excel thành công!", "success");
  };

  return (
    <div className="bg-slate-900/40 p-5 rounded-xl border border-slate-700/60 shadow-lg space-y-4">
      <h4 className="text-sm text-white font-bold pb-2 border-b border-slate-700 flex justify-between items-center">
        <span>{editingMatch ? "📝 Sửa Trận Đấu Sân" : "➕ Tạo Trận Đấu Mới"}</span>
        {roundBadge && (
          <span className="text-[10px] bg-amber-500/20 text-amber-400 font-bold px-2 py-0.5 rounded border border-amber-500/30">
            {roundBadge.toUpperCase()}
          </span>
        )}
      </h4>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <label className="text-[10px] text-slate-400 font-bold block mb-1">NGÀY THI ĐẤU</label>
          <input
            type="date"
            className="w-full bg-slate-950 text-white border border-slate-700 p-2.5 rounded-lg outline-none"
            value={matchDate}
            onChange={(e) => setMatchDate(e.target.value)}
          />
        </div>
        <div>
          <label className="text-[10px] text-slate-400 font-bold block mb-1">CHỌN SÂN</label>
          <select
            className="w-full bg-slate-950 text-white border border-slate-700 p-2.5 rounded-lg outline-none cursor-pointer font-bold disabled:opacity-55"
            value={matchCourt}
            onChange={(e) => setMatchCourt(e.target.value)}
          >
            <option value="1">Sân 1</option>
            <option value="2">Sân 2</option>
            <option value="3">Sân 3</option>
            <option value="4">Sân 4</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2 text-xs">
        <div className="col-span-2">
          <label className="text-[10px] text-slate-400 font-bold block mb-1">MÃ TRẬN</label>
          <div className="flex gap-1">
            <input
              type="text"
              pattern="\d*"
              className="flex-1 bg-slate-950 font-bold text-amber-400 text-center text-sm border border-slate-700 p-2.5 rounded-lg outline-none"
              placeholder="Ví dụ: 101"
              value={matchCode}
              onChange={(e) => {
                const val = e.target.value;
                setMatchCode(val);
                handleAutoFillFromBracket(val, true);
              }}
              onBlur={() => handleAutoFillFromBracket(matchCode, false)}
            />
            <button
              onClick={() => handleAutoFillFromBracket(matchCode, false)}
              title="Tìm kiếm & nạp từ sơ đồ nhánh"
              className="bg-slate-800 hover:bg-slate-700 text-slate-300 p-2.5 px-3 rounded-lg border border-slate-700 flex items-center justify-center transition"
            >
              <HelpCircle size={14} />
            </button>
          </div>
        </div>
        <div className="col-span-2">
          <label className="text-[10px] text-slate-400 font-bold block mb-1">HÌNH THỨC</label>
          <select
            className="w-full bg-slate-950 border border-slate-700 text-white p-2.5 rounded-lg cursor-pointer"
            value={matchType}
            onChange={(e: any) => {
              setMatchType(e.target.value);
              setSelectedCat("");
              setSelectedAge("");
            }}
          >
            <option value="Đối kháng">ĐỐI KHÁNG</option>
            <option value="Quyền">QUYỀN</option>
          </select>
        </div>
      </div>

      {/* SUGGESTED MATCHES FROM BRACKETS FOR QUICK SELECTION */}
      {(() => {
        const unscheduled = getUnscheduledMatchesFromBrackets();
        if (unscheduled.length === 0) return null;
        return (
          <div className="bg-slate-950/60 p-3 rounded-lg border border-slate-800 text-[10px] space-y-2">
            <span className="text-amber-400 font-extrabold uppercase tracking-wider block">
              💡 GỢI Ý TRẬN CHỜ TRÊN SÂN {matchCourt} (NẠP NHANH TRONG 1-CLICK):
            </span>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
              {unscheduled.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectItemToLoad(item)}
                  className="bg-slate-900 border border-slate-800 hover:border-amber-400/40 hover:bg-slate-850 text-slate-300 hover:text-white p-1.5 px-2 rounded-lg flex items-center gap-1.5 cursor-pointer max-w-full text-left font-sans"
                >
                  <span className="font-extrabold text-amber-400 shrink-0">#{item.id}</span>
                  <span className="truncate">{item.p1?.name} vs {item.p2?.name}</span>
                </button>
              ))}
            </div>
          </div>
        );
      })()}

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <label className="text-[10px] text-slate-400 font-bold block mb-1">NỘI DUNG</label>
          <select
            className="w-full bg-slate-950 border border-slate-700 text-white p-2.5 rounded-lg"
            value={selectedCat}
            onChange={(e) => {
              setSelectedCat(e.target.value);
              setSelectedAge("");
            }}
          >
            <option value="">-- Chọn nội dung --</option>
            {availableCats.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-[10px] text-slate-400 font-bold block mb-1">NHÓM TUỔI</label>
          <select
            className="w-full bg-slate-950 border border-slate-700 text-white p-2.5 rounded-lg"
            value={selectedAge}
            onChange={(e) => setSelectedAge(e.target.value)}
            disabled={!selectedCat}
          >
            <option value="">-- Tất cả tuổi --</option>
            {availableAges.map((a) => (
              <option key={a} value={a}>
                {a ? `${a}` : "Mặc định"}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ATHLETE SELECTIONS */}
      <div className="grid grid-cols-2 gap-3 pt-2">
        {/* GREEN (XANH) */}
        <div className="border border-blue-500/20 bg-blue-500/5 p-3 rounded-xl space-y-2">
          <label className="text-[10px] text-blue-400 font-extrabold uppercase tracking-wide block">
            🟦 GÓC XANH
          </label>
          <select
            className="w-full bg-slate-950 border border-slate-700 text-slate-200 text-xs p-2 rounded-lg"
            value={teamBlue}
            onChange={(e) => setTeamBlue(e.target.value)}
          >
            <option value="">-- Chọn đơn vị --</option>
            {uniqueTeams.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            className="w-full bg-slate-950 border border-slate-700 text-amber-400 font-bold text-xs p-2 rounded-lg"
            value={athleteBlue}
            onChange={(e) => setAthleteBlue(e.target.value)}
            disabled={!teamBlue}
          >
            <option value="">-- Chọn VĐV --</option>
            {playersBlue.map((a) => (
              <option key={a.id} value={a.name}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        {/* RED (ĐỎ) */}
        <div className="border border-rose-500/20 bg-rose-500/5 p-3 rounded-xl space-y-2">
          <label className="text-[10px] text-rose-400 font-extrabold uppercase tracking-wide block">
            🟥 GÓC ĐỎ
          </label>
          <select
            className="w-full bg-slate-950 border border-slate-700 text-slate-200 text-xs p-2 rounded-lg"
            value={teamRed}
            onChange={(e) => setTeamRed(e.target.value)}
          >
            <option value="">-- Chọn đơn vị --</option>
            {uniqueTeams.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            className="w-full bg-slate-950 border border-slate-700 text-amber-400 font-bold text-xs p-2 rounded-lg"
            value={athleteRed}
            onChange={(e) => setAthleteRed(e.target.value)}
            disabled={!teamRed}
          >
            <option value="">-- Chọn VĐV --</option>
            {playersRed.map((a) => (
              <option key={a.id} value={a.name}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex gap-2 pt-2">
        {editingMatch && (
          <button
            onClick={resetForm}
            className="flex-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 font-bold text-xs p-3.5 rounded-lg flex items-center justify-center gap-1 uppercase transition duration-150"
          >
            <RotateCcw size={13} /> Sửa Lại
          </button>
        )}
        <button
          onClick={handleSaveMatch}
          className={`flex-2 font-bold text-xs p-3.5 rounded-lg flex items-center justify-center gap-2 uppercase shadow-lg transition duration-200 ${
            editingMatch ? "bg-amber-500 text-slate-950 hover:bg-amber-400" : "bg-rose-600 hover:bg-rose-500 text-white"
          }`}
        >
          <Plus size={14} /> {editingMatch ? "Cập Nhật Trận đấu" : "Tạo Trận Đấu Sân"}
        </button>
      </div>

      <hr className="border-slate-800 my-4" />

      <div className="space-y-2">
        <button
          onClick={handleExcelExport}
          className="w-full bg-emerald-600/10 hover:bg-emerald-600/20 border border-emerald-500/30 text-emerald-400 font-bold text-xs uppercase p-3 rounded-lg flex items-center justify-center gap-2 transition"
        >
          <FileSpreadsheet size={14} /> Xuất Kết Quả Thi Đấu (EXCEL)
        </button>

        {currentUserRole === "admin" && (
          <button
            onClick={onClearMatches}
            className="w-full border border-rose-500/20 hover:bg-rose-500/10 text-rose-400 font-bold text-xs uppercase p-3 rounded-lg flex items-center justify-center gap-2 transition"
          >
            <Trash2 size={13} /> Xóa Toàn Bộ Trận (Reset Ngày Mới)
          </button>
        )}
      </div>
    </div>
  );
}
