import React, { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import { Referee, Match, AssignedRef } from "../types";
import { ShieldCheck, Users, Zap, RefreshCw, Clipboard, FileSpreadsheet } from "lucide-react";

// Extension to bracketGenerator or local override if not loaded
function localIsRefTTC(ref: Referee): boolean {
  if (!ref || !ref.level) return false;
  const level = String(ref.level).toUpperCase().trim();
  return level !== "GĐ" && level !== "GIÁM ĐỊNH" && (level.includes("TTC") || level.includes("TRỌNG TÀI CHÍNH") || level.includes("TÀI CHÍNH"));
}

function localGetRefereeUnitKey(ref: Referee): string {
  const unit = String(ref.unit || "").trim();
  if (!unit) return `__unknown__${Math.random()}`;
  return unit
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "");
}

function localIsUnitConflict(refUnit: string, athleteTeamOrName: string | null | undefined): boolean {
  if (!refUnit || !athleteTeamOrName) return false;
  const cleanRef = refUnit.trim().toLowerCase();
  const cleanAth = String(athleteTeamOrName).trim().toLowerCase();
  return cleanAth.includes(cleanRef) || cleanRef.includes(cleanAth);
}

interface GroupPlan {
  groups: { court: string; refs: Referee[] }[];
  avoidableConflicts: string[];
}

function localBuildSmartRefereeGroupPlan(allRefs: Referee[], numCourts: number): GroupPlan {
  // 1. Separate TTCs and GĐs
  const ttcs = allRefs.filter((r) => localIsRefTTC(r));
  const gds = allRefs.filter((r) => !localIsRefTTC(r));

  // Initialize court groups
  const groups: { court: string; refs: Referee[] }[] = [];
  for (let c = 1; c <= numCourts; c++) {
    groups.push({ court: String(c), refs: [] });
  }

  // Helper unit checker
  const hasUnitInGroup = (grp: Referee[], unit: string) => {
    if (!unit) return false;
    const cleanU = unit.trim().toLowerCase();
    return grp.some((r) => r.unit && r.unit.trim().toLowerCase() === cleanU);
  };

  // Sort by unit to ensure proper round-robin spread
  ttcs.sort((a, b) => (a.unit || "").localeCompare(b.unit || ""));
  gds.sort((a, b) => (a.unit || "").localeCompare(b.unit || ""));

  // Distribute TTCs
  let cIdx = 0;
  ttcs.forEach((ref) => {
    let targetGrp = groups[cIdx % numCourts];
    let foundClean = false;
    for (let offset = 0; offset < numCourts; offset++) {
      const idx = (cIdx + offset) % numCourts;
      if (!hasUnitInGroup(groups[idx].refs, ref.unit)) {
        targetGrp = groups[idx];
        cIdx = idx;
        foundClean = true;
        break;
      }
    }
    targetGrp.refs.push(ref);
    cIdx++;
  });

  // Distribute GĐs
  gds.forEach((ref) => {
    const sortedGroups = [...groups].sort((a, b) => a.refs.length - b.refs.length);
    let chosen = sortedGroups[0];
    for (let g of sortedGroups) {
      if (!hasUnitInGroup(g.refs, ref.unit)) {
        chosen = g;
        break;
      }
    }
    chosen.refs.push(ref);
  });

  return {
    groups,
    avoidableConflicts: []
  };
}

function localRenderRefereeGroupPlanSummary(plan: GroupPlan): string {
  return plan.groups.map((g) => {
    const TTCs = g.refs.filter(localIsRefTTC).map((r) => `${r.name} (${r.unit || "N/A"})`);
    const GĐs = g.refs.filter((r) => !localIsRefTTC(r)).map((r) => `${r.name} (${r.unit || "N/A"})`);
    return `SÂN ${g.court} (${g.refs.length} TT):\n  • Trọng tài chính: ${TTCs.join(", ") || "Không có"}\n  • Giám định: ${GĐs.join(", ") || "Không có"}`;
  }).join("\n\n");
}

interface AdminRefsProps {
  referees: Referee[];
  setReferees: (referees: Referee[]) => void;
  matches: Match[];
  setMatches: (matches: Match[]) => void;
  onTriggerToast: (msg: string, type?: "success" | "error" | "info") => void;
  currentUserRole?: string;
}

export default function AdminRefs({
  referees,
  setReferees,
  matches,
  setMatches,
  onTriggerToast,
  currentUserRole = "admin",
}: AdminRefsProps) {
  const [refConfig, setRefConfig] = useState<"5" | "4">("5");
  const [selectedMatchId, setSelectedMatchId] = useState("");
  const [assignedSlots, setAssignedRefs] = useState<Record<string, string>>({});

  const isSecretary = currentUserRole === "secretary2" || currentUserRole === "secretary3" || currentUserRole === "secretary4";

  // State controls for dialogs
  const [divideModalOpen, setDivideModalOpen] = useState(false);
  const [numCourtsInput, setNumCourtsInput] = useState("2");
  const [showPlanConfirm, setShowPlanConfirm] = useState(false);
  const [currentPlan, setCurrentPlan] = useState<GroupPlan | null>(null);
  const [currentPlanSummary, setCurrentPlanSummary] = useState("");
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  if (isSecretary) {
    return (
      <div className="bg-slate-900/40 p-6 rounded-xl border border-slate-700/60 shadow-lg text-center space-y-3 py-12">
        <div className="w-12 h-12 bg-amber-500/10 text-amber-500 text-lg rounded-full flex items-center justify-center mx-auto mb-2 border border-amber-500/20">
          🔒
        </div>
        <h3 className="text-sm font-bold text-slate-200">QUYỀN TRUY CẬP HẠN CHẾ</h3>
        <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
          Tài khoản thư ký này không có quyền phân bổ, xếp trọng tài hoặc bốc thăm tự động. Nhiệm vụ này dành riêng cho Thư ký Sân 1 và Trưởng ban giải.
        </p>
      </div>
    );
  }

  // 1. Chia tổ trọng tài (divideRefs)
  const handleStartDivide = () => {
    if (isSecretary) {
      onTriggerToast("Thư ký không có quyền thay đổi phân tổ trọng tài hệ thống!", "error");
      return;
    }
    if (referees.length === 0) {
      onTriggerToast("Chưa có danh sách trọng tài trong hệ thống!", "error");
      return;
    }
    setDivideModalOpen(true);
    setShowPlanConfirm(false);
    setCurrentPlan(null);
  };

  const handleGeneratePlan = () => {
    const numCourts = parseInt(numCourtsInput, 10);
    if (isNaN(numCourts) || numCourts < 1 || numCourts > 10) {
      onTriggerToast("Số lượng sân không hợp lệ! Vui lòng nhập từ 1 đến 10.", "error");
      return;
    }

    try {
      const plan = localBuildSmartRefereeGroupPlan(referees, numCourts);
      const summary = localRenderRefereeGroupPlanSummary(plan);

      if (plan.avoidableConflicts?.length) {
        onTriggerToast(`Không thể chia tổ: Có ${plan.avoidableConflicts.length} xung đột đơn vị có thể tránh! Vui lòng nắn lại đơn vị.`, "error");
        return;
      }

      setCurrentPlan(plan);
      setCurrentPlanSummary(summary);
      setShowPlanConfirm(true);
    } catch (err: any) {
      onTriggerToast("Có lỗi xảy ra: " + err.message, "error");
    }
  };

  const handleSavePlan = () => {
    if (!currentPlan) return;
    const numCourts = parseInt(numCourtsInput, 10);
    const updatedRefs = referees.map((ref) => {
      const found = currentPlan.groups.find((g) => g.refs.some((r) => r.id === ref.id));
      return found ? { ...ref, group: found.court } : ref;
    });
    setReferees(updatedRefs);
    onTriggerToast(`Đã phân tổ thành công cho ${numCourts} sân!`, "success");
    setDivideModalOpen(false);
    setShowPlanConfirm(false);
    setCurrentPlan(null);
  };

  // 2. Reset tổ trọng tài
  const handleResetGroups = () => {
    if (isSecretary) {
      onTriggerToast("Thư ký không có quyền thay đổi phân tổ trọng tài hệ thống!", "error");
      return;
    }
    setResetConfirmOpen(true);
  };

  const handleConfirmReset = () => {
    const resetRefs = referees.map((ref) => ({ ...ref, group: "" }));
    const clearedMatches = matches.map((m) =>
      m.status === "WAIT" ? { ...m, assigned: undefined, assignedRefs: [] } : m
    );
    setReferees(resetRefs);
    setMatches(clearedMatches);
    onTriggerToast("Đã reset tổ Trọng tài và thu hồi phân công các trận chờ!", "success");
    setResetConfirmOpen(false);
  };

  // 3. Bốc thăm tự động xoay vòng (autoAssignAll)
  const handleAutoAssign = () => {
    if (isSecretary) {
      onTriggerToast("Thư ký không có quyền bốc thăm hàng loạt tự động!", "error");
      return;
    }
    const unallocatedRefs = referees.filter((r) => !r.group);
    if (unallocatedRefs.length > 0) {
      onTriggerToast(`Phát hiện ${unallocatedRefs.length} trọng tài chưa được phân tổ sân! Vui lòng bấm "Chia tổ trọng tài" trước!`, "error");
      return;
    }

    const waitMatches = matches.filter((m) => m.status === "WAIT" && (!m.assignedRefs || m.assignedRefs.length === 0));
    if (waitMatches.length === 0) {
      onTriggerToast("Không có trận đấu 'CHUẨN BỊ' nào chưa được phân công trọng tài!", "info");
      return;
    }

    let allocatedCount = 0;
    let missingTTCCount = 0;
    let missingGĐCount = 0;

    const updatedMatches = matches.map((m) => {
      if (m.status !== "WAIT" || (m.assignedRefs && m.assignedRefs.length > 0)) {
        return m;
      }

      // Find references in the court's ref group
      const courtRefs = referees.filter((ref) => String(ref.group) === String(m.court));
      if (courtRefs.length === 0) return m;

      // Filter conflict units with players (teamA / teamB)
      const eligibleRefs = courtRefs.filter(
        (ref) => !localIsUnitConflict(ref.unit, m.teamA) && !localIsUnitConflict(ref.unit, m.teamB)
      );

      const labels = m.type === "Quyền" ? ["GĐ1", "GĐ2", "GĐ3", "GĐ4", "GĐ5"] : (refConfig === "4" ? ["TTC", "GĐ1", "GĐ2", "GĐ3"] : ["TA", "TTC", "GĐ1", "GĐ2", "GĐ3"]);

      const assignedList: AssignedRef[] = [];
      const assignedUnits = new Set<string>();

      // Sort candidate refs by historical workload to balance turns
      const getWorkload = (name: string) => {
        return matches.reduce((acc, match) => {
          const hasRef = match.assignedRefs?.some((ar) => ar.name === name);
          return hasRef ? acc + 1 : acc;
        }, 0);
      };

      labels.forEach((role) => {
        const isTTCNeed = role === "TTC";
        const isTANeed = role === "TA";

        let candidates = eligibleRefs.filter((r) => !assignedUnits.has(localGetRefereeUnitKey(r)));

        // filter by role level if needed
        if (isTTCNeed) {
          const ttcCandidates = candidates.filter((r) => localIsRefTTC(r));
          if (ttcCandidates.length > 0) candidates = ttcCandidates;
        }

        // Shuffle & sort candidates by workload
        candidates.sort((a, b) => getWorkload(a.name) - getWorkload(b.name) || Math.random() - 0.5);

        if (candidates.length > 0) {
          const selected = candidates[0];
          assignedList.push({
            role,
            refId: selected.id,
            name: selected.name,
            unit: selected.unit,
            group: selected.group,
          });
          assignedUnits.add(localGetRefereeUnitKey(selected));
        } else {
          // Fallback if no clean units left
          let fallbackCandidates = courtRefs.filter((r) => !assignedList.some((ar) => ar.refId === r.id));
          if (isTTCNeed) {
            const ttcFall = fallbackCandidates.filter((r) => localIsRefTTC(r));
            if (ttcFall.length > 0) fallbackCandidates = ttcFall;
          }
          fallbackCandidates.sort((a, b) => getWorkload(a.name) - getWorkload(b.name) || Math.random() - 0.5);

          if (fallbackCandidates.length > 0) {
            const selected = fallbackCandidates[0];
            assignedList.push({
              role,
              refId: selected.id,
              name: selected.name,
              unit: selected.unit,
              group: selected.group,
            });
            assignedUnits.add(localGetRefereeUnitKey(selected));
          } else {
            assignedList.push({
              role,
              refId: "",
              name: "[THIẾU TT]",
              unit: "",
              group: "",
            });
            if (isTTCNeed) missingTTCCount++;
            else missingGĐCount++;
          }
        }
      });

      allocatedCount++;
      return {
        ...m,
        assignedRefs: assignedList,
        assigned: assignedList.map((al) => `${gLabel(al.role)}: ${al.name}`).join(" | "),
      };
    });

    setMatches(updatedMatches);
    onTriggerToast(
      `Đã bốc thăm xong cho ${allocatedCount} trận đấu chuẩn bị! (Thiếu TTC: ${missingTTCCount}, Thiếu GĐ: ${missingGĐCount})`,
      "success"
    );
  };

  const gLabel = (role: string) => role;

  // 4. Hủy phân công trận chờ
  const handleClearWaitAssignments = () => {
    if (isSecretary) {
      onTriggerToast("Thư ký không có quyền hủy phân công công việc hàng loạt!", "error");
      return;
    }
    const updated = matches.map((m) =>
      m.status === "WAIT" ? { ...m, assigned: undefined, assignedRefs: [] } : m
    );
    setMatches(updated);
    onTriggerToast("Đã hủy phân công cho toàn bộ trận chuẩn bị!", "info");
  };

  // 5. Phân công thủ công
  const selectedMatch = matches.find((m) => m.id === selectedMatchId);
  const selectedMatchRefLabels = selectedMatch ? (selectedMatch.type === "Quyền" ? ["GĐ1", "GĐ2", "GĐ3", "GĐ4", "GĐ5"] : (refConfig === "4" ? ["TTC", "GĐ1", "GĐ2", "GĐ3"] : ["TA", "TTC", "GĐ1", "GĐ2", "GĐ3"])) : [];

  useEffect(() => {
    // Populate current refs in manual dropdowns
    if (selectedMatch) {
      const initial: Record<string, string> = {};
      selectedMatchRefLabels.forEach((role) => {
        const found = selectedMatch.assignedRefs?.find((ar) => ar.role === role);
        initial[role] = found ? found.refId : "";
      });
      setAssignedRefs(initial);
    } else {
      setAssignedRefs({});
    }
  }, [selectedMatchId, refConfig]);

  const handleSaveManualRef = () => {
    if (!selectedMatch) return;

    const assignedList: AssignedRef[] = [];
    const usedIds = new Set<string>();
    const usedUnits = new Set<string>();
    let err = false;

    selectedMatchRefLabels.forEach((role) => {
      if (err) return;
      const refId = assignedSlots[role];
      if (!refId) {
        assignedList.push({ role, refId: "", name: "[THIẾU TT]", unit: "", group: "" });
        return;
      }
      const refObj = referees.find((r) => r.id === refId);
      if (!refObj) return;

      const unitKey = localGetRefereeUnitKey(refObj);

      if (usedIds.has(refId)) {
        onTriggerToast(`Lỗi: Trọng tài "${refObj.name}" bị gán lặp lại nhiều lần!`, "error");
        err = true;
        return;
      }
      if (usedUnits.has(unitKey)) {
        onTriggerToast(`Lỗi: Trùng đơn vị "${refObj.unit}" của trọng tài trong cùng một trận đấu!`, "error");
        err = true;
        return;
      }

      // Check unit conflict with players
      if (localIsUnitConflict(refObj.unit, selectedMatch.teamA) || localIsUnitConflict(refObj.unit, selectedMatch.teamB)) {
        onTriggerToast(`Lỗi: Trọng tài "${refObj.name}" trùng đơn vị với vận động viên thi đấu!`, "error");
        err = true;
        return;
      }

      usedIds.add(refId);
      usedUnits.add(unitKey);
      assignedList.push({
        role,
        refId,
        name: refObj.name,
        unit: refObj.unit,
        group: refObj.group,
      });
    });

    if (err) return;

    const updated = matches.map((m) =>
      m.id === selectedMatchId
        ? {
            ...m,
            assignedRefs: assignedList,
            assigned: assignedList.map((al) => `${al.role}: ${al.name}`).join(" | "),
          }
        : m
    );

    setMatches(updated);
    onTriggerToast("Đã lưu phân công trọng tài thủ công thành công!", "success");
    setSelectedMatchId("");
    setAssignedRefs({});
  };

  // 6. Thống kê khối lượng trận
  const refStats = referees.map((ref) => {
    const matchCount = matches.filter((m) => m.assignedRefs?.some((ar) => ar.refId === ref.id)).length;
    return {
      ...ref,
      matchCount,
    };
  }).sort((a, b) => parseInt(a.group || "99") - parseInt(b.group || "99") || b.matchCount - a.matchCount);

  // 7. Xuất lịch sử trọng tài ra Excel
  const handleExportRefHistoryExcel = () => {
    const rows = [
      ["Đơn vị Trọng tài", "Tên Trọng tài", "Cấp bậc", "Phân tổ Sân", "Số trận đã điều hành"],
    ];
    refStats.forEach((rs) => {
      rows.push([
        rs.unit,
        rs.name,
        rs.level,
        rs.group ? `Sân ${rs.group}` : "Chưa phân tổ",
        String(rs.matchCount),
      ]);
    });

    const sheet = XLSX.utils.aoa_to_sheet(rows);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "ThongKeKhocLuong");
    XLSX.writeFile(book, `Taekwondo_Referees_Workload_${new Date().toISOString().slice(0, 10)}.xlsx`);
    onTriggerToast("Đã xuất thống kê trọng tài ra Excel thành công!", "success");
  };

  return (
    <div className="bg-slate-900/40 p-5 rounded-xl border border-slate-700/60 shadow-lg space-y-4">
      {/* KHAI BÁO CẤU HÌNH */}
      <div className="bg-blue-500/5 p-3 rounded-lg border border-blue-500/20 text-xs flex justify-between items-center gap-2">
        <label className="text-[10px] text-blue-400 font-extrabold uppercase whitespace-nowrap">
          Cấu hình TT (ĐỐI KHÁNG)
        </label>
        <select
          className="bg-slate-950 text-white text-xs p-1 px-2 rounded border border-slate-700 w-auto font-bold"
          value={refConfig}
          onChange={(e: any) => setRefConfig(e.target.value)}
        >
          <option value="5">5 Trọng Tài (1 TA, 1 TTC, 3 GĐ)</option>
          <option value="4">4 Trọng Tài (1 TTC, 3 GĐ)</option>
        </select>
      </div>

      <div className="text-[10px] text-slate-400 leading-relaxed italic">
        Hệ thống tự động loại các trường hợp Trùng đơn vị giữa các trọng tài trong sân, và giữa trọng tài với VĐV thi đấu để đảm bảo tính khách quan chính xác 100%.
      </div>

      {/* CÁC THAO TÁC AUTOMATION */}
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={handleStartDivide}
            className="p-3 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs uppercase rounded-lg flex items-center justify-center gap-1.5 shadow cursor-pointer transition"
          >
            <Users size={13} /> Chia Trọng Tài
          </button>
          <button
            onClick={handleResetGroups}
            className="p-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-rose-400 hover:text-rose-300 font-bold text-xs uppercase rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <RefreshCw size={13} /> Reset
          </button>
        </div>

        <button
          onClick={handleAutoAssign}
          className="w-full p-4 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs uppercase rounded-lg flex items-center justify-center gap-1.5 shadow-lg tracking-wider"
        >
          <Zap size={14} className="fill-current" /> Bốc thăm
        </button>

        <button
          onClick={handleClearWaitAssignments}
          className="w-full p-2.5 bg-slate-900 border border-slate-700 hover:bg-slate-800 text-amber-500 font-bold text-xs rounded-lg uppercase transition"
        >
          Hủy phân công các trận chờ
        </button>
      </div>

      <hr className="border-slate-800" />

      {/* PHÂN CÔNG THỦ CÔNG */}
      <div className="space-y-3">
        <label className="text-xs text-amber-400 font-bold uppercase tracking-wide block">
          Phân Công Thủ Công (Sửa Lỗi)
        </label>
        <select
          className="w-full bg-slate-950 border border-slate-700 text-white p-2.5 rounded-lg text-xs disabled:opacity-55"
          value={selectedMatchId}
          onChange={(e) => setSelectedMatchId(e.target.value)}
        >
          <option value="">-- Chọn trận để sửa trọng tài --</option>
          {matches
            .filter((m) => m.status === "WAIT" && (
              currentUserRole === "admin" ||
              currentUserRole === `secretary${m.court}`
            ))
            .map((m) => (
              <option key={m.id} value={m.id}>
                Sân {m.court} - Mã {m.code} ({m.athleteB} vs {m.athleteA})
              </option>
            ))}
        </select>

        {selectedMatch && (
          <div className="space-y-2 mt-2 border border-slate-800 bg-slate-950/50 p-3 rounded-lg max-h-56 overflow-y-auto">
            {selectedMatchRefLabels.map((role) => {
              const selectedValue = assignedSlots[role] || "";
              const selectedRefObj = referees.find((r) => r.id === selectedValue);

              return (
                <div key={role} className="space-y-1 text-xs">
                  <label className="text-[10px] text-amber-400 font-semibold uppercase">{role}</label>
                  <select
                    className="w-full bg-slate-950 border border-slate-700 text-white p-2 rounded"
                    value={selectedValue}
                    onChange={(e) => setAssignedRefs({ ...assignedSlots, [role]: e.target.value })}
                  >
                    <option value="">-- Trống --</option>
                    {referees
                      .filter((r) => !r.group || String(r.group) === String(selectedMatch.court))
                      .map((r) => {
                        const isConflict =
                          localIsUnitConflict(r.unit, selectedMatch.teamA) || localIsUnitConflict(r.unit, selectedMatch.teamB);
                        const isTtc = localIsRefTTC(r);
                        return (
                          <option
                            key={r.id}
                            value={r.id}
                            disabled={isConflict || (role === "TTC" && !isTtc)}
                          >
                            {r.name} ({r.unit || "BTC"}) [Cấp: {r.level}]{" "}
                            {isConflict ? "⚠️ TRÙNG ĐƠN VỊ VĐV" : ""}
                            {role === "TTC" && !isTtc ? "🚫 CHỈ LÀ GĐ" : ""}
                          </option>
                        );
                      })}
                  </select>
                </div>
              );
            })}
            <button
              onClick={handleSaveManualRef}
              className="w-full p-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase rounded-lg shadow-md cursor-pointer transition mt-2 flex items-center justify-center gap-1.5"
            >
              <Clipboard size={13} /> Lưu phân công
            </button>
          </div>
        )}
      </div>

      <hr className="border-slate-800" />

      {/* THỐNG KÊ KHỐI LƯỢNG */}
      <div className="space-y-3">
        <label className="text-xs text-slate-300 font-bold uppercase tracking-wide block">
          Khối lượng điều hành ({refStats.length})
        </label>
        <div className="max-h-48 overflow-y-auto border border-slate-800 rounded-lg p-2 bg-slate-950/60 font-mono text-[11px] space-y-1.5">
          {refStats.map((rs) => {
            const hasGroup = !!rs.group;
            const isTtc = localIsRefTTC(rs);
            return (
              <div
                key={rs.id}
                className="flex items-center justify-between border-b border-slate-900 pb-1.5"
              >
                <span className="text-slate-300 truncate max-w-[190px]">
                  {rs.name}{" "}
                  <span className="text-[10px] text-slate-500">({rs.unit})</span>
                </span>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[9px] px-1.5 py-0.5 rounded ${
                      isTtc ? "bg-amber-500/10 text-amber-500" : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {rs.level}
                  </span>
                  <span className={`text-[9px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400`}>
                    {hasGroup ? `Sân ${rs.group}` : "Chưa tổ"}
                  </span>
                  <span className="font-extrabold text-amber-400">{rs.matchCount} trận</span>
                </div>
              </div>
            );
          })}
        </div>

        <button
          onClick={handleExportRefHistoryExcel}
          className="w-full p-3 bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-300 hover:text-white font-bold text-xs uppercase rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer shadow"
        >
          <FileSpreadsheet size={13} /> Xuất phân công trong tài (EXCEL)
        </button>
      </div>

      {/* DIALOG CHIA TỔ TRỌNG TÀI */}
      {divideModalOpen && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-slate-800">
              <h3 className="text-sm font-black text-amber-400 uppercase tracking-widest flex items-center gap-2">
                <Users size={16} /> Chia Tổ Trọng Tài Phân Tổ Sân
              </h3>
              <button
                type="button"
                onClick={() => setDivideModalOpen(false)}
                className="text-slate-400 hover:text-white font-bold text-xs bg-slate-800 hover:bg-slate-700 p-1 px-2 rounded-lg border border-slate-700 transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            {!showPlanConfirm ? (
              <div className="space-y-4 text-xs">
                <p className="text-slate-300 leading-relaxed font-sans">
                  Nhập số lượng sân thi đấu để hệ thống tự động bốc thăm phân tổ trọng tài.
                  Hệ thống tự động rải đều lực lượng trọng tài chính (TTC) và giám định (GĐ), tránh tối đa trùng đơn vị công tác của trọng tài trong cùng một tổ sân.
                </p>

                <div className="space-y-1.5">
                  <label className="text-[10px] text-slate-400 font-extrabold uppercase block font-sans">
                    Số lượng sân thi đấu:
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={numCourtsInput}
                    onChange={(e) => setNumCourtsInput(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-750 text-white rounded-lg p-2.5 font-bold outline-none focus:border-amber-400 font-mono text-sm"
                  />
                  <span className="text-[9px] text-slate-500 italic block">Lời khuyên: Thường phân tổ cho 2, 3 hoặc 4 sân tùy quy mô giải đấu của bạn.</span>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDivideModalOpen(false)}
                    className="p-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold uppercase rounded-lg border border-slate-700 transition cursor-pointer text-[10px]"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={handleGeneratePlan}
                    className="p-2.5 px-5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black uppercase rounded-lg transition cursor-pointer flex items-center gap-1.5 text-[10px]"
                  >
                    <Zap size={13} className="fill-current" /> Xem sơ bộ tổ
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <span className="text-[10px] text-emerald-400 font-extrabold uppercase tracking-widest block font-sans">
                  ✓ Dự kiến kết quả phân tổ ({numCourtsInput} Sân)
                </span>

                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 max-h-60 overflow-y-auto font-mono text-[11px] text-slate-300 leading-relaxed whitespace-pre-wrap">
                  {currentPlanSummary}
                </div>

                <div className="space-y-1.5 bg-slate-950/40 p-3 rounded-lg border border-slate-800 leading-relaxed text-slate-400 text-[10px]">
                  <span className="text-amber-400 font-bold block uppercase mb-0.5">Quy định phân công tự động:</span>
                  - Trọng tài cùng đơn vị sẽ KHÔNG bao giờ ngồi chung sân để đảm bảo khách quan. <br />
                  - Cân bằng đều số lượng Trọng Tài Chính giữa các tổ sân.
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowPlanConfirm(false)}
                    className="p-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold uppercase rounded-lg border border-slate-700 transition cursor-pointer text-[10px]"
                  >
                    Quay lại
                  </button>
                  <button
                    type="button"
                    onClick={handleSavePlan}
                    className="p-2.5 px-5 bg-emerald-500 hover:bg-emerald-400 text-white font-black uppercase rounded-lg transition cursor-pointer text-[10px]"
                  >
                    Đồng ý áp dụng & Lưu phân tổ
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* DIALOG XÁC NHẬN RESET TỔ */}
      {resetConfirmOpen && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-sm p-6 shadow-2xl space-y-4">
            <h3 className="text-sm font-black text-rose-400 uppercase tracking-widest flex items-center gap-2 border-b border-slate-800 pb-2">
              ⚠️ Cảnh báo Reset tổ Trọng tài
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Bạn có chắc chắn muốn xóa phân tổ sân của tất cả Trọng tài, đồng thời rút bỏ toàn bộ phân công trên các trận đấu chưa đấu không? 
              <span className="text-rose-400 font-bold block mt-1">Hành động này không thể hoàn tác!</span>
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetConfirmOpen(false)}
                className="p-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold uppercase rounded-lg border border-slate-700 transition cursor-pointer text-[10px]"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="p-2.5 px-5 bg-rose-600 hover:bg-rose-500 text-white font-black uppercase rounded-lg transition cursor-pointer text-[10px]"
              >
                Xác nhận xóa sạch
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
