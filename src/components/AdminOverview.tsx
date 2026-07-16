import React, { useState } from "react";
import * as XLSX from "xlsx";
import { Athlete, Referee, TournamentInfo, Match, Bracket, UserAccount } from "../types";
import { 
  normalizeCompetitionWhitespace, 
  normalizeCompetitionField, 
  getCompetitionKey, 
  getCompetitionLabel 
} from "../utils/vietnamese";
import { Upload, Trash2, Shield, Download, RefreshCw, FileSpreadsheet, Plus, Edit, UserPlus, Users, ShieldAlert } from "lucide-react";

interface AdminOverviewProps {
  info: TournamentInfo;
  setInfo: (info: TournamentInfo) => void;
  athletes: Athlete[];
  setAthletes: (athletes: Athlete[]) => void;
  referees: Referee[];
  setReferees: (referees: Referee[]) => void;
  matches: Match[];
  brackets: Record<string, Bracket>;
  onTriggerToast: (msg: string, type?: "success" | "error" | "info") => void;
  onClearSystem: () => void;
  onRestoreBackup: (state: { athletes: Athlete[]; referees: Referee[]; matches: Match[]; info: TournamentInfo; brackets: Record<string, Bracket> }) => void;
  currentUserRole?: string;
  userAccounts: UserAccount[];
  setUserAccounts: React.Dispatch<React.SetStateAction<UserAccount[]>>;
}

export default function AdminOverview({
  info,
  setInfo,
  athletes,
  setAthletes,
  referees,
  setReferees,
  matches,
  brackets,
  onTriggerToast,
  onClearSystem,
  onRestoreBackup,
  currentUserRole,
  userAccounts,
  setUserAccounts,
}: AdminOverviewProps) {
  const [infoName, setInfoName] = useState(info.name);
  const [infoDate, setInfoDate] = useState(info.date);
  const [dataType, setDataType] = useState<"athletes" | "refs">("athletes");
  const [unitFilter, setUnitFilter] = useState("");
  const [bulkText, setBulkText] = useState("");
  const [confirmClearRefs, setConfirmClearRefs] = useState(false);

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const isSecretary = currentUserRole?.startsWith("secretary");
  const [resetConfirmInput, setConfirmInput] = useState("");

  // Account creation states
  const [newAccEmail, setNewAccEmail] = useState("");
  const [newAccPassword, setNewAccPassword] = useState("");
  const [newAccName, setNewAccName] = useState("");
  const [newAccRole, setNewAccRole] = useState<"admin" | "secretary1" | "secretary2" | "secretary3" | "secretary4">("secretary1");
  const [accountToDelete, setAccountToDelete] = useState<string | null>(null);

  // Account editing states
  const [accountToEdit, setAccountToEdit] = useState<UserAccount | null>(null);
  const [editAccEmail, setEditAccEmail] = useState("");
  const [editAccPassword, setEditAccPassword] = useState("");
  const [editAccName, setEditAccName] = useState("");
  const [editAccRole, setEditAccRole] = useState<"admin" | "secretary1" | "secretary2" | "secretary3" | "secretary4">("secretary1");

  const handleStartEditAccount = (acc: UserAccount) => {
    if (currentUserRole !== "admin") {
      onTriggerToast("Chỉ Admin mới có quyền sửa thông tin tài khoản đăng nhập!", "error");
      return;
    }
    setAccountToEdit(acc);
    setEditAccEmail(acc.email);
    setEditAccPassword(acc.password || "");
    setEditAccName(acc.name);
    setEditAccRole(acc.role);
  };

  const handleUpdateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountToEdit) return;

    if (currentUserRole !== "admin") {
      onTriggerToast("Chỉ Admin mới có quyền sửa thông tin tài khoản đăng nhập!", "error");
      return;
    }

    const email = editAccEmail.trim().toLowerCase();
    const pass = editAccPassword.trim();
    const name = editAccName.trim();

    if (!email || !pass || !name) {
      onTriggerToast("Vui lòng điền đầy đủ Email, Mật khẩu, và Họ tên!", "error");
      return;
    }

    // Check conflict
    if (email !== accountToEdit.email) {
      const exists = userAccounts.some((acc) => acc.email.toLowerCase() === email);
      if (exists) {
        onTriggerToast("Tài khoản email này đã tồn tại trên hệ thống!", "error");
        return;
      }
    }

    setUserAccounts((prev) =>
      prev.map((acc) => {
        if (acc.email === accountToEdit.email) {
          return {
            ...acc,
            email,
            password: pass,
            name,
            role: editAccRole,
          };
        }
        return acc;
      })
    );

    // If edited account name is the current system name block, notify or sync
    if (localStorage.getItem("tkd_user_role") === accountToEdit.role) {
      localStorage.setItem("tkd_user_name", name);
    }

    onTriggerToast(`Đã thay đổi tên và cập nhật tài khoản ${name} thành công!`, "success");
    setAccountToEdit(null);
  };

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentUserRole !== "admin") {
      onTriggerToast("Chỉ Admin mới có quyền tạo tài khoản đăng nhập!", "error");
      return;
    }

    const email = newAccEmail.trim().toLowerCase();
    const pass = newAccPassword.trim();
    const name = newAccName.trim();

    if (!email || !pass || !name) {
      onTriggerToast("Vui lòng điền đầy đủ Email, Mật khẩu, và Họ tên!", "error");
      return;
    }

    const exists = userAccounts.some((acc) => acc.email.toLowerCase() === email);
    if (exists) {
      onTriggerToast("Tài khoản email này đã tồn tại trên hệ thống!", "error");
      return;
    }

    const newAcc: UserAccount = {
      email,
      password: pass,
      name,
      role: newAccRole,
    };

    setUserAccounts((prev) => [...prev, newAcc]);
    onTriggerToast(`Đã tạo tài khoản ${name} thành công!`, "success");

    setNewAccEmail("");
    setNewAccPassword("");
    setNewAccName("");
    setNewAccRole("secretary1");
  };

  const handleDeleteAccount = (email: string) => {
    if (currentUserRole !== "admin") {
      onTriggerToast("Chỉ Admin mới có quyền xóa tài khoản đăng nhập!", "error");
      return;
    }

    if (email === "admin@tkdgialai.com") {
      onTriggerToast("Không thể xóa tài khoản Admin mặc định hệ thống!", "error");
      return;
    }

    setAccountToDelete(email);
  };

  const confirmDeleteAccount = () => {
    if (accountToDelete) {
      setUserAccounts((prev) => prev.filter((acc) => acc.email !== accountToDelete));
      onTriggerToast(`Đã xóa tài khoản ${accountToDelete} thành công!`, "success");
      setAccountToDelete(null);
    }
  };

  // Get unique teams/units for filters
  const uniqueTeams = Array.from(new Set(athletes.map(a => a.team))).sort();
  const uniqueRefUnits = Array.from(new Set(referees.map(r => r.unit))).sort();

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isSecretary) {
      onTriggerToast("Vai trò thư ký không thể tải lên Logo!", "error");
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      onTriggerToast("Cảnh báo: File ảnh lớn hơn 1.5MB. Nên nén ảnh để tải nhanh hơn!", "info");
    }
    const reader = new FileReader();
    reader.onload = (evt) => {
      if (evt.target?.result) {
        setInfo({ ...info, logo: evt.target.result as string });
        onTriggerToast("Đã tải lên logo giải thành công!", "success");
      }
    };
    reader.readAsDataURL(file);
  };

  const saveTournamentInfo = () => {
    if (isSecretary) {
      onTriggerToast("Thư ký không có quyền thay đổi thông tin giải đấu!", "error");
      return;
    }
    if (!infoName.trim()) {
      onTriggerToast("Vui lòng nhập tên giải đấu!", "error");
      return;
    }
    setInfo({ ...info, name: infoName, date: infoDate });
    onTriggerToast("Đã lưu thông tin giải đấu!", "success");
  };

  const handleExcelImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isSecretary) {
      onTriggerToast("Thư ký không có quyền nạp vận động viên!", "error");
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    const fileReader = new FileReader();
    fileReader.onload = (evt) => {
      try {
        const arrayBuffer = evt.target?.result as ArrayBuffer;
        const workbook = XLSX.read(new Uint8Array(arrayBuffer), { type: "array" });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as any[][];

        let importCount = 0;
        let duplicateCount = 0;
        let normalizedCount = 0;

        const currentKeys = new Set(
          athletes.map((a) =>
            [
              getCompetitionKey(a.name),
              getCompetitionKey(a.team),
              getCompetitionKey(a.cat),
              getCompetitionKey(a.age),
            ].join("|")
          )
        );

        const newAthletes: Athlete[] = [...athletes];

        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          if (row && row.length >= 3 && row[2]) {
            const rawName = String(row[2]).replace(/\(Seed\)/i, "");
            const name = normalizeCompetitionWhitespace(rawName);
            const team = normalizeCompetitionWhitespace(row[1] || "IND");
            const rawCat = String(row[3] || "Chung");
            const rawAge = String(row[4] || "");

            const cat = normalizeCompetitionField(rawCat, "cat");
            const age = normalizeCompetitionField(rawAge, "age");

            if (rawCat !== cat || rawAge !== age) {
              normalizedCount++;
            }

            const key = [
              getCompetitionKey(name),
              getCompetitionKey(team),
              getCompetitionKey(cat),
              getCompetitionKey(age),
            ].join("|");

            if (currentKeys.has(key)) {
              duplicateCount++;
            } else {
              newAthletes.push({
                id: `ath-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
                name,
                team,
                cat,
                age,
              });
              currentKeys.add(key);
              importCount++;
            }
          }
        }

        if (importCount > 0) {
          setAthletes(newAthletes);
          onTriggerToast(
            `Nạp thành công ${importCount} dòng VĐV mới! (Chuẩn hóa: ${normalizedCount}, Bỏ trùng: ${duplicateCount})`,
            "success"
          );
        } else {
          onTriggerToast("Không tìm thấy VĐV mới nào hoặc tệp bị trùng toàn bộ!", "info");
        }
      } catch (err) {
        onTriggerToast("Lỗi đọc file Excel. Vui lòng kiểm tra lại cấu trúc tệp!", "error");
      } finally {
        e.target.value = "";
      }
    };
    fileReader.readAsArrayBuffer(file);
  };

  const handleRefExcelImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isSecretary) {
      onTriggerToast("Thư ký không có quyền nạp trọng tài!", "error");
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    const fileReader = new FileReader();
    fileReader.onload = (evt) => {
      try {
        const arrayBuffer = evt.target?.result as ArrayBuffer;
        const workbook = XLSX.read(new Uint8Array(arrayBuffer), { type: "array" });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as any[][];

        let importCount = 0;
        let duplicateCount = 0;

        const currentKeys = new Set(
          referees.map((r) =>
            `${r.name.trim().toLowerCase()}|${(r.unit || "").trim().toLowerCase()}`
          )
        );

        const newRefs: Referee[] = [...referees];

        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          if (row && row.length >= 3 && row[2]) {
            const name = String(row[2]).trim();
            const unit = String(row[1] || "BTC").trim();
            const level = String(row[3] || "GĐ").trim().toUpperCase();

            const key = `${name.toLowerCase()}|${unit.toLowerCase()}`;

            if (currentKeys.has(key)) {
              duplicateCount++;
            } else {
              newRefs.push({
                id: `ref-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
                name,
                unit,
                level,
                group: "",
              });
              currentKeys.add(key);
              importCount++;
            }
          }
        }

        if (importCount > 0) {
          setReferees(newRefs);
          onTriggerToast(
            `Nạp thành công ${importCount} Trọng tài mới từ Excel! (Bỏ trùng: ${duplicateCount})`,
            "success"
          );
        } else {
          onTriggerToast("Không tìm thấy Trọng tài mới nào hoặc tệp bị trùng toàn bộ!", "info");
        }
      } catch (err) {
        onTriggerToast("Lỗi đọc file Excel. Vui lòng kiểm tra lại cấu trúc tệp!", "error");
      } finally {
        e.target.value = "";
      }
    };
    fileReader.readAsArrayBuffer(file);
  };

  const handleBulkManual = () => {
    if (isSecretary) {
      onTriggerToast("Thư ký không có quyền nạp thủ công dữ liệu!", "error");
      return;
    }
    if (!bulkText.trim()) {
      onTriggerToast("Vui lòng nhập danh sách dữ liệu!", "error");
      return;
    }
    const lines = bulkText.split("\n");
    let added = 0;

    if (dataType === "athletes") {
      const newAthletes = [...athletes];
      lines.forEach((line) => {
        const parts = line.split(/\t| {2,}/);
        if (parts.length >= 2) {
          const team = parts[0]?.trim() || "IND";
          const name = parts[1]?.trim() || "Không tên";
          const cat = normalizeCompetitionField(parts[2]?.trim() || "Chung", "cat");
          const age = normalizeCompetitionField(parts[3]?.trim() || "", "age");

          newAthletes.push({
            id: `ath-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
            name,
            team,
            cat,
            age,
          });
          added++;
        }
      });
      setAthletes(newAthletes);
      onTriggerToast(`Đã thêm thủ công ${added} VĐV thành công!`, "success");
    } else {
      const newRefs = [...referees];
      lines.forEach((line) => {
        const parts = line.split(/\t| {2,}/);
        if (parts.length >= 2) {
          const unit = parts[0]?.trim() || "BTC";
          const name = parts[1]?.trim() || "Không tên";
          const level = parts[2]?.trim().toUpperCase() || "GĐ";
          newRefs.push({
            id: `ref-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
            name,
            unit,
            level,
            group: "",
          });
          added++;
        }
      });
      setReferees(newRefs);
      onTriggerToast(`Đã thêm thủ công ${added} Trọng tài thành công!`, "success");
    }
    setBulkText("");
  };

  const deleteDataItem = (id: string) => {
    if (isSecretary) {
      onTriggerToast("Thư ký không có quyền xóa VĐV hoặc Trọng tài gốc!", "error");
      return;
    }
    if (dataType === "athletes") {
      setAthletes(athletes.filter((a) => a.id !== id));
      onTriggerToast("Đã xóa Vận động viên!", "info");
    } else {
      setReferees(referees.filter((r) => r.id !== id));
      onTriggerToast("Đã xóa Trọng tài!", "info");
    }
  };

  const createBackupJSON = () => {
    const snapshot = {
      exportedAt: new Date().toISOString(),
      data: {
        athletes,
        referees,
        matches,
        info,
        brackets,
      },
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `backup_taekwondo_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    onTriggerToast("Đã tải xuống file backup an toàn!", "success");
  };

  const handleRestoreBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isSecretary) {
      onTriggerToast("Thư ký không có quyền khôi phục hệ thống từ backup!", "error");
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const json = JSON.parse(evt.target?.result as string);
        const data = json.data || json;
        if (!data || !data.athletes) {
          onTriggerToast("Cấu trúc file backup JSON không đúng!", "error");
          return;
        }

        onRestoreBackup({
          athletes: data.athletes || [],
          referees: data.referees || [],
          matches: data.matches || [],
          info: data.info || { name: "", date: "" },
          brackets: data.brackets || {},
        });

        onTriggerToast("Đã khôi phục phục hồi toàn bộ dữ liệu thành công!", "success");
      } catch (err) {
        onTriggerToast("Lỗi đọc file JSON. Hãy chọn đúng tệp backup hợp lệ!", "error");
      } finally {
        e.target.value = "";
      }
    };
    reader.readAsText(file);
  };

  const triggerFactoryReset = () => {
    if (resetConfirmInput === "XOA") {
      onClearSystem();
      onTriggerToast("Đã xóa trắng toàn bộ dữ liệu hệ thống!", "success");
      setConfirmResetOpen(false);
      setConfirmInput("");
    } else {
      onTriggerToast("Từ xác nhận 'XOA' không chính xác!", "error");
    }
  };

  // Render lists based on selected type and filter
  const displayedItems = (() => {
    if (dataType === "athletes") {
      return athletes.filter((a) => !unitFilter || a.team === unitFilter);
    } else {
      return referees.filter((r) => !unitFilter || r.unit === unitFilter);
    }
  })();

  return (
    <div className="space-y-6">
      {/* 1. THÔNG TIN CHUNG */}
      <div className="bg-slate-900/40 p-5 rounded-xl border border-slate-700/60 shadow-lg">
        <label className="text-sm text-amber-400 font-bold block mb-2 uppercase tracking-wide">
          Thông tin chung Giải Đấu
        </label>
        <div className="space-y-3">
          <input
            type="text"
            className="w-full bg-slate-950/90 text-white border border-slate-700 focus:border-blue-500 rounded-lg p-3 text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed"
            placeholder="Tên giải đấu (Cúp Taekwondo...)"
            value={infoName}
            onChange={(e) => setInfoName(e.target.value)}
            disabled={isSecretary}
          />
          <input
            type="text"
            className="w-full bg-slate-950/90 text-white border border-slate-700 focus:border-blue-500 rounded-lg p-3 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            placeholder="Thời gian / Địa điểm (Ngày 20/06/2026...)"
            value={infoDate}
            onChange={(e) => setInfoDate(e.target.value)}
            disabled={isSecretary}
          />

          {!isSecretary ? (
            <>
              <label className="text-xs text-slate-400 font-bold block mt-3 mb-1 uppercase">
                TẢI LÊN LOGO GIẢI ĐẤU
              </label>
              <div className="flex items-center gap-3">
                <label className="flex-1 border-2 border-dashed border-slate-700 hover:border-blue-500 rounded-lg p-4 text-center cursor-pointer bg-slate-950/20 text-slate-400 hover:text-blue-400 transition duration-200">
                  <span className="text-xs font-semibold flex items-center justify-center gap-2">
                    <Upload size={14} /> Bấm để chọn file ảnh Logo (PNG, JPG)
                  </span>
                  <input type="file" hidden accept="image/*" onChange={handleLogoUpload} />
                </label>
                {info.logo && (
                  <img
                    src={info.logo}
                    alt="Logo Preview"
                    className="w-14 h-14 rounded-lg object-contain bg-slate-950 border border-slate-700 p-1"
                  />
                )}
              </div>

              <button
                onClick={saveTournamentInfo}
                className="w-full bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs uppercase p-3 rounded-lg cursor-pointer transition duration-150 tracking-wider shadow"
              >
                LƯU THÔNG TIN
              </button>
            </>
          ) : (
            <div className="text-[11px] text-amber-500 font-bold bg-amber-500/10 p-2.5 rounded-lg border border-amber-500/20 text-center uppercase tracking-wide">
              🔒 Tài khoản Thư ký: Không thể thay đổi Logo & thông tin giải
            </div>
          )}
        </div>
      </div>

      {/* 2. NẠP FILE EXCEL */}
      <div className="bg-slate-900/40 p-5 rounded-xl border border-slate-700/60 shadow-lg relative overflow-hidden space-y-4">
        <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/5 rounded-full blur-xl pointer-events-none"></div>
        
        <div>
          <label className="text-xs text-blue-400 font-bold block mb-2 uppercase tracking-wide flex items-center gap-2">
            <FileSpreadsheet size={14} /> Nạp VĐV từ file Excel
          </label>
          {!isSecretary ? (
            <label className="border border-dashed border-slate-700 hover:border-blue-500 rounded-lg p-3 text-center cursor-pointer bg-slate-950/20 text-slate-400 hover:text-blue-400 transition duration-200 block">
              <span className="text-xs font-bold block mb-1 text-slate-200">CHỌN FILE EXCEL VĐV (.xlsx, .xls)</span>
              <span className="text-[9px] text-slate-500 block mb-2">Cột 1: STT | Cột 2: Đơn vị | Cột 3: Tên VDV | Cột 4: Nội dung | Cột 5: Tuổi (không bắt buộc)</span>
              <span className="inline-block bg-blue-600/10 hover:bg-blue-600/20 border border-blue-500/30 text-blue-400 font-bold text-[9px] uppercase py-1 px-2.5 rounded">Chọn tập tin từ máy</span>
              <input type="file" hidden accept=".xlsx, .xls" onChange={handleExcelImport} />
            </label>
          ) : (
            <p className="text-slate-500 text-xs italic py-2 text-center bg-slate-950/40 border border-slate-800 rounded-lg">Chức năng nạp Excel dành riêng cho Trưởng ban giải (Admin).</p>
          )}
        </div>

        <div className="border-t border-slate-800/80 pt-3">
          <label className="text-xs text-emerald-400 font-bold block mb-2 uppercase tracking-wide flex items-center gap-2">
            <FileSpreadsheet size={14} /> Nạp Trọng Tài từ file Excel
          </label>
          {!isSecretary ? (
            <label className="border border-dashed border-slate-700 hover:border-emerald-500 rounded-lg p-3 text-center cursor-pointer bg-slate-950/20 text-slate-400 hover:text-emerald-400 transition duration-200 block">
              <span className="text-xs font-bold block mb-1 text-slate-200">CHỌN FILE EXCEL TRỌNG TÀI (.xlsx, .xls)</span>
              <span className="text-[9px] text-slate-500 block mb-2">Cột 1: STT | Cột 2: Đơn vị | Cột 3: Tên Trọng tài | Cột 4: Cấp bậc (TTC / GĐ)</span>
              <span className="inline-block bg-emerald-600/10 hover:bg-emerald-600/20 border border-emerald-500/30 text-emerald-400 font-bold text-[9px] uppercase py-1 px-2.5 rounded">Chọn tập tin từ máy</span>
              <input type="file" hidden accept=".xlsx, .xls" onChange={handleRefExcelImport} />
            </label>
          ) : (
            <p className="text-slate-500 text-xs italic py-2 text-center bg-slate-950/40 border border-slate-800 rounded-lg">Chức năng nạp Excel dành riêng cho Trưởng ban giải (Admin).</p>
          )}
        </div>
      </div>

      {/* 3. NHẬP THỦ CÔNG */}
      <div className="bg-slate-900/40 p-5 rounded-xl border border-slate-700/60 shadow-lg">
        <label className="text-xs text-slate-400 font-bold block mb-2 uppercase tracking-wide">
          Nhập VĐV / Trọng Tài Thủ Công
        </label>
        {!isSecretary ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 bg-slate-950/40 p-1 rounded-lg border border-slate-700">
              <button
                onClick={() => {
                  setDataType("athletes");
                  setUnitFilter("");
                }}
                className={`p-2 rounded font-bold text-xs uppercase transition duration-150 ${
                  dataType === "athletes" ? "bg-blue-600 text-white shadow" : "text-slate-400 hover:bg-slate-800"
                }`}
              >
                VĐV
              </button>
              <button
                onClick={() => {
                  setDataType("refs");
                  setUnitFilter("");
                }}
                className={`p-2 rounded font-bold text-xs uppercase transition duration-150 ${
                  dataType === "refs" ? "bg-blue-600 text-white shadow" : "text-slate-400 hover:bg-slate-800"
                }`}
              >
                Trọng Tài
              </button>
            </div>

            <textarea
              rows={4}
              className="w-full bg-slate-950/90 text-white border border-slate-700 focus:border-blue-500 rounded-lg p-3 text-xs font-mono"
              placeholder={
                dataType === "athletes"
                  ? "VĐV: Đơn vị [Tab] Tên [Tab] Nội dung [Tab] Tuổi\nVí dụ: Đà Nẵng\tNguyễn Văn A\tU18 Nam -53kg\tU14"
                  : "TT: Đơn vị [Tab] Tên [Tab] Cấp bậc (TTC/GĐ)\nVí dụ: SEUNG RI\tPhạm Văn Hòa\tTTC"
              }
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
            />

            <button
              onClick={handleBulkManual}
              className={`w-full font-bold text-xs uppercase p-3 rounded-lg cursor-pointer transition duration-150 flex items-center justify-center gap-2 shadow ${
                dataType === "athletes" ? "bg-emerald-600 hover:bg-emerald-500" : "bg-blue-600 hover:bg-blue-500"
              }`}
            >
              <Plus size={14} /> Nạp thủ công ({dataType === "athletes" ? "VĐV" : "Trọng tài"})
            </button>
          </div>
        ) : (
          <p className="text-slate-500 text-xs italic py-2 text-center bg-slate-950/40 border border-slate-800 rounded-lg">Chức năng nhập thủ công dành riêng cho Trưởng ban giải (Admin).</p>
        )}
      </div>

      {/* 4. QUẢN LÝ DỮ LIỆU GỐC */}
      <div className="bg-slate-900/40 p-5 rounded-xl border border-slate-700/60 shadow-lg">
        <label className="text-sm text-amber-400 font-bold block mb-3 uppercase tracking-wide">
          Quản Lý Dữ Liệu Gốc ({displayedItems.length})
        </label>
        <div className="flex gap-2 mb-3">
          <select
            className="flex-1 bg-slate-950 border border-slate-700 text-white rounded p-2 text-xs"
            value={dataType}
            onChange={(e: any) => {
              setDataType(e.target.value);
              setUnitFilter("");
            }}
          >
            <option value="athletes">Vận Động Viên</option>
            <option value="refs">Trọng Tài</option>
          </select>
          <select
            className="flex-1 bg-slate-950 border border-slate-700 text-white rounded p-2 text-xs"
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
          >
            <option value="">Tất cả Đơn Vị</option>
            {dataType === "athletes"
              ? uniqueTeams.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))
              : uniqueRefUnits.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
          </select>
        </div>

        {dataType === "refs" && !isSecretary && (
          <div className="mb-3">
            {!confirmClearRefs ? (
              <button
                type="button"
                onClick={() => setConfirmClearRefs(true)}
                className="w-full py-2 px-3 bg-rose-600/10 hover:bg-rose-600/20 text-rose-400 border border-rose-500/20 rounded text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 size={13} /> RESET / XÓA SẠCH TRỌNG TÀI
              </button>
            ) : (
              <div className="flex items-center justify-between bg-rose-950/20 border border-rose-550/30 p-2 rounded gap-2">
                <span className="text-[10px] text-rose-400 font-semibold">Bạn có chắc chắn muốn xóa sạch TOÀN BỘ TRỌNG TÀI?</span>
                <div className="flex gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setReferees([]);
                      setConfirmClearRefs(false);
                      onTriggerToast("Đã xóa sạch danh sách Trọng tài khỏi hệ thống!", "success");
                    }}
                    className="bg-rose-600 hover:bg-rose-500 text-white font-bold text-[10px] px-2 py-1 rounded cursor-pointer"
                  >
                    Xóa sạch
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearRefs(false)}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[10px] px-2 py-1 rounded cursor-pointer"
                  >
                    Hủy
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="max-h-60 overflow-y-auto space-y-1.5 border border-slate-700/50 bg-slate-950/60 rounded-xl p-2">
          {displayedItems.length === 0 ? (
            <p className="text-slate-500 text-center py-4 text-xs italic">Không tìm thấy bản ghi nào.</p>
          ) : (
            displayedItems.map((item) => {
              const isAthlete = "cat" in item;
              return (
                <div
                  key={item.id}
                  className="flex justify-between items-center bg-slate-900/40 border border-slate-800 p-2.5 rounded-lg text-xs gap-3 hover:bg-slate-900 transition"
                >
                  <div className="min-width-0 flex-1">
                    <span className="font-semibold text-white">{item.name}</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      {isAthlete
                        ? `${item.team} | ${(item as Athlete).cat} - ${(item as Athlete).age}`
                        : `${(item as Referee).unit} | Cấp: ${(item as Referee).level} ${(item as Referee).group ? `| Sân ${(item as Referee).group}` : ""}`}
                    </span>
                  </div>
                  {!isSecretary && (
                    <button
                      onClick={() => deleteDataItem(item.id)}
                      className="p-1 px-2 bg-rose-600/10 hover:bg-rose-600/20 text-rose-400 rounded-md transition duration-150"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 4.5. QUẢN LÝ TÀI KHOẢN ĐĂNG NHẬP */}
      {currentUserRole === "admin" && (
        <div className="bg-slate-900/40 p-5 rounded-xl border border-slate-700/60 shadow-lg space-y-4">
          <label className="text-sm text-amber-400 font-bold block uppercase tracking-wide flex items-center gap-2">
            <Users size={15} /> Quản lý tài khoản Ban Tổ Chức
          </label>

          <form onSubmit={handleCreateAccount} className="space-y-3 bg-slate-950/40 p-3.5 rounded-lg border border-slate-800">
            <span className="text-[10px] text-blue-400 font-extrabold uppercase tracking-widest block flex items-center gap-1">
              <UserPlus size={12} /> Tạo tài khoản mới
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <input
                type="text"
                placeholder="Họ và tên thư ký/admin"
                className="w-full bg-slate-950 border border-slate-700 text-white rounded p-2 outline-none focus:border-amber-400"
                value={newAccName}
                onChange={(e) => setNewAccName(e.target.value)}
                required
              />
              <input
                type="email"
                placeholder="Email đăng nhập"
                className="w-full bg-slate-950 border border-slate-700 text-white rounded p-2 outline-none focus:border-amber-400"
                value={newAccEmail}
                onChange={(e) => setNewAccEmail(e.target.value)}
                required
              />
              <input
                type="password"
                placeholder="Mật khẩu"
                className="w-full bg-slate-950 border border-slate-700 text-white rounded p-2 outline-none focus:border-amber-400"
                value={newAccPassword}
                onChange={(e) => setNewAccPassword(e.target.value)}
                required
              />
              <select
                className="w-full bg-slate-950 border border-slate-700 text-white rounded p-2 outline-none cursor-pointer focus:border-amber-400 font-semibold"
                value={newAccRole}
                onChange={(e: any) => setNewAccRole(e.target.value)}
              >
                <option value="secretary1">Thư ký Sân 1 (Thư ký 1)</option>
                <option value="secretary2">Thư ký Sân 2 (Thư ký 2)</option>
                <option value="secretary3">Thư ký Sân 3 (Thư ký 3)</option>
                <option value="secretary4">Thư ký Sân 4 (Thư ký 4)</option>
                <option value="admin">Trưởng ban giải (Admin)</option>
              </select>
            </div>

            <button
              type="submit"
              className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[10px] uppercase p-2 rounded transition shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <UserPlus size={13} /> Tạo & Lưu tài khoản
            </button>
          </form>

          {/* Account List */}
          <div className="space-y-1.5 max-h-48 overflow-y-auto bg-slate-950/60 p-2.5 rounded-lg border border-slate-800">
            <span className="text-[10px] text-slate-500 font-bold block uppercase tracking-wide">Danh sách tài khoản truy cập:</span>
            {userAccounts.map((acc) => (
              <div
                key={acc.email}
                className="flex justify-between items-center bg-slate-900/50 border border-slate-800/80 px-2.5 py-2 rounded text-xs hover:border-slate-700 transition"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-white text-[11px]">{acc.name}</span>
                    <span className={`text-[8px] font-extrabold uppercase px-1.5 py-0.5 rounded leading-none ${
                        acc.role === "admin"
                          ? "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                          : acc.role === "secretary1"
                          ? "bg-blue-500/10 text-blue-400 border border-blue-500/20"
                          : acc.role === "secretary2"
                          ? "bg-purple-500/10 text-purple-400 border border-purple-500/20"
                          : acc.role === "secretary3"
                          ? "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20"
                          : "bg-teal-500/10 text-teal-400 border border-teal-500/20"
                      }`}>
                      {acc.role === "admin"
                        ? "Admin"
                        : acc.role === "secretary1"
                        ? "Thư ký 1"
                        : acc.role === "secretary2"
                        ? "Thư ký 2"
                        : acc.role === "secretary3"
                        ? "Thư ký 3"
                        : "Thư ký 4"}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono block mt-0.5">{acc.email} | MK: {acc.password || "admin"}</span>
                </div>
                <div className="flex items-center gap-1">
                  {currentUserRole === "admin" && (
                    <button
                      type="button"
                      onClick={() => handleStartEditAccount(acc)}
                      className="text-amber-400 hover:text-amber-300 p-1.5 hover:bg-amber-500/10 rounded border border-transparent hover:border-amber-500/15 cursor-pointer transition"
                      title="Chỉnh sửa tài khoản"
                    >
                      <Edit size={13} />
                    </button>
                  )}
                  {currentUserRole === "admin" && acc.email !== "admin@tdannangtkd.com" && (
                    <button
                      type="button"
                      onClick={() => handleDeleteAccount(acc.email)}
                      className="text-rose-400 hover:text-rose-300 p-1.5 hover:bg-rose-500/10 rounded border border-transparent hover:border-rose-500/15 cursor-pointer transition"
                      title="Xóa tài khoản này"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. BACKUP & AN TOÀN */}
      <div className="bg-slate-900/40 p-5 rounded-xl border border-slate-700/60 shadow-lg space-y-3">
        <label className="text-xs text-slate-400 font-bold block uppercase tracking-wide flex items-center gap-2">
          <Shield size={14} className="text-emerald-400" /> Thông Tin Toàn Bộ Hệ Thống
        </label>
        
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 text-center">
            <span className="block text-[10px] text-slate-500 uppercase font-bold">Vận Động Viên</span>
            <span className="text-amber-400 font-mono text-base font-bold">{athletes.length}</span>
          </div>
          <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 text-center">
            <span className="block text-[10px] text-slate-500 uppercase font-bold">Trọng Tài</span>
            <span className="text-blue-400 font-mono text-base font-bold">{referees.length}</span>
          </div>
          <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 text-center">
            <span className="block text-[10px] text-slate-500 uppercase font-bold">Số Trận đấu</span>
            <span className="text-red-400 font-mono text-base font-bold">{matches.length}</span>
          </div>
          <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 text-center">
            <span className="block text-[10px] text-slate-500 uppercase font-bold">Sơ đồ nhánh</span>
            <span className="text-emerald-400 font-mono text-base font-bold">{Object.keys(brackets).length}</span>
          </div>
        </div>

         <div className="space-y-2">
          <button
            onClick={createBackupJSON}
            className="w-full bg-emerald-600/10 hover:bg-emerald-600/20 border border-emerald-500/30 text-emerald-400 font-bold text-xs uppercase p-3 rounded-lg cursor-pointer transition duration-150 flex items-center justify-center gap-2"
          >
            <Download size={14} /> Tải backup snapshot JSON về máy
          </button>

          {!isSecretary && (
            <>
              <label className="w-full bg-blue-600/10 hover:bg-blue-600/20 border border-blue-500/30 text-blue-400 font-bold text-xs uppercase p-3 rounded-lg cursor-pointer transition duration-150 flex items-center justify-center gap-2">
                <RefreshCw size={14} /> Khôi phục từ backup JSON
                <input type="file" hidden accept=".json" onChange={handleRestoreBackup} />
              </label>

              <button
                onClick={() => setConfirmResetOpen(true)}
                className="w-full border border-rose-500/30 hover:bg-rose-500/10 text-rose-500 font-bold text-xs uppercase p-3 rounded-lg cursor-pointer transition duration-150 flex items-center justify-center gap-2 shadow"
              >
                <Trash2 size={13} /> Xóa TOÀN BỘ HỆ THỐNG
              </button>
            </>
          )}

          {isSecretary && (
            <div className="text-[10px] text-amber-500/80 bg-slate-950/60 p-2 text-center rounded border border-slate-800 italic">
              🔒 Tài khoản Thư ký: Không thể khôi phục file hoặc xóa trắng dữ liệu hệ thống.
            </div>
          )}
        </div>
      </div>

      {/* CONFIRM RESET MODAL DIALOG */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-slate-900 border border-rose-500 p-6 rounded-xl shadow-2xl max-width-md w-full text-center space-y-4">
            <h3 className="text-lg font-bold text-rose-500 uppercase tracking-wide">⚠️ Khôi phục cài đặt gốc!</h3>
            <p className="text-sm text-slate-300">
              Thao tác này sẽ xóa sạch toàn bộ danh sách vận động viên, trọng tài, trận đấu, dải lịch và các brackets sơ đồ đã lập.
            </p>
            <p className="text-xs text-slate-400">
              Để xác nhận, vui lòng gõ chính xác từ: <b className="text-yellow-400 select-all">XOA</b> vào ô bên dưới:
            </p>
            <input
              type="text"
              className="w-full bg-slate-950 border border-slate-700 text-amber-400 font-bold text-center tracking-widest text-lg rounded-lg p-2 mt-2 outline-none focus:border-rose-500"
              placeholder="XOA"
              value={resetConfirmInput}
              onChange={(e) => setConfirmInput(e.target.value)}
            />
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => {
                  setConfirmResetOpen(false);
                  setConfirmInput("");
                }}
                className="flex-1 bg-slate-800 text-white font-bold text-xs uppercase p-3 rounded-lg cursor-pointer hover:bg-slate-700"
              >
                HỦY BỎ
              </button>
              <button
                onClick={triggerFactoryReset}
                className="flex-1 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs uppercase p-3 rounded-lg cursor-pointer shadow-lg"
              >
                XÁC NHẬN XÓA
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM DELETE ACCOUNT MODAL DIALOG */}
      {accountToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-slate-900 border border-slate-700 p-6 rounded-2xl shadow-2xl max-w-sm w-full space-y-4">
            <h3 className="text-sm font-black text-rose-400 uppercase tracking-widest flex items-center gap-2 border-b border-slate-800 pb-2">
              ⚠️ Xác Nhận Xóa Tài Khoản
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Bạn có chắc chắn muốn xóa tài khoản đăng nhập <b className="text-white font-mono block p-1.5 bg-slate-950 rounded border border-slate-800 mt-1">{accountToDelete}</b> khỏi danh sách truy cập hệ thống?
            </p>
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setAccountToDelete(null)}
                className="flex-1 bg-slate-800 hover:bg-slate-750 text-slate-300 font-bold text-xs uppercase p-2.5 rounded-lg border border-slate-700 cursor-pointer transition"
              >
                Hủy bỏ
              </button>
              <button
                onClick={confirmDeleteAccount}
                className="flex-1 bg-rose-600 hover:bg-rose-500 text-white font-black text-xs uppercase p-2.5 rounded-lg cursor-pointer shadow-lg transition"
              >
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT ACCOUNT MODAL DIALOG */}
      {accountToEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-slate-900 border border-slate-700/80 p-6 rounded-2xl shadow-2xl max-w-md w-full space-y-4 text-left">
            <h3 className="text-sm font-black text-amber-400 uppercase tracking-widest flex items-center gap-2 border-b border-slate-800 pb-2">
              ✏️ Chỉnh Sửa Tài Khoản Ban Tổ Chức
            </h3>
            <form onSubmit={handleUpdateAccount} className="space-y-4 text-xs">
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 font-extrabold uppercase">Họ và tên (Đổi tên hiển thị):</label>
                  <input
                    type="text"
                    required
                    className="w-full bg-slate-950 border border-slate-700 text-white rounded p-2.5 outline-none focus:border-amber-400 font-sans text-sm"
                    value={editAccName}
                    onChange={(e) => setEditAccName(e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 font-extrabold uppercase">Email đăng nhập:</label>
                  <input
                    type="email"
                    required
                    className="w-full bg-slate-950 border border-slate-700 text-white rounded p-2.5 outline-none focus:border-amber-400 font-mono text-sm"
                    value={editAccEmail}
                    onChange={(e) => setEditAccEmail(e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 font-extrabold uppercase">Mật khẩu đăng nhập:</label>
                  <input
                    type="text"
                    required
                    className="w-full bg-slate-950 border border-slate-700 text-white rounded p-2.5 outline-none focus:border-amber-400 font-mono text-sm"
                    value={editAccPassword}
                    onChange={(e) => setEditAccPassword(e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 font-extrabold uppercase">Vai trò / Phân quyền:</label>
                  <select
                    className="w-full bg-slate-950 border border-slate-700 text-white rounded p-2.5 outline-none cursor-pointer focus:border-amber-400 font-semibold text-sm"
                    value={editAccRole}
                    onChange={(e: any) => setEditAccRole(e.target.value)}
                    disabled={accountToEdit.email === "admin@tkdgialai.com"}
                  >
                    <option value="admin">Trưởng ban giải (Admin)</option>
                    <option value="secretary1">Thư ký Sân 1 (Thư ký 1)</option>
                    <option value="secretary2">Thư ký Sân 2 (Thư ký 2)</option>
                    <option value="secretary3">Thư ký Sân 3 (Thư ký 3)</option>
                    <option value="secretary4">Thư ký Sân 4 (Thư ký 4)</option>
                  </select>
                  {accountToEdit.email === "admin@tkdgialai.com" && (
                    <span className="text-[9px] text-slate-500 block italic mt-1 font-sans">Mặc định: không sửa phân quyền cho tài khoản Admin chính hệ thống.</span>
                  )}
                </div>
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setAccountToEdit(null)}
                  className="flex-1 bg-slate-800 hover:bg-slate-750 text-slate-300 font-bold uppercase p-2.5 rounded-lg border border-slate-700 cursor-pointer transition text-[10px]"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black uppercase p-2.5 rounded-lg cursor-pointer shadow-lg transition text-[10px]"
                >
                  Cập nhật tài khoản
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
