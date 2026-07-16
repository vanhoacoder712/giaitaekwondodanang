export interface Athlete {
  id: string;
  name: string;
  team: string; // Đơn vị / Đoàn
  cat: string;  // Nội dung thi đấu (hạng cân)
  age: string;  // Nhóm tuổi
}

export interface Referee {
  id: string;
  name: string;
  unit: string;  // Đơn vị trọng tài
  level: string; // Cấp bậc: TTC, GĐ
  group: string; // Thuộc tổ sân nào (e.g. "1", "2")
}

export interface Participant {
  id: string;
  name: string;
  unit: string;
  category: string;
  categoryKey: string;
  isSeed?: boolean;
  seedNum?: number | null;
}

export interface MatchNode {
  id: string; // Mã trận (e.g. '101')
  p1: Participant | null; // VĐV Xanh
  p2: Participant | null; // VĐV Đỏ
  winner?: Participant | null;
  score1?: number; // Điểm đỏ (athleteA / p2)
  score2?: number; // Điểm xanh (athleteB / p1)
  scheduleDate?: string;
  scheduleCourt?: string;
  scheduleRound?: string;
  restGapBefore?: number;
  minimumRestMatches?: number;
  restShortfall?: number;
  technicalBreakMinutes?: number;
}

export interface Bracket {
  tourName: string;
  tourTimeLoc: string;
  matchDate: string;
  court: string;
  count: string;
  leftBracket: MatchNode[][];
  rightBracket: MatchNode[][];
  finalMatch: MatchNode;
  manualMatchCodes?: boolean;
  scheduledMatchCodes?: boolean;
  scheduleDate?: string;
  scheduleCourt?: string;
  autoMatchCodesDisabled?: boolean;
}

export interface AssignedRef {
  role: string;  // TA, TTC, GĐ1, GĐ2, GĐ3, etc.
  refId: string;
  name: string;
  unit: string;
  group: string;
}

export interface Match {
  id: string;
  date: string;
  court: string; // Số sân (e.g. "1")
  code: string;  // Mã trận (e.g. "101")
  type: string;  // "Đối kháng" | "Quyền"
  title: string; // Tên hạng cân
  age: string;   // Tuổi
  teamA: string; // Đội Đỏ (Athlete A)
  teamB: string; // Đội Xanh (Athlete B)
  athleteA: string; // Tên VĐV Đỏ
  athleteB: string; // Tên VĐV Xanh
  score1: number; // Điểm đỏ
  score2: number; // Điểm xanh
  status: "WAIT" | "LIVE" | "DONE" | "PENDING";
  assigned?: string; // Chuỗi hiển thị cũ: "TTC: Nguyễn Văn A | GĐ1: ..."
  assignedRefs?: AssignedRef[];
  scheduleCategory?: string;
  scheduleRound?: string;
  scheduleOrder?: number;
  createdAt?: number;
  updatedAt?: number;
  startedAt?: number;
  completedAt?: number;
}

export interface ScheduleItem {
  code: string;
  court: string;
  courtNum?: number;
  orderOnCourt: number;
  category: string;
  roundName: string;
  round?: string;
  side: "left" | "right" | "final";
  roundIndex: number;
  matchIndex: number;
  matchText: string;
  restGapBefore?: number;
  minimumRestMatches?: number;
  restShortfall?: number;
  technicalBreakMinutes?: number;
  participantCount?: number;
  matchCount?: number;
  categoryOrder?: number;
}

export interface Schedule {
  date: string;
  mode: string;
  generatedAt: number;
  generatedBy: string;
  totalMatches: number;
  courts: string[];
  items: ScheduleItem[];
}

export interface TournamentInfo {
  name: string;
  date: string;
  logo?: string; // base64 string
}

export interface UserAccount {
  email: string;
  password?: string;
  role: "admin" | "secretary1" | "secretary2" | "secretary3" | "secretary4";
  name: string;
}
