import React, { useState, useEffect, useRef } from "react";
import { 
  Athlete, 
  Referee, 
  Match, 
  Bracket, 
  TournamentInfo, 
  AssignedRef, 
  Participant,
  MatchNode,
  UserAccount
} from "./types";
import { 
  initialTournamentInfo, 
  sampleAthletes, 
  sampleReferees, 
  sampleMatches, 
  presetBrackets 
} from "./data";
import { 
  compareCompetitionLabels 
} from "./utils/vietnamese";
import { 
  walkBracketMatches 
} from "./utils/bracketGenerator";

// Admin tabs
import AdminOverview from "./components/AdminOverview";
import AdminMatches from "./components/AdminMatches";
import AdminRefs from "./components/AdminRefs";
import AdminSchema from "./components/AdminSchema";

// Public tabs
import PublicCourts from "./components/PublicCourts";
import PublicBracket from "./components/PublicBracket";
import PublicSchedule from "./components/PublicSchedule";
import MedalsWidget from "./components/MedalsWidget";

// Icons
import { Menu, LogIn, LogOut, ShieldAlert, AlertCircle, Award, CheckCircle, Info, ExternalLink, Eye, EyeOff } from "lucide-react";

export default function App() {
  // --- STATE CORE DATA ---
  const [info, setInfo] = useState<TournamentInfo>(() => {
    const raw = localStorage.getItem("tkd_tournament_info");
    return raw ? JSON.parse(raw) : initialTournamentInfo;
  });

  const [athletes, setAthletes] = useState<Athlete[]>(() => {
    const raw = localStorage.getItem("tkd_athletes");
    return raw ? JSON.parse(raw) : sampleAthletes;
  });

  const [referees, setReferees] = useState<Referee[]>(() => {
    const raw = localStorage.getItem("tkd_referees");
    return raw ? JSON.parse(raw) : sampleReferees;
  });

  const [matches, setMatches] = useState<Match[]>(() => {
    const raw = localStorage.getItem("tkd_matches");
    return raw ? JSON.parse(raw) : sampleMatches;
  });

  const [brackets, setBrackets] = useState<Record<string, Bracket>>(() => {
    const raw = localStorage.getItem("tkd_brackets");
    return raw ? JSON.parse(raw) : presetBrackets;
  });

  // User accounts list with default admin and secretary accounts
  const [userAccounts, setUserAccounts] = useState<UserAccount[]>(() => {
    const raw = localStorage.getItem("tkd_user_accounts");
    if (raw) return JSON.parse(raw);
    return [
      { email: "admin@tkdgialai.com", password: "admin", role: "admin", name: "Trưởng ban giải (Admin)" },
      { email: "thuky1@tkd.com", password: "thuky1", role: "secretary1", name: "Thư ký Sân 1 (Thư ký 1)" },
      { email: "thuky2@tkd.com", password: "thuky2", role: "secretary2", name: "Thư ký Sân 2 (Thư ký 2)" },
      { email: "thuky3@tkd.com", password: "thuky3", role: "secretary3", name: "Thư ký Sân 3 (Thư ký 3)" },
      { email: "thuky4@tkd.com", password: "thuky4", role: "secretary4", name: "Thư ký Sân 4 (Thư ký 4)" },
    ];
  });

  // User auth & role simulation states
  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    return localStorage.getItem("tkd_logged_in") === "true";
  });
  const [currentUserRole, setCurrentUserRole] = useState(() => {
    return localStorage.getItem("tkd_user_role") || "guest"; // "admin" | "secretary1" | "secretary2" | "secretary3" | "secretary4" | "guest"
  });
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");

  const [version, setVersion] = useState<number>(0);
  const [isFirstLoad, setIsFirstLoad] = useState<boolean>(true);
  const lastSavedJsonRef = useRef<string>("");

  // Load from server on mount
  useEffect(() => {
    fetch("/api/tournament")
      .then((res) => {
        if (!res.ok) throw new Error("HTTP error " + res.status);
        return res.json();
      })
      .then((data) => {
        if (data && data.info) {
          const snapshot = JSON.stringify({
            info: data.info,
            athletes: data.athletes,
            referees: data.referees,
            matches: data.matches,
            brackets: data.brackets,
            userAccounts: data.userAccounts,
          });
          lastSavedJsonRef.current = snapshot;

          setInfo(data.info);
          setAthletes(data.athletes);
          setReferees(data.referees);
          setMatches(data.matches);
          setBrackets(data.brackets);
          setUserAccounts(data.userAccounts);
          setVersion(data.version || 1);
        }
        setIsFirstLoad(false);
      })
      .catch((err) => {
        console.error("Error loading tournament data on mount:", err);
        setIsFirstLoad(false);
      });
  }, []);

  // Sync state changes to server (debounced)
  useEffect(() => {
    if (isFirstLoad) return;

    // Check if current user has write permissions (not guest/spectator)
    const isGuest = currentUserRole === "guest";
    if (isGuest) return;

    const payload = {
      info,
      athletes,
      referees,
      matches,
      brackets,
      userAccounts,
    };

    const payloadJson = JSON.stringify(payload);

    // If data is identical to the last saved/synced data, don't write to server
    if (payloadJson === lastSavedJsonRef.current) {
      return;
    }

    const timer = setTimeout(() => {
      fetch("/api/tournament/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payloadJson,
      })
        .then((res) => {
          if (!res.ok) throw new Error("HTTP error " + res.status);
          return res.json();
        })
        .then((data) => {
          if (data && data.version) {
            lastSavedJsonRef.current = payloadJson;
            setVersion(data.version);
          }
        })
        .catch((err) => console.error("Error saving data to server:", err));
    }, 800); // 800ms debounce to avoid high-frequency updates during scoring

    return () => clearTimeout(timer);
  }, [info, athletes, referees, matches, brackets, userAccounts, isFirstLoad, currentUserRole]);

  // Sync to local storage as fallback/cache
  useEffect(() => {
    localStorage.setItem("tkd_tournament_info", JSON.stringify(info));
  }, [info]);

  useEffect(() => {
    localStorage.setItem("tkd_athletes", JSON.stringify(athletes));
  }, [athletes]);

  useEffect(() => {
    localStorage.setItem("tkd_referees", JSON.stringify(referees));
  }, [referees]);

  useEffect(() => {
    localStorage.setItem("tkd_matches", JSON.stringify(matches));
  }, [matches]);

  useEffect(() => {
    localStorage.setItem("tkd_brackets", JSON.stringify(brackets));
  }, [brackets]);

  useEffect(() => {
    localStorage.setItem("tkd_user_accounts", JSON.stringify(userAccounts));
  }, [userAccounts]);

  // Poll server for changes every 2.5 seconds (real-time spectator and admin sync)
  useEffect(() => {
    if (isFirstLoad) return;

    const interval = setInterval(() => {
      fetch(`/api/tournament/poll?version=${version}`)
        .then((res) => {
          if (!res.ok) throw new Error("HTTP error " + res.status);
          return res.json();
        })
        .then((data) => {
          if (data && data.hasUpdate) {
            const snapshot = JSON.stringify({
              info: data.data.info,
              athletes: data.data.athletes,
              referees: data.data.referees,
              matches: data.data.matches,
              brackets: data.data.brackets,
              userAccounts: data.data.userAccounts,
            });
            lastSavedJsonRef.current = snapshot;

            // Update client states with the newer server state
            setInfo(data.data.info);
            setAthletes(data.data.athletes);
            setReferees(data.data.referees);
            setMatches(data.data.matches);
            setBrackets(data.data.brackets);
            setUserAccounts(data.data.userAccounts);
            setVersion(data.version);
          }
        })
        .catch((err) => console.error("Error polling for state updates:", err));
    }, 2500);

    return () => clearInterval(interval);
  }, [version, isFirstLoad]);

  // Control tabs
  const [activeAdminTab, setActiveAdminTab] = useState<number>(0); // 0: Overview, 1: Trận, 2: Trọng tài, 3: Sơ đồ
  const [activePublicTab, setActivePublicTab] = useState<"courts" | "bracket" | "schedule">("courts");
  const [selectedCategory, setSelectedCategory] = useState<string>("U14 Nam -33kg");

  // Mobile drawer sidebar
  const [sidebarActive, setSidebarActive] = useState(false);

  // Desktop sidebar collapse/expand state
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);

  // App active match-code allocation suggest helper
  const [matchCodeSchedules, setMatchCodeSchedules] = useState<Record<string, string>>({}); // (court|date) -> suggest code

  // Editing match pointer
  const [editingMatch, setEditingMatch] = useState<Match | null>(null);
  const [matchToDelete, setMatchToDelete] = useState<Match | null>(null);

  // Toasts / Custom notifications list
  const [toasts, setToasts] = useState<{ id: string; msg: string; type: "success" | "error" | "info" }[]>([]);

  // Scoring auto update helper trigger on scoreboard
  const triggerToast = (msg: string, type: "success" | "error" | "info" = "info") => {
    const id = Date.now().toString() + Math.random().toString(36).substr(2, 4);
    setToasts((prev) => [...prev, { id, msg, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  // MOCK LOGIN SIMULATION HANDLERS
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const email = emailInput.trim().toLowerCase();
    const pass = passwordInput.trim();

    if (!email || !pass) {
      triggerToast("Vui lòng nhập tài khoản email và mật khẩu!", "error");
      return;
    }

    const foundAcc = userAccounts.find(
      (acc) => acc.email.trim().toLowerCase() === email && (acc.password || "admin") === pass
    );

    if (foundAcc) {
      setIsLoggedIn(true);
      setCurrentUserRole(foundAcc.role);
      localStorage.setItem("tkd_logged_in", "true");
      localStorage.setItem("tkd_user_role", foundAcc.role);
      localStorage.setItem("tkd_user_name", foundAcc.name);

      triggerToast(`Đăng nhập thành công! Xin chào ${foundAcc.name}`, "success");
      setEmailInput("");
      setPasswordInput("");
    } else {
      triggerToast("Tài khoản hoặc mật khẩu không chính xác!", "error");
    }
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    setCurrentUserRole("guest");
    localStorage.setItem("tkd_logged_in", "false");
    localStorage.setItem("tkd_user_role", "guest");
    triggerToast("Đã đăng xuất hệ thống quản trị!", "info");
    setActiveAdminTab(0);
  };

  // Score controller logic
  const handleModifyScore = (matchId: string, playerNum: 1 | 2, diff: number) => {
    // 1: Red (Score1), 2: Blue (Score2)
    setMatches(
      matches.map((m) => {
        if (m.id === matchId) {
          const s1 = playerNum === 1 ? Math.max(0, m.score1 + diff) : m.score1;
          const s2 = playerNum === 2 ? Math.max(0, m.score2 + diff) : m.score2;
          return { ...m, score1: s1, score2: s2, updatedAt: Date.now() };
        }
        return m;
      })
    );
  };

  // Match status logic (WAIT -> LIVE -> DONE)
  const handleUpdateStatus = (matchId: string, status: "WAIT" | "LIVE" | "DONE") => {
    const time = Date.now();
    const updated = matches.map((m) => {
      if (m.id === matchId) {
        const payload: Match = {
          ...m,
          status,
          updatedAt: time,
        };
        if (status === "LIVE") payload.startedAt = time;
        if (status === "DONE") payload.completedAt = time;
        return payload;
      }
      return m;
    });

    setMatches(updated);

    const changedMatch = updated.find((m) => m.id === matchId);
    if (changedMatch) {
      if (status === "LIVE") {
        triggerToast(`Bắt đầu trận đấu mã ${changedMatch.code}!`, "success");
      } else if (status === "DONE") {
        triggerToast(`Đã lưu kết quả trận đấu mã ${changedMatch.code}!`, "success");
        // Trigger automatic flow propagation inside brackets!
        handleAutoAdvanceBracketWinner(changedMatch);
      }
    }
  };

  // Automatic advances bracket winner on tournament completed
  const handleAutoAdvanceBracketWinner = (match: Match) => {
    if (match.status !== "DONE") return;

    const scoreRed = match.score1;
    const scoreBlue = match.score2;
    if (scoreRed === scoreBlue) return; // avoid advancing on exact draw score

    const winnerName = scoreRed > scoreBlue ? match.athleteA : match.athleteB;

    let targetBracketKey = "";
    let bObj: Bracket | null = null;

    // Search where this match code is referenced inside drawn brackets
    Object.entries(brackets).forEach(([key, b]) => {
      walkBracketMatches(b as Bracket, (node) => {
        if (String(node.id).trim() === String(match.code).trim()) {
          targetBracketKey = key;
          bObj = b as Bracket;
        }
      });
    });

    if (!bObj || !targetBracketKey) return;

    // Find and propagate inside the nested tree lists
    const cloned = JSON.parse(JSON.stringify(bObj)) as Bracket;
    const cleanWinnerName = winnerName.trim().toLowerCase();

    let updated = false;

    const advanceNode = (nodes: MatchNode[][], side: "left" | "right") => {
      for (let rIdx = 0; rIdx < nodes.length; rIdx++) {
        const round = nodes[rIdx];
        for (let mIdx = 0; mIdx < round.length; mIdx++) {
          const node = round[mIdx];
          if (String(node.id).trim() === String(match.code).trim()) {
            const winnerObj =
              node.p1?.name.trim().toLowerCase() === cleanWinnerName
                ? node.p1
                : node.p2?.name.trim().toLowerCase() === cleanWinnerName
                ? node.p2
                : null;

            if (winnerObj) {
              node.winner = winnerObj;
              updated = true;

              // Propagate onto next round
              const nextRoundIdx = rIdx + 1;
              if (nextRoundIdx < roundsCount(cloned, side)) {
                const nextMatchIdx = Math.floor(mIdx / 2);
                const nextNode = nodes[nextRoundIdx][nextMatchIdx];
                if (mIdx % 2 === 0) {
                  nextNode.p1 = winnerObj;
                } else {
                  nextNode.p2 = winnerObj;
                }
              } else {
                // Sent to final match center
                if (side === "left") {
                  if (cloned.finalMatch) cloned.finalMatch.p1 = winnerObj;
                } else {
                  if (cloned.finalMatch) cloned.finalMatch.p2 = winnerObj;
                }
              }
            }
          }
        }
      }
    };

    advanceNode(cloned.leftBracket || [], "left");
    advanceNode(cloned.rightBracket || [], "right");

    // Check final match node winner
    if (cloned.finalMatch && String(cloned.finalMatch.id).trim() === String(match.code).trim()) {
      const finalWinnerObj =
        cloned.finalMatch.p1?.name.trim().toLowerCase() === cleanWinnerName
          ? cloned.finalMatch.p1
          : cloned.finalMatch.p2?.name.trim().toLowerCase() === cleanWinnerName
          ? cloned.finalMatch.p2
          : null;

      if (finalWinnerObj) {
        cloned.finalMatch.winner = finalWinnerObj;
        updated = true;
      }
    }

    if (updated) {
      setBrackets((prev) => ({
        ...prev,
        [targetBracketKey]: cloned,
      }));
      triggerToast(`Đã tự động chuyển VĐV thắng cuộc vào vòng tiếp theo trên sơ đồ "${targetBracketKey}"!`, "success");
    }
  };

  const roundsCount = (b: Bracket, side: "left" | "right") => {
    return side === "left" ? (b.leftBracket?.length || 0) : (b.rightBracket?.length || 0);
  };

  const handleEditMatchClick = (matchId: string) => {
    const found = matches.find((m) => m.id === matchId);
    if (found) {
      setEditingMatch(found);
      setActiveAdminTab(1); // switch tab to 'Trận'
      setSidebarActive(true); // make sure sidebar is expanded
    }
  };

  const handleDeleteMatch = (matchId: string) => {
    const found = matches.find((m) => m.id === matchId);
    if (found) {
      setMatchToDelete(found);
    }
  };

  const confirmDeleteMatch = () => {
    if (matchToDelete) {
      setMatches(matches.filter((m) => m.id !== matchToDelete.id));
      triggerToast(`Đã xóa thành công trận đấu ${matchToDelete.code}!`, "success");
      setMatchToDelete(null);
    }
  };

  // Allocation matches suggest code builder
  const handleAutoSuggestCode = (court: string, date: string): string => {
    const courtMatches = matches.filter((m) => m.date === date && m.court === court);
    const startRange = 100 * parseInt(court, 10); // e.g. 100, 200, 300, 400
    let maxCode = startRange;
    courtMatches.forEach((m) => {
      const codeVal = parseInt(m.code, 10);
      if (Number.isFinite(codeVal) && codeVal >= startRange && codeVal > maxCode) {
        maxCode = codeVal;
      }
    });
    return String(maxCode === startRange ? startRange + 1 : maxCode + 1);
  };

  const handleClearMatches = () => {
    setMatches([]);
  };

  const handleRestoreBackup = (state: { athletes: Athlete[]; referees: Referee[]; matches: Match[]; info: TournamentInfo; brackets: Record<string, Bracket> }) => {
    setAthletes(state.athletes);
    setReferees(state.referees);
    setMatches(state.matches);
    setInfo(state.info);
    setBrackets(state.brackets);
  };

  const handleClearSystem = () => {
    setInfo({ name: "", date: "" });
    setAthletes([]);
    setReferees([]);
    setMatches([]);
    setBrackets({});
    setSelectedCategory("");
  };

  const handleExportSavedBracketsPDF = (keys: string[]) => {
    if (keys.length === 0) {
      triggerToast("Chưa chọn sơ đồ nào để in!", "error");
      return;
    }
    // Simple native browser printing helper, leveraging CSS @media print styles
    triggerToast("Đang chuẩn bị in sơ đồ... Hãy dùng chế độ 'Lưu dạng PDF' trong hộp thoại của hệ thống!", "info");
    setTimeout(() => {
      window.print();
    }, 500);
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden text-slate-200 bg-slate-950 font-sans relative">
      {/* BACKGROUND GRAPHICS ACCENTS */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-blue-500/5 rounded-full blur-3xl pointer-events-none z-0"></div>
      <div className="absolute bottom-0 left-0 w-96 h-96 bg-red-500/5 rounded-full blur-3xl pointer-events-none z-0"></div>

      {/* TOAST SYSTEM CONTAINER */}
      <div className="fixed top-5 right-5 z-[999] space-y-2 pointer-events-none max-w-sm w-full">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`p-3.5 rounded-xl border shadow-xl flex items-center gap-3 transition-all duration-300 pointer-events-auto transform translate-y-0 ${
              t.type === "success"
                ? "bg-slate-900 border-emerald-500/30 text-emerald-400"
                : t.type === "error"
                ? "bg-slate-900 border-rose-500/30 text-rose-450"
                : "bg-slate-900 border-slate-750 text-sky-400"
            }`}
          >
            {t.type === "success" ? (
              <CheckCircle size={18} className="shrink-0" />
            ) : t.type === "error" ? (
              <AlertCircle size={18} className="shrink-0" />
            ) : (
              <Info size={18} className="shrink-0" />
            )}
            <span className="text-xs font-semibold leading-relaxed">{t.msg}</span>
          </div>
        ))}
      </div>

      {/* SIDEBAR CONTAINER */}
      <aside
         className={`fixed inset-y-0 right-0 z-50 bg-slate-900 border-slate-800 p-5 overflow-y-auto transform flex flex-col justify-between shrink-0 ease-in-out lg:static lg:order-last transition-all duration-300 ${
           desktopSidebarOpen 
             ? "w-80 md:w-96 border-l lg:translate-x-0 lg:opacity-100" 
             : "lg:w-0 lg:p-0 lg:opacity-0 lg:border-l-0 lg:overflow-hidden w-80 md:w-96 lg:translate-x-full"
         } ${
          sidebarActive ? "translate-x-0" : "translate-x-full lg:translate-x-0"
         }`}
      >
        <div className="space-y-6">
          {/* Logo Brand Header */}
          <div className="pb-3 border-b border-slate-800">
            <h3 className="font-display text-xl font-bold tracking-wider text-yellow-400 flex items-center justify-between gap-1.5">
              <span>ĐIỀU HÀNH GIẢI</span>
              {isLoggedIn && (
                <button
                  onClick={handleLogout}
                  className="bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-bold text-[10px] px-2.5 py-1.5 rounded-lg border border-rose-500/20 uppercase cursor-pointer"
                >
                  Thoát
                </button>
              )}
            </h3>
            <span className="text-[10px] text-slate-500 tracking-wider">HỆ THỐNG ĐIỀU HÀNH TAEKWONDO</span>
          </div>

          {/* If NOT LOGGED IN: Render Login UI */}
          {!isLoggedIn ? (
            <div className="space-y-4">
              <form onSubmit={handleLogin} className="bg-slate-950/40 p-5 rounded-xl border border-slate-800/80 text-center space-y-3">
                <span className="text-[11px] text-slate-500 uppercase tracking-widest block font-bold">Dành cho Ban Tổ Chức</span>
                <input
                  type="email"
                  className="w-full bg-slate-900 border border-slate-800 text-white rounded p-3 text-xs outline-none text-center"
                  placeholder="Nhập Email Đăng Nhập"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                />
                <input
                  type="password"
                  className="w-full bg-slate-900 border border-slate-800 text-white rounded p-3 text-xs outline-none text-center"
                  placeholder="Nhập Mật Khẩu"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                />
                <button
                  type="submit"
                  className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs uppercase p-3 rounded-lg shadow-md cursor-pointer tracking-wider"
                >
                  ĐĂNG NHẬP HỆ THỐNG
                </button>
              </form>


            </div>
          ) : (
            // Whitelisted administrative tabs selectors
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-1.5 bg-slate-950 p-1.5 rounded-lg border border-slate-800">
                <button
                  onClick={() => setActiveAdminTab(0)}
                  className={`text-[10px] uppercase font-bold p-2.5 rounded transition ${
                    activeAdminTab === 0 ? "bg-blue-600 text-white shadow" : "text-slate-500 hover:bg-slate-900"
                  }`}
                >
                  1. Tổng Quan
                </button>
                <button
                  onClick={() => setActiveAdminTab(1)}
                  className={`text-[10px] uppercase font-bold p-2.5 rounded transition ${
                    activeAdminTab === 1 ? "bg-blue-600 text-white shadow" : "text-slate-500 hover:bg-slate-900"
                  }`}
                >
                  2. Trận
                </button>
                <button
                  onClick={() => setActiveAdminTab(2)}
                  className={`text-[10px] uppercase font-bold p-2.5 rounded transition ${
                    activeAdminTab === 2 ? "bg-blue-600 text-white shadow" : "text-slate-500 hover:bg-slate-900"
                  }`}
                >
                  3. TTài
                </button>
                <button
                  onClick={() => setActiveAdminTab(3)}
                  className={`text-[10px] uppercase font-bold p-2.5 rounded transition ${
                    activeAdminTab === 3 ? "bg-purple-600 text-white shadow" : "text-slate-500 hover:bg-slate-900"
                  }`}
                >
                  4. Schema
                </button>
              </div>

              {/* Administrative Active Inner Controls View */}
              <div className="focus:outline-none">
                {activeAdminTab === 0 && (
                  <AdminOverview
                    info={info}
                    setInfo={setInfo}
                    athletes={athletes}
                    setAthletes={setAthletes}
                    referees={referees}
                    setReferees={setReferees}
                    matches={matches}
                    brackets={brackets}
                    onTriggerToast={triggerToast}
                    onClearSystem={handleClearSystem}
                    onRestoreBackup={handleRestoreBackup}
                    currentUserRole={currentUserRole}
                    userAccounts={userAccounts}
                    setUserAccounts={setUserAccounts}
                  />
                )}
                {activeAdminTab === 1 && (
                  <AdminMatches
                    matches={matches}
                    setMatches={setMatches}
                    athletes={athletes}
                    brackets={brackets}
                    editingMatch={editingMatch}
                    setEditingMatch={setEditingMatch}
                    onTriggerToast={triggerToast}
                    onClearMatches={handleClearMatches}
                    onAutoFillCode={handleAutoSuggestCode}
                    currentUserRole={currentUserRole}
                  />
                )}
                {activeAdminTab === 2 && (
                  <AdminRefs
                    referees={referees}
                    setReferees={setReferees}
                    matches={matches}
                    setMatches={setMatches}
                    onTriggerToast={triggerToast}
                    currentUserRole={currentUserRole}
                  />
                )}
                {activeAdminTab === 3 && (
                  <AdminSchema
                    athletes={athletes}
                    setAthletes={setAthletes}
                    brackets={brackets}
                    setBrackets={setBrackets}
                    onTriggerToast={triggerToast}
                    onSelectCategoryForView={(cat) => {
                      setSelectedCategory(cat);
                      setActivePublicTab("bracket");
                    }}
                    onExportSavedBracketsPDF={handleExportSavedBracketsPDF}
                    onDrawnCategory={(cat, b) => {
                      setBrackets((prev) => ({ ...prev, [cat]: b }));
                    }}
                  />
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sponsor/Owner disclaimer credits */}
        
      </aside>

      {/* MOBILE DRAWER SIDEBAR CLOAK OVERLAY */}
      {sidebarActive && (
        <div
          onClick={() => setSidebarActive(false)}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden cursor-pointer"
        ></div>
      )}

      {/* MAIN LAYOUT BLOCK */}
      <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8 space-y-6 flex flex-col justify-start relative z-10 w-full">
        {/* PUBLIC NAVIGATION TAB BUTTON FEEDBACKS */}
        <div className="flex gap-2 justify-center border-b border-slate-800 pb-4 flex-wrap max-w-3xl mx-auto w-full font-sans">
          <button
            onClick={() => setActivePublicTab("courts")}
            className={`text-xs font-bold tracking-widest uppercase py-2.5 px-4 rounded border transition-all cursor-pointer select-none flex items-center gap-1.5 ${
              activePublicTab === "courts" 
                ? "bg-slate-900 text-blue-400 border-blue-500 shadow-md shadow-blue-950/20" 
                : "bg-slate-950/40 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700"
            }`}
          >
            <span>TỔNG QUAN SÂN ĐẤU</span>
          </button>
          <button
            onClick={() => setActivePublicTab("bracket")}
            className={`text-xs font-bold tracking-widest uppercase py-2.5 px-4 rounded border transition-all cursor-pointer select-none flex items-center gap-1.5 ${
              activePublicTab === "bracket" 
                ? "bg-slate-900 text-blue-400 border-blue-500 shadow-md shadow-blue-950/20" 
                : "bg-slate-950/40 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700"
            }`}
          >
            <span>SƠ ĐỒ TRẬN ĐẤU</span>
          </button>
          <button
            onClick={() => setActivePublicTab("schedule")}
            className={`text-xs font-bold tracking-widest uppercase py-2.5 px-4 rounded border transition-all cursor-pointer select-none flex items-center gap-1.5 ${
              activePublicTab === "schedule" 
                ? "bg-slate-900 text-blue-400 border-blue-500 shadow-md shadow-blue-950/20" 
                : "bg-slate-950/40 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700"
            }`}
          >
            <span>LỊCH THI ĐẤU</span>
          </button>

          {/* TOGGLE SIDEBAR BUTTON ON DESKTOP */}
          <button
            onClick={() => setDesktopSidebarOpen(!desktopSidebarOpen)}
            className="hidden lg:flex text-xs font-bold tracking-widest uppercase py-2.5 px-4 rounded border border-slate-800 text-slate-400 hover:text-amber-405 hover:border-amber-500/50 bg-slate-950/60 transition-all cursor-pointer select-none items-center gap-1.5"
            title={desktopSidebarOpen ? "Ẩn thanh công cụ điều hành" : "Hiện thanh công cụ điều hành"}
          >
            {desktopSidebarOpen ? <EyeOff size={14} className="text-amber-400" /> : <Eye size={14} className="text-emerald-400" />}
            <span>{desktopSidebarOpen ? "Ẩn công cụ" : "Hiện công cụ"}</span>
          </button>
        </div>

        {/* MOCK CLIENT VIEWER INFORMATIVE NOTIFICATION */}
        {!isLoggedIn && (
          <div className="bg-teal-500/5 border border-teal-500/20 text-teal-400 py-3.5 px-4 rounded-xl text-center text-xs font-semibold leading-relaxed flex items-center justify-center gap-2 max-w-2xl mx-auto w-full">
            <span>🌐 Chế độ khán giả chỉ đọc: xem realtime mượt mà, không cần đăng nhập ban tổ chức.</span>
          </div>
        )}

        {/* HEADER BRAND TITLE */}
        {activePublicTab === "courts" && (
          <div className="flex flex-col md:flex-row justify-start items-center gap-4 border-b border-slate-800/80 pb-6 w-full max-w-4xl mx-auto">
            {info.logo && (
              <img
                src={info.logo}
                alt="Logo giải"
                className="max-h-24 max-w-32 object-contain p-2 rounded-xl bg-slate-900 border border-slate-800"
              />
            )}
            <div className="text-center md:text-left space-y-1">
              <h2 className="font-display tracking-wide font-black text-2xl md:text-3xl text-yellow-400 uppercase leading-snug">
                {info.name || "CHƯA THIẾT LẬP TÊN GIẢI"}
              </h2>
              <p className="text-xs text-slate-500 tracking-widest font-semibold uppercase block">
                {info.date || "Chưa xác định thời gian"}
              </p>
            </div>
          </div>
        )}

        {/* DYNAMIC VIEWER MODULE LOADS */}
        <div className="flex-1 w-full max-w-7xl mx-auto">
          {activePublicTab === "courts" && (
            <div className="space-y-8">
              <PublicCourts
                matches={matches}
                isLoggedIn={isLoggedIn}
                currentUserRole={currentUserRole}
                onModifyScore={handleModifyScore}
                onUpdateStatus={handleUpdateStatus}
                onEditMatch={handleEditMatchClick}
                onDeleteMatch={handleDeleteMatch}
              />
              <MedalsWidget brackets={brackets} />
            </div>
          )}

          {activePublicTab === "bracket" && (
            <PublicBracket
              brackets={brackets}
              setBrackets={setBrackets}
              athletes={athletes}
              setAthletes={setAthletes}
              matches={matches}
              selectedCategory={selectedCategory}
              setSelectedCategory={setSelectedCategory}
              tournamentName={info.name}
              tournamentDate={info.date}
              tournamentLogo={info.logo}
              isLoggedIn={isLoggedIn}
              currentUserRole={currentUserRole}
              onTriggerToast={triggerToast}
              onSetNodeWinner={(side, r, m, num) => {
                // Administrative bracket scoring manipulation
                const b = brackets[selectedCategory];
                if (!b) return;
                const cloned = JSON.parse(JSON.stringify(b)) as Bracket;
                const node = side === "left" ? cloned.leftBracket?.[r]?.[m] : cloned.rightBracket?.[r]?.[m];
                if (node) {
                  const winner = num === 1 ? node.p1 : node.p2;
                  if (winner) {
                    node.winner = winner;
                    // Auto propagate
                    const nextRoundIdx = r + 1;
                    if (nextRoundIdx < roundsCount(cloned, side)) {
                      const nextMatchIdx = Math.floor(m / 2);
                      const nextNode = side === "left" ? cloned.leftBracket[nextRoundIdx][nextMatchIdx] : cloned.rightBracket[nextRoundIdx][nextMatchIdx];
                      if (m % 2 === 0) nextNode.p1 = winner;
                      else nextNode.p2 = winner;
                    } else {
                      if (side === "left") cloned.finalMatch.p1 = winner;
                      else cloned.finalMatch.p2 = winner;
                    }
                    setBrackets({ ...brackets, [selectedCategory]: cloned });
                    triggerToast(`Đã chọn '${winner.name}' chiến thắng trận đấu!`, "success");
                  }
                }
              }}
              onSetFinalWinner={(num) => {
                const b = brackets[selectedCategory];
                if (!b) return;
                const cloned = JSON.parse(JSON.stringify(b)) as Bracket;
                const winner = num === 1 ? cloned.finalMatch.p1 : cloned.finalMatch.p2;
                if (winner) {
                  cloned.finalMatch.winner = winner;
                  setBrackets({ ...brackets, [selectedCategory]: cloned });
                  triggerToast(`Chúc mừng '${winner.name}' trở thành nhà vô địch hạng cân! 🥇`, "success");
                }
              }}
              onUpdateNodeCode={(side, r, m, code) => {
                // Sửa mã trận trên sơ đồ
                const b = brackets[selectedCategory];
                if (!b) return;
                const cloned = JSON.parse(JSON.stringify(b)) as Bracket;
                let node: MatchNode | null = null;
                if (side === "left") node = cloned.leftBracket?.[r]?.[m] || null;
                else if (side === "right") node = cloned.rightBracket?.[r]?.[m] || null;
                else if (side === "final") node = cloned.finalMatch || null;

                if (node) {
                  node.id = code;
                  cloned.manualMatchCodes = true;
                  cloned.autoMatchCodesDisabled = true;
                  setBrackets({ ...brackets, [selectedCategory]: cloned });
                }
              }}
            />
          )}

          {activePublicTab === "schedule" && (
            <PublicSchedule brackets={brackets} matches={matches} />
          )}
        </div>
      </main>

      {/* FLOATING DRAW SIDEBAR TOGGLE ON SMALL CONSOLE SCREEN WIDTH < 900PX */}
      <button
        onClick={() => setSidebarActive(!sidebarActive)}
        title="Mở thanh quản trị"
        className="fixed bottom-6 right-6 lg:hidden w-14 h-14 bg-amber-400 text-slate-950 rounded-full flex items-center justify-center shadow-2xl cursor-pointer hover:bg-amber-300 transition-all select-none active:scale-95 z-[99]"
      >
        <Menu size={22} className="stroke-[2.5]" />
      </button>

      {/* DESKTOP SIDEBAR EXPAND TRIGGER FLOATING TRIGGER */}
      {!desktopSidebarOpen && (
        <button
          onClick={() => setDesktopSidebarOpen(true)}
          title="Hiện thanh công cụ điều hành"
          className="hidden lg:flex fixed top-4 right-4 z-50 w-10 h-10 bg-amber-400 text-slate-950 rounded-xl items-center justify-center shadow-lg cursor-pointer hover:bg-amber-300 transition-all select-none active:scale-95 border border-amber-500/30 animate-pulse"
        >
          <Eye size={18} className="stroke-[2.5]" />
        </button>
      )}

      {/* CONFIRM DELETE MATCH MODAL DIALOG */}
      {matchToDelete && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-slate-900 border border-slate-700/80 p-6 rounded-2xl shadow-2xl max-w-sm w-full space-y-4">
            <h3 className="text-sm font-black text-rose-400 uppercase tracking-widest flex items-center gap-2 border-b border-slate-800 pb-2">
              ⚠️ Xác Nhận Xóa Trận Đấu
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Bạn có chắc chắn muốn xóa trận đấu mang mã số <b className="text-white font-mono bg-slate-950 p-1 px-2 rounded border border-slate-800 select-all mx-1">{matchToDelete.code}</b> ({matchToDelete.category}) khỏi danh sách thi đấu của sân?
            </p>
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setMatchToDelete(null)}
                className="flex-1 bg-slate-800 hover:bg-slate-750 text-slate-300 font-bold text-xs uppercase p-2.5 rounded-lg border border-slate-700 cursor-pointer transition"
              >
                Hủy bỏ
              </button>
              <button
                onClick={confirmDeleteMatch}
                className="flex-1 bg-rose-600 hover:bg-rose-500 text-white font-black text-xs uppercase p-2.5 rounded-lg cursor-pointer shadow-lg transition"
              >
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
