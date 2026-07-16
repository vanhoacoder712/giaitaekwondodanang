import React, { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import { Bracket, Athlete, Participant, MatchNode, ScheduleItem } from "../types";
import { 
  getCompetitionLabel, 
  getCompetitionKey, 
  compareCompetitionLabels,
  isTeamCompetitionLabel,
  splitCompetitionLabel 
} from "../utils/vietnamese";
import { 
  getNextPowerOf2, 
  getSeedingMap, 
  generateRounds,
  walkBracketMatches 
} from "../utils/bracketGenerator";
import { 
  getSmartScheduleCategoryMetas, 
  assignCategoriesToCourts, 
  collectScheduleMatchesForBracket, 
  buildRestAwareCourtSequence, 
  getRoundPhaseLabel 
} from "../utils/scheduler";
import { Play, Sparkles, Save, ShieldAlert, Cpu, Calendar, CheckSquare, Settings, FileSpreadsheet, Eye, Printer, Loader2, Edit2, X, Check, Trash2, Plus } from "lucide-react";

interface AdminSchemaProps {
  athletes: Athlete[];
  setAthletes?: React.Dispatch<React.SetStateAction<Athlete[]>>;
  brackets: Record<string, Bracket>;
  setBrackets: (brackets: Record<string, Bracket>) => void;
  onTriggerToast: (msg: string, type?: "success" | "error" | "info") => void;
  onSelectCategoryForView: (catName: string) => void;
  onExportSavedBracketsPDF: (keys: string[]) => void;
  onDrawnCategory: (catName: string, bracket: Bracket) => void;
}

export default function AdminSchema({
  athletes,
  setAthletes,
  brackets,
  setBrackets,
  onTriggerToast,
  onSelectCategoryForView,
  onExportSavedBracketsPDF,
  onDrawnCategory,
}: AdminSchemaProps) {
  // 1. Selector states
  const [selectedCatKey, setSelectedCatKey] = useState("");
  const [schemaCategoryFilter, setSchemaCategoryFilter] = useState<"all" | "u12" | "u15" | "u18" | "quyen">("all");
  const [seedSelections, setSeedSelections] = useState<Record<string, string>>({}); // athleteId -> seed string

  // 4. Draft Draw & Verification states
  const [draftBracket, setDraftBracket] = useState<Bracket | null>(null);
  const [verifiedAthletes, setVerifiedAthletes] = useState<Record<string, boolean>>({});

  // Inline athlete editing states
  const [editingAthleteId, setEditingAthleteId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [editingUnit, setEditingUnit] = useState("");

  // Manual athlete assignment states
  const [newAthName, setNewAthName] = useState("");
  const [newAthTeam, setNewAthTeam] = useState("");

  // 2. Schedule states
  const [scheduleDate, setScheduleDate] = useState(new Date().toISOString().slice(0, 10));
  const [useCourt1, setUseCourt1] = useState(true);
  const [useCourt2, setUseCourt2] = useState(true);
  const [useCourt3, setUseCourt3] = useState(false);
  const [useCourt4, setUseCourt4] = useState(false);
  const [scheduleCategoryKeys, setScheduleCategoryKeys] = useState<string[]>([]);
  const [schedulePreview, setSchedulePreview] = useState<any[]>([]);
  const [scheduleWarnings, setScheduleWarnings] = useState<string[]>([]);

  // 3. Selection Brackets Manager for unified PDF packaging
  const [selectedDrawsForPDF, setSelectedDrawsForPDF] = useState<string[]>([]);

  // Identify all categories inside athletes database
  const categoryMap: Record<string, { label: string; key: string; athletes: Athlete[] }> = {};
  athletes.forEach((ath) => {
    const label = getCompetitionLabel(ath.cat, ath.age);
    const key = getCompetitionKey(label);
    if (!categoryMap[key]) {
      categoryMap[key] = { label, key, athletes: [] };
    }
    categoryMap[key].athletes.push(ath);
  });

  const uniqueCategories = Object.values(categoryMap).sort((a, b) =>
    compareCompetitionLabels(a.label, b.label)
  );

  const filteredUniqueCategories = uniqueCategories.filter((c) => {
    if (schemaCategoryFilter === "all") return true;
    const norm = c.label.toLowerCase();
    if (schemaCategoryFilter === "u12") {
      return norm.includes("u12") || norm.includes("u14");
    }
    if (schemaCategoryFilter === "u15") {
      return norm.includes("u15") || norm.includes("u17");
    }
    if (schemaCategoryFilter === "u18") {
      return norm.includes("u18") || norm.includes("trẻ");
    }
    if (schemaCategoryFilter === "quyen") {
      return norm.includes("quyen") || norm.includes("quyền") || norm.includes("poomsae");
    }
    return true;
  });

  const selectedCategory = uniqueCategories.find((c) => c.key === selectedCatKey);

  // Sync / initialize verified athletes status when selected category changes
  useEffect(() => {
    if (selectedCategory) {
      const initial: Record<string, boolean> = {};
      selectedCategory.athletes.forEach((ath) => {
        initial[ath.id] = false;
      });
      setVerifiedAthletes(initial);
      setDraftBracket(null);
    } else {
      setVerifiedAthletes({});
      setDraftBracket(null);
    }
  }, [selectedCatKey]);

  // Initialize selected draws with completed ones
  useEffect(() => {
    const list = Object.keys(brackets).filter((k) => brackets[k].finalMatch?.winner);
    setSelectedDrawsForPDF(list);
    setScheduleCategoryKeys(Object.keys(brackets));
  }, [brackets]);

  const handleSaveAthleteEdit = (athleteId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!editingName.trim() || !editingUnit.trim()) {
      return;
    }
    if (setAthletes) {
      setAthletes((prev) =>
        prev.map((ath) => {
          if (ath.id === athleteId) {
            return { ...ath, name: editingName.trim(), team: editingUnit.trim() };
          }
          return ath;
        })
      );
    }
    setEditingAthleteId(null);
  };

  // Handle manual athlete adding
  const handleAddAthleteManually = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCategory) return;
    if (!newAthName.trim() || !newAthTeam.trim()) {
      onTriggerToast("Vui lòng nhập đầy đủ Tên VĐV và Đoàn/Đơn vị!", "error");
      return;
    }

    // Get the first athlete in the selected category to duplicate its cat and age
    const sampleAth = selectedCategory.athletes[0];
    const catVal = sampleAth ? sampleAth.cat : "Chung";
    const ageVal = sampleAth ? sampleAth.age : "";

    const newAth: Athlete = {
      id: `ath-manual-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      name: newAthName.trim(),
      team: newAthTeam.trim().toUpperCase(),
      cat: catVal,
      age: ageVal,
    };

    if (setAthletes) {
      setAthletes((prev) => [...prev, newAth]);
      onTriggerToast(`Đã thêm thành công VĐV ${newAth.name} vào nội dung ${selectedCategory.label}!`, "success");
      setNewAthName("");
      setNewAthTeam("");
    }
  };

  // Handle manual athlete deletion
  const handleDeleteAthlete = (athleteId: string, name: string) => {
    if (setAthletes) {
      setAthletes((prev) => prev.filter((a) => a.id !== athleteId));
      onTriggerToast(`Đã xóa vận động viên "${name}" thành công!`, "success");
      
      // Clear seed selection if any
      if (seedSelections[athleteId]) {
        setSeedSelections((prev) => {
          const cloned = { ...prev };
          delete cloned[athleteId];
          return cloned;
        });
      }
    }
  };

  // Handle draft draw generation
  const handleGenerateBracketDraft = () => {
    if (!selectedCategory) {
      onTriggerToast("Vui lòng chọn một nội dung thi đấu!", "error");
      return;
    }
    const categoryAthletes = selectedCategory.athletes;
    if (categoryAthletes.length < 2) {
      onTriggerToast("Không đủ điều kiện bốc thăm (Nội dung phải có từ 2 VĐV trở lên)!", "error");
      return;
    }

    onTriggerToast(`Bắt đầu bốc thăm ngẫu nhiên nháp & xếp hạt giống cho "${selectedCategory.label}"...`, "info");

    // Partition athletes into seeds & pools
    const seeds: Record<string, Athlete> = {};
    const unseeded: Athlete[] = [];

    categoryAthletes.forEach((ath) => {
      const matchSeed = seedSelections[ath.id];
      if (matchSeed) {
        seeds[matchSeed] = ath;
      } else {
        unseeded.push(ath);
      }
    });

    // Shuffle unseeded list
    unseeded.sort(() => Math.random() - 0.5);

    // Create participant list combining seeds and unseeded pools
    const orderedList: Participant[] = [];
    const seedIndices = [1, 2, 3, 4];
    seedIndices.forEach((sNum) => {
      const seedAth = seeds[String(sNum)];
      if (seedAth) {
        orderedList.push({
          id: seedAth.id,
          name: seedAth.name,
          unit: seedAth.team,
          category: selectedCategory.label,
          categoryKey: selectedCategory.key,
          isSeed: true,
          seedNum: sNum,
        });
      } else if (unseeded.length > 0) {
        const fallback = unseeded.shift()!;
        orderedList.push({
          id: fallback.id,
          name: fallback.name,
          unit: fallback.team,
          category: selectedCategory.label,
          categoryKey: selectedCategory.key,
        });
      }
    });

    // Append remaining unseeded items
    unseeded.forEach((fallback) => {
      orderedList.push({
        id: fallback.id,
        name: fallback.name,
        unit: fallback.team,
        category: selectedCategory.label,
        categoryKey: selectedCategory.key,
      });
    });

    const isQuyen = (selectedCategory.key.toLowerCase().includes("quyen") || 
                    selectedCategory.label.toLowerCase().includes("quyền") || 
                    selectedCategory.label.toLowerCase().includes("poomsae")) && 
                    !(selectedCategory.key.toLowerCase().includes("ca nhan") ||
                      selectedCategory.key.toLowerCase().includes("canhan") ||
                      selectedCategory.label.toLowerCase().includes("cá nhân") ||
                      selectedCategory.label.toLowerCase().includes("ca nhan"));

    let size = getNextPowerOf2(orderedList.length);
    let slots = new Array<Participant | null>(size).fill(null);

    if (isQuyen) {
      // 1. Group by unit
      const unitMap: Record<string, Athlete[]> = {};
      categoryAthletes.forEach((ath) => {
        const uKey = (ath.team || "").trim().toUpperCase();
        if (!unitMap[uKey]) {
          unitMap[uKey] = [];
        }
        unitMap[uKey].push(ath);
      });

      // 2. Sort units by size descending (largest teams first)
      const sortedUnits = Object.entries(unitMap).sort((a, b) => b[1].length - a[1].length);

      // 3. Define groups and target sizes
      // Split into groups of strictly at most 4 athletes
      const N = categoryAthletes.length;
      const maxInGroup = 4;
      const G = Math.ceil(N / maxInGroup);

      const groups: { targetSize: number; members: Athlete[] }[] = [];
      for (let i = 0; i < G; i++) {
        // Groups before the last one get exactly 4 members, the last group gets the remainder
        const targetSize = i < G - 1 ? 4 : (N - (G - 1) * 4);
        groups.push({ targetSize, members: [] });
      }

      // 4. Distribute athletes greedily & randomly
      // Assign athletes to eligible groups. Score groups by counting same-team members.
      // Gather all best scoring groups and choose one randomly to enforce true randomized draw paths.
      sortedUnits.forEach(([unitName, aths]) => {
        const remainingAths = [...aths].sort(() => Math.random() - 0.5);
        remainingAths.forEach((ath) => {
          let minScore = Infinity;
          let bestGroupIndices: number[] = [];

          for (let i = 0; i < G; i++) {
            const gp = groups[i];
            if (gp.members.length < gp.targetSize) {
              const score = gp.members.filter((m) => (m.team || "").trim().toUpperCase() === unitName).length;
              if (score < minScore) {
                minScore = score;
                bestGroupIndices = [i];
              } else if (score === minScore) {
                bestGroupIndices.push(i);
              }
            }
          }

          if (bestGroupIndices.length > 0) {
            // Randomly select one of the tied best-performing groups
            const pickIdx = bestGroupIndices[Math.floor(Math.random() * bestGroupIndices.length)];
            groups[pickIdx].members.push(ath);
          }
        });
      });

      // 5. Place group members into blocks of size 4 in slots
      const numSlotsNeeded = G * 4;
      const customSize = getNextPowerOf2(numSlotsNeeded);
      const customSlots = new Array<Participant | null>(customSize).fill(null);

      for (let g = 0; g < G; g++) {
        // Shuffle within the group so match order is random
        const members = [...groups[g].members].sort(() => Math.random() - 0.5);
        for (let mIdx = 0; mIdx < 4; mIdx++) {
          if (mIdx < members.length) {
            const ath = members[mIdx];
            customSlots[g * 4 + mIdx] = {
              id: ath.id,
              name: ath.name,
              unit: ath.team,
              category: selectedCategory.label,
              categoryKey: selectedCategory.key,
            };
          } else {
            customSlots[g * 4 + mIdx] = null;
          }
        }
      }

      slots = customSlots;
      size = customSize;
    } else {
      const seedPositions = getSeedingMap(size);
      for (let u = 0; u < orderedList.length; u++) {
        slots[seedPositions.indexOf(u)] = orderedList[u];
      }
    }

    // Split into left and right brackets
    const firstRoundLeft: MatchNode[] = [];
    const firstRoundRight: MatchNode[] = [];

    const half = slots.length / 2;
    for (let j = 0; j < half; j += 2) {
      const matchL: MatchNode = {
        id: "",
        p1: slots[j],
        p2: slots[j + 1],
      };
      // Auto bye handling
      if (matchL.p1 && !matchL.p2) matchL.winner = matchL.p1;
      else if (!matchL.p1 && matchL.p2) matchL.winner = matchL.p2;
      firstRoundLeft.push(matchL);

      const matchR: MatchNode = {
        id: "",
        p1: slots[half + j],
        p2: slots[half + j + 1],
      };
      // Auto bye handling
      if (matchR.p1 && !matchR.p2) matchR.winner = matchR.p1;
      else if (!matchR.p1 && matchR.p2) matchR.winner = matchR.p2;
      firstRoundRight.push(matchR);
    }

    const leftTree = generateRounds(firstRoundLeft);
    const rightTree = generateRounds(firstRoundRight);

    const bPayload: Bracket = {
      tourName: brackets[selectedCategory.label]?.tourName || "TKD CÚP CÁC CLB",
      tourTimeLoc: brackets[selectedCategory.label]?.tourTimeLoc || "",
      matchDate: scheduleDate,
      court: `Sân 1`,
      count: String(orderedList.length),
      leftBracket: leftTree,
      rightBracket: rightTree,
      finalMatch: { id: "", p1: null, p2: null, winner: null },
      autoMatchCodesDisabled: true,
      manualMatchCodes: false,
    };

    setDraftBracket(bPayload);
    onTriggerToast(`Đã tạo bản nháp sơ đồ bốc thăm  (${orderedList.length} VĐV). Xem trước và bấm LƯU SƠ ĐỒ CHÍNH THỨC!`, "info");
  };

  const handleSaveOfficialBracket = () => {
    if (!selectedCategory || !draftBracket) {
      onTriggerToast("Không tìm thấy sơ đồ bản nháp để lưu!", "error");
      return;
    }
    onDrawnCategory(selectedCategory.label, draftBracket);
    onSelectCategoryForView(selectedCategory.label);
    onTriggerToast(`Lưu chính thức sơ đồ bốc thăm hạng cân "${selectedCategory.label}" thành công!`, "success");
    setDraftBracket(null);
  };

  // Select all completed ones
  const selectCompletedCategories = () => {
    const list = Object.keys(brackets).filter((k) => brackets[k].finalMatch?.winner);
    setSelectedDrawsForPDF(list);
    onTriggerToast(`Đã tự động chọn ${list.length} sơ đồ đã kết luận để kết xuất PDF!`, "info");
  };

  // Toggle selection
  const toggleDrawSelection = (key: string) => {
    if (selectedDrawsForPDF.includes(key)) {
      setSelectedDrawsForPDF(selectedDrawsForPDF.filter((k) => k !== key));
    } else {
      setSelectedDrawsForPDF([...selectedDrawsForPDF, key]);
    }
  };

  // Triggers smart scheduling recommendations
  const handleSmartSchedulePreview = () => {
    const chosenCourts: number[] = [];
    if (useCourt1) chosenCourts.push(1);
    if (useCourt2) chosenCourts.push(2);
    if (useCourt3) chosenCourts.push(3);
    if (useCourt4) chosenCourts.push(4);

    if (chosenCourts.length === 0) {
      onTriggerToast("Vui lòng chọn ít nhất một sân hoạt động!", "error");
      return;
    }
    if (scheduleCategoryKeys.length === 0) {
      onTriggerToast("Vui lòng tích chọn nội dung cần cấp mã trong danh mục!", "error");
      return;
    }

    const metas = getSmartScheduleCategoryMetas(scheduleCategoryKeys, brackets);
    const courtPlan = assignCategoriesToCourts(metas, chosenCourts);

    const courtQueues: Record<number, any[]> = {};
    chosenCourts.forEach((c) => (courtQueues[c] = []));

    metas.forEach((meta, orderIdx) => {
      const courtNum = courtPlan[meta.key];
      const matchNodes = collectScheduleMatchesForBracket(meta.key, brackets[meta.key]);
      matchNodes.forEach((n) => {
        n.courtNum = courtNum;
        n.categoryOrder = orderIdx;
        n.participantCount = meta.participantCount;
        n.matchCount = meta.matchCount;
        courtQueues[courtNum].push(n);
      });
    });

    const finalRows: any[] = [];
    const finalWarnings: string[] = [];

    chosenCourts.forEach((cNum) => {
      const queue = courtQueues[cNum];
      const res = buildRestAwareCourtSequence(queue);

      res.warnings.forEach((w) => {
        finalWarnings.push(
          `Sân ${cNum}: Nội dung ${w.category} (${w.roundName}) thiếu rest-gap nghỉ (chỉ có ${w.gap}/${w.required}). Cần nghỉ bổ sung ${w.technicalBreakMinutes} phút.`
        );
      });

      const codesSet = new Set<string>();
      let cursor = 1;

      res.ordered.forEach((node, idx) => {
        let code = "";
        do {
          code = String(100 * cNum + cursor++);
        } while (codesSet.has(code));

        codesSet.add(code);

        finalRows.push({
          date: scheduleDate,
          code,
          court: `Sân ${cNum}`,
          courtNum: cNum,
          orderOnCourt: idx + 1,
          category: node.category,
          participantCount: node.participantCount,
          roundName: node.roundName,
          side: node.side,
          roundIndex: node.roundIndex,
          matchIndex: node.matchIndex,
          matchText: node.existingCode ? `(Giữ cũ mã ${node.existingCode})` : "Xếp mới",
        });
      });
    });

    setSchedulePreview(finalRows);
    setScheduleWarnings(finalWarnings);
    onTriggerToast("Đã lập lịch cấp mã thông minh. Vui lòng xem bảng gợi ý và bấm DUYỆT!", "info");
  };

  // Applies schedule codes back into brackets
  const handleApplyScheduleCodes = () => {
    if (schedulePreview.length === 0) {
      onTriggerToast("Chưa có lịch gợi ý để duyệt. Vui lòng lập lịch trước!", "error");
      return;
    }

    const updatedBrackets = { ...brackets };

    // Group schedule items by category
    const catGroups: Record<string, any[]> = {};
    schedulePreview.forEach((row) => {
      if (!catGroups[row.category]) {
        catGroups[row.category] = [];
      }
      catGroups[row.category].push(row);
    });

    Object.entries(catGroups).forEach(([catName, rows]) => {
      const b = updatedBrackets[catName];
      if (!b) return;

      const cloned = JSON.parse(JSON.stringify(b)) as Bracket;
      rows.forEach((row) => {
        let node: MatchNode | null = null;
        if (row.side === "left") {
          node = cloned.leftBracket?.[row.roundIndex]?.[row.matchIndex] || null;
        } else if (row.side === "right") {
          node = cloned.rightBracket?.[row.roundIndex]?.[row.matchIndex] || null;
        } else if (row.side === "final") {
          node = cloned.finalMatch || null;
        }

        if (node) {
          node.id = row.code;
          node.scheduleDate = row.date;
          node.scheduleCourt = row.court;
          node.scheduleRound = row.roundName;
        }
      });

      // Synchronize context onto main fields
      cloned.matchDate = scheduleDate;
      cloned.court = rows[0]?.court || cloned.court;
      cloned.scheduleDate = scheduleDate;
      cloned.scheduleCourt = rows[0]?.court || cloned.court;
      cloned.scheduledMatchCodes = true;
      cloned.autoMatchCodesDisabled = true;

      updatedBrackets[catName] = cloned;
    });

    setBrackets(updatedBrackets);
    setSchedulePreview([]);
    setScheduleWarnings([]);
    onTriggerToast(`Duyệt thành công! Đã cấp ${schedulePreview.length} mã trận lịch nghỉ an toàn vào sơ đồ!`, "success");
  };

  const handleExportScheduleExcel = () => {
    if (schedulePreview.length === 0) {
      onTriggerToast("Chưa có lịch để xuất Excel. Vui lòng lập lịch trước!", "error");
      return;
    }

    const aoa = [
      ["LỊCH THI ĐẤU & MÃ TRẬN"],
      [`Ngày thi đấu: ${scheduleDate.split("-").reverse().join("/")}`],
      [],
      ["Sân", "STT Thứ tự", "Mã Trận", "Nội Dung", "Nhóm Vòng", "Vòng", "Số VĐV"],
    ];

    schedulePreview
      .slice()
      .sort((a, b) => a.courtNum - b.courtNum || a.orderOnCourt - b.orderOnCourt)
      .forEach((row) => {
        aoa.push([
          row.court,
          String(row.orderOnCourt),
          row.code,
          row.category,
          getRoundPhaseLabel(row.roundName),
          row.roundName,
          String(row.participantCount),
        ]);
      });

    const sheet = XLSX.utils.aoa_to_sheet(aoa);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "SmartSchedule");
    XLSX.writeFile(book, `Lich_thi_dau_thong_minh_${scheduleDate}.xlsx`);
    onTriggerToast("Xuất lịch Excel thành công!", "success");
  };

  return (
    <div className="space-y-6">
      {/* 2. CHỌN HẠNG CÂN BỐC THĂM */}
      <div className="bg-slate-900/40 p-5 rounded-xl border border-slate-700/60 shadow-lg space-y-4">
        <div>
          <label className="text-xs text-amber-400 font-bold block uppercase tracking-wide mb-1.5">
            CHỌN NỘI DUNG / HẠNG CÂN ĐỂ RÀ SOÁT & BỐC THĂM
          </label>
          <div className="flex flex-wrap gap-1 mb-2.5">
            {[
              { id: "all", label: "Tất cả", color: "amber" },
              { id: "u12", label: "U12 / U14", color: "blue" },
              { id: "u15", label: "U15 / U17", color: "blue" },
              { id: "u18", label: "U18 / Trẻ", color: "blue" },
              { id: "quyen", label: "Quyền", color: "purple" },
            ].map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setSchemaCategoryFilter(btn.id as any)}
                className={`text-[9px] font-black uppercase p-1.5 px-2.5 rounded-lg transition border cursor-pointer ${
                  schemaCategoryFilter === btn.id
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
          <select
            className="w-full bg-slate-950 border border-slate-705 text-white rounded p-3 text-xs outline-none focus:border-blue-500 font-bold"
            value={selectedCatKey}
            onChange={(e) => {
              setSelectedCatKey(e.target.value);
              setSeedSelections({});
            }}
          >
            <option value="">-- Chọn Hạng cân/Nội dung --</option>
            {filteredUniqueCategories.map((c) => {
              const hasDraw = !!brackets[c.label];
              return (
                <option key={c.key} value={c.key} className={hasDraw ? "text-emerald-400 font-semibold" : ""}>
                  {hasDraw ? "✅ " : "⏳ "} {c.label} ({c.athletes.length} VĐV)
                </option>
              );
            })}
          </select>
        </div>

        {selectedCategory && (
          <div className="border border-slate-800 bg-slate-950/40 p-4 rounded-xl space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b border-slate-850 pb-2">
                <h5 className="text-[11px] font-extrabold text-amber-400 uppercase tracking-widest flex items-center gap-1.5">
                  📋 DANH SÁCH VĐV TRÊN HỆ THỐNG KHỚP HỒ SƠ ({selectedCategory.athletes.length} VĐV)
                </h5>
              </div>

              <div className="max-h-64 overflow-y-auto border border-slate-800 rounded-lg bg-slate-950/80">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-slate-400 border-b border-slate-850 font-semibold text-[10.5px]">
                      <th className="p-2.5 text-center w-[50px]">STT</th>
                      <th className="p-2.5 border-l border-slate-800 w-[120px]">Đoàn / Đơn vị</th>
                      <th className="p-2.5 border-l border-slate-800">Họ và Tên VĐV</th>
                      <th className="p-2.5 border-l border-slate-800 text-center w-[100px]">Xếp nhánh HG</th>
                      <th className="p-2.5 border-l border-slate-800 text-center w-[85px]">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedCategory.athletes
                      .slice()
                      .sort((a, b) => a.team.localeCompare(b.team, "vi"))
                      .map((athlete, idx) => {
                        const isEditing = editingAthleteId === athlete.id;
                        return (
                          <tr
                            key={athlete.id}
                            className="border-b border-slate-900 transition hover:bg-slate-900/30 font-medium"
                          >
                            <td className="p-2.5 text-center font-mono font-bold text-[11px] text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="p-2.5 border-l border-slate-850">
                              {isEditing ? (
                                <input
                                  type="text"
                                  className="w-full bg-slate-900 text-white font-bold text-xs p-1 px-1.5 rounded border border-blue-500 outline-none"
                                  value={editingUnit}
                                  onChange={(e) => setEditingUnit(e.target.value)}
                                />
                              ) : (
                                <span className="font-bold text-[11.5px] uppercase tracking-wide text-amber-500">
                                  {athlete.team}
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 border-l border-slate-850 text-slate-200">
                              {isEditing ? (
                                <input
                                  type="text"
                                  className="w-full bg-slate-900 text-white font-bold text-xs p-1 px-1.5 rounded border border-blue-500 outline-none"
                                  value={editingName}
                                  onChange={(e) => setEditingName(e.target.value)}
                                />
                              ) : (
                                <span className="font-semibold text-slate-100 text-xs">
                                  {athlete.name}
                                </span>
                              )}
                            </td>
                            {/* MANUAL BRANCH ASSIGNMENT (Seeding slots 1 to 4) */}
                            <td className="p-2 border-l border-slate-850 text-center">
                              <select
                                value={seedSelections[athlete.id] || ""}
                                onChange={(e) => setSeedSelections(prev => ({ ...prev, [athlete.id]: e.target.value }))}
                                className="bg-slate-900 text-yellow-400 border border-slate-800 rounded p-1 text-[10.5px] font-black w-24 outline-none cursor-pointer focus:border-yellow-500"
                              >
                                <option value="">Ngẫu nhiên</option>
                                <option value="1">Hạt Giống 1</option>
                                <option value="2">Hạt Giống 2</option>
                                <option value="3">Hạt Giống 3</option>
                                <option value="4">Hạt Giống 4</option>
                              </select>
                            </td>
                            <td className="p-2.5 border-l border-slate-850 text-center">
                              {isEditing ? (
                                <div className="flex gap-1 justify-center font-sans">
                                  <button
                                    type="button"
                                    onClick={(e) => handleSaveAthleteEdit(athlete.id, e)}
                                    className="p-1 text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 rounded cursor-pointer transition"
                                    title="Lưu"
                                  >
                                    <Check size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditingAthleteId(null);
                                    }}
                                    className="p-1 text-slate-400 hover:text-slate-300 hover:bg-slate-500/10 rounded cursor-pointer transition"
                                    title="Hủy"
                                  >
                                    <X size={13} />
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5 justify-center">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditingAthleteId(athlete.id);
                                      setEditingName(athlete.name);
                                      setEditingUnit(athlete.team);
                                    }}
                                    className="p-1 text-blue-400 hover:text-blue-300 hover:bg-blue-500/10 rounded cursor-pointer transition"
                                    title="Chỉnh sửa thông tin VĐV"
                                  >
                                    <Edit2 size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeleteAthlete(athlete.id, athlete.name);
                                    }}
                                    className="p-1 text-rose-400 hover:text-rose-350 hover:bg-rose-500/10 rounded cursor-pointer transition"
                                    title="Xóa vận động viên"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>

              {/* Form thêm vận động viên thủ công */}
              <form onSubmit={handleAddAthleteManually} className="bg-slate-950/60 p-3 rounded-lg border border-slate-800/80 space-y-2 mt-2">
                <span className="text-[10px] text-blue-400 font-extrabold uppercase tracking-widest block flex items-center gap-1">
                  <Plus size={11} /> Thêm vận động viên thủ công
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[9px] text-slate-400 uppercase tracking-wider block mb-1">Đoàn / Đơn vị</label>
                    <input
                      type="text"
                      placeholder="VD: GIA LAI, HÀ NỘI..."
                      value={newAthTeam}
                      onChange={(e) => setNewAthTeam(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 text-xs p-2 rounded text-white outline-none focus:border-blue-500 font-bold placeholder:text-slate-600 placeholder:font-normal"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] text-slate-400 uppercase tracking-wider block mb-1">Họ và Tên VĐV</label>
                    <input
                      type="text"
                      placeholder="VD: Nguyễn Văn A"
                      value={newAthName}
                      onChange={(e) => setNewAthName(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 text-xs p-2 rounded text-white outline-none focus:border-blue-500 font-bold placeholder:text-slate-600 placeholder:font-normal"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full py-1.5 bg-blue-600/20 hover:bg-blue-600/35 text-blue-300 font-bold text-[10.5px] rounded border border-blue-500/20 hover:border-blue-500/35 transition uppercase tracking-wider cursor-pointer"
                >
                  Thêm vào bảng lập sơ đồ
                </button>
              </form>
            </div>

            {/* ACTION DIRECTLY UNDERNEATH */}
            <div className="pt-2 border-t border-slate-850">
              <button
                type="button"
                onClick={handleGenerateBracketDraft}
                className="w-full p-3 bg-blue-600 hover:bg-blue-500 text-white font-black text-xs uppercase rounded-lg shadow-lg flex items-center justify-center gap-2 tracking-widest transition cursor-pointer"
              >
                <Cpu size={14} /> 🎲 BỐC THĂM VÀ TẠO SƠ ĐỒ NHÁNH
              </button>
            </div>

            {/* MINIMALIST CONTROLS BLOCK FOR SAVE & REDRAW */}
            {draftBracket && (
              <div className="border border-yellow-500/30 bg-yellow-500/5 p-4 rounded-xl space-y-3 mt-2 animate-fade-in">
                <div className="flex items-center justify-between border-b border-yellow-500/20 pb-2">
                  <span className="text-[11px] font-bold text-yellow-400 uppercase tracking-widest flex items-center gap-1.5">
                    <Sparkles size={13} className="animate-pulse" /> Sắp xếp nháp thành công!
                  </span>
                  <span className="text-[9px] text-yellow-500 bg-yellow-500/15 px-2 py-0.5 rounded border border-yellow-500/20 font-extrabold uppercase">
                    Chưa lưu
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleSaveOfficialBracket}
                    className="p-3 bg-emerald-600 hover:bg-emerald-550 text-white font-black text-xs uppercase rounded-lg shadow-lg flex items-center justify-center gap-1.5 transition cursor-pointer tracking-wider"
                  >
                    <Save size={13} /> LƯU CHÍNH THỨC
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateBracketDraft}
                    className="p-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 font-bold text-xs uppercase rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer tracking-wider"
                  >
                    <Cpu size={13} /> BỐC THĂM LẠI
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. QUẢN LÝ SƠ ĐỒ ĐÃ LƯU & XUẤT PDF COMPACT */}
      <div className="bg-slate-900/40 p-5 rounded-xl border border-slate-700/60 shadow-lg space-y-3">
        <div className="flex justify-between items-center">
          <label className="text-xs text-amber-400 font-bold uppercase tracking-wide">
            Sơ đồ đã lưu ({Object.keys(brackets).length})
          </label>
          <button
            onClick={selectCompletedCategories}
            className="text-[10px] bg-emerald-600/10 text-emerald-400 font-bold p-1 px-2 border border-emerald-500/20 rounded hover:bg-emerald-600/20"
          >
            Chọn hạng đã xong
          </button>
        </div>

        <div className="max-h-40 overflow-y-auto space-y-1.5 border border-slate-800 bg-slate-950 p-2 rounded-lg">
          {Object.keys(brackets).length === 0 ? (
            <p className="text-slate-500 text-center py-4 text-xs italic">Chưa có sơ đồ nào được lưu.</p>
          ) : (
            Object.keys(brackets)
              .sort(compareCompetitionLabels)
              .map((key) => {
                const b = brackets[key];
                const isSelected = selectedDrawsForPDF.includes(key);
                const isDone = b.finalMatch?.winner;
                return (
                  <div
                    key={key}
                    onClick={() => onSelectCategoryForView(key)}
                    className={`flex items-center text-xs p-2 rounded cursor-pointer transition ${
                      isSelected ? "bg-blue-600/10 text-white font-semibold" : "text-slate-400 hover:bg-slate-900"
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="mr-2 rounded accent-blue-500 cursor-pointer"
                      checked={isSelected}
                      onChange={() => toggleDrawSelection(key)}
                      onClick={(e) => e.stopPropagation()}
                    />
                    <span className="flex-1 truncate">{key}</span>
                    {isDone && <span className="text-[10px] text-emerald-400 ml-auto font-bold">[XONG]</span>}
                  </div>
                );
              })
          )}
        </div>

        <button
          onClick={() => onExportSavedBracketsPDF(selectedDrawsForPDF)}
          disabled={selectedDrawsForPDF.length === 0}
          className="w-full p-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs uppercase rounded-lg shadow-lg flex items-center justify-center gap-1.5 tracking-wider transition disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Printer size={14} /> XUẤT PDF CÁC SƠ ĐỒ ĐÃ CHỌN ({selectedDrawsForPDF.length})
        </button>
      </div>

      {/* 4. LẬP LỊCH & CẤP MÃ TRẬN THÔNG MINH */}
      <div className="bg-slate-900/40 p-5 rounded-xl border border-slate-700/60 shadow-lg space-y-3">
        <div className="border-b border-slate-800 pb-2 flex justify-between items-center">
          <label className="text-xs text-blue-400 font-extrabold uppercase tracking-wide block">
             Lập Lịch & Cấp Mã Trận
          </label>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="text-[10px] text-slate-400 font-bold block mb-1">Ngày thi đấu cần lập</label>
            <input
              type="date"
              className="w-full bg-slate-950 text-white border border-slate-700 p-2.5 rounded-lg"
              value={scheduleDate}
              onChange={(e) => setScheduleDate(e.target.value)}
            />
          </div>

          <div>
            <label className="text-[10px] text-slate-400 font-bold block mb-1">SÂN SỬ DỤNG TRONG NGÀY</label>
            <div className="grid grid-cols-2 gap-2 mt-1">
              <label className="flex items-center gap-2 bg-slate-950 border border-slate-800 p-2 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCourt1}
                  onChange={(e) => setUseCourt1(e.target.checked)}
                />
                <span>Sân 1 (Mã 100)</span>
              </label>
              <label className="flex items-center gap-2 bg-slate-950 border border-slate-800 p-2 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCourt2}
                  onChange={(e) => setUseCourt2(e.target.checked)}
                />
                <span>Sân 2 (Mã 200)</span>
              </label>
              <label className="flex items-center gap-2 bg-slate-950 border border-slate-800 p-2 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCourt3}
                  onChange={(e) => setUseCourt3(e.target.checked)}
                />
                <span>Sân 3 (Mã 300)</span>
              </label>
              <label className="flex items-center gap-2 bg-slate-950 border border-slate-800 p-2 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCourt4}
                  onChange={(e) => setUseCourt4(e.target.checked)}
                />
                <span>Sân 4 (Mã 400)</span>
              </label>
            </div>
          </div>

          <div>
            <span className="text-[10px] text-slate-400 font-bold block mb-1 uppercase">Các hang cân vẽ lịch</span>
            <div className="flex flex-wrap gap-1.5 mb-1.5">
              <button
                type="button"
                onClick={() => setScheduleCategoryKeys(Object.keys(brackets))}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[9px] p-1.5 px-2 rounded"
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => setScheduleCategoryKeys([])}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[9px] p-1.5 px-2 rounded"
              >
                Bỏ chọn
              </button>
              <button
                type="button"
                onClick={() => {
                  const keys = Object.keys(brackets).filter((k) => {
                    const norm = k.toLowerCase();
                    return norm.includes("u12") || norm.includes("u14");
                  });
                  setScheduleCategoryKeys(keys);
                }}
                className="bg-blue-600/20 hover:bg-blue-500/30 text-blue-450 border border-blue-550/20 font-bold text-[9px] p-1.5 px-2 rounded"
              >
                Cá nhân U12 / U14
              </button>
              <button
                type="button"
                onClick={() => {
                  const keys = Object.keys(brackets).filter((k) => {
                    const norm = k.toLowerCase();
                    return norm.includes("u15") || norm.includes("u17");
                  });
                  setScheduleCategoryKeys(keys);
                }}
                className="bg-blue-600/20 hover:bg-blue-500/30 text-blue-450 border border-blue-550/20 font-bold text-[9px] p-1.5 px-2 rounded"
              >
                Cá nhân U15 / U17
              </button>
              <button
                type="button"
                onClick={() => {
                  const keys = Object.keys(brackets).filter((k) => {
                    const norm = k.toLowerCase();
                    return norm.includes("u18") || norm.includes("trẻ");
                  });
                  setScheduleCategoryKeys(keys);
                }}
                className="bg-blue-600/20 hover:bg-blue-500/30 text-blue-450 border border-blue-550/20 font-bold text-[9px] p-1.5 px-2 rounded"
              >
                Cá nhân U18 / Trẻ
              </button>
              <button
                type="button"
                onClick={() => {
                  const keys = Object.keys(brackets).filter((k) => {
                    const norm = k.toLowerCase();
                    return norm.includes("quyền") || norm.includes("quyen") || norm.includes("poomsae");
                  });
                  setScheduleCategoryKeys(keys);
                }}
                className="bg-purple-600/20 hover:bg-purple-500/30 text-purple-450 border border-purple-550/20 font-bold text-[9px] p-1.5 px-2 rounded"
              >
                Quyền
              </button>
            </div>

            <div className="max-h-36 overflow-y-auto space-y-1 bg-slate-950 border border-slate-800 p-2 rounded-lg">
              {Object.keys(brackets).map((key) => (
                <label key={key} className="flex items-center gap-2 text-slate-400 hover:text-white cursor-pointer py-0.5">
                  <input
                    type="checkbox"
                    checked={scheduleCategoryKeys.includes(key)}
                    onChange={() => {
                      if (scheduleCategoryKeys.includes(key)) {
                        setScheduleCategoryKeys(scheduleCategoryKeys.filter((k) => k !== key));
                      } else {
                        setScheduleCategoryKeys([...scheduleCategoryKeys, key]);
                      }
                    }}
                  />
                  <span className="truncate">{key}</span>
                </label>
              ))}
            </div>
          </div>

          <button
            onClick={handleSmartSchedulePreview}
            className="w-full p-3 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs uppercase rounded-lg shadow-lg flex items-center justify-center gap-1.5 tracking-wider transition"
          >
            <Settings size={13} /> Cấp thi đấu & mã trận
          </button>
        </div>

        {/* LỊCH THI ĐẤU PREVIEW */}
        {schedulePreview.length > 0 && (
          <div className="space-y-2 mt-4 pt-4 border-t border-slate-800">
            <h5 className="text-xs font-bold text-amber-400">Bản Xem Trước Lịch Thi Đấu Gợi Ý ({schedulePreview.length} Trận)</h5>
            {scheduleWarnings.length > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/30 text-amber-400 p-3 rounded-lg text-[10px] space-y-1">
                <span className="font-bold flex items-center gap-1">⚠️ Cảnh báo nghỉ xen kẽ:</span>
                <div className="max-h-20 overflow-y-auto font-mono space-y-0.5">
                  {scheduleWarnings.map((w, idx) => (
                    <div key={idx}>{w}</div>
                  ))}
                </div>
              </div>
            )}

            <div className="max-h-48 overflow-auto border border-slate-800 rounded bg-slate-950 text-[10px]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-slate-400">
                    <th className="p-2 border-b border-slate-800">Mã</th>
                    <th className="p-2 border-b border-slate-800">Sân</th>
                    <th className="p-2 border-b border-slate-800">Vòng</th>
                    <th className="p-2 border-b border-slate-800">Nội Dung</th>
                  </tr>
                </thead>
                <tbody>
                  {schedulePreview.map((item, idx) => (
                    <tr key={idx} className="border-b border-slate-900 font-mono text-slate-300">
                      <td className="p-2 font-bold text-amber-400">{item.code}</td>
                      <td className="p-2">{item.court}</td>
                      <td className="p-2">{item.roundName}</td>
                      <td className="p-2 truncate max-w-[120px]" title={item.category}>
                        {item.category}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={handleApplyScheduleCodes}
                className="p-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase rounded-lg shadow-lg flex items-center justify-center gap-1 transition"
              >
                Duyệt & cấp mã
              </button>
              <button
                onClick={handleExportScheduleExcel}
                className="p-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 font-bold text-xs uppercase rounded-lg flex items-center justify-center gap-1 transition"
              >
                <FileSpreadsheet size={12} /> Xuất Excel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
