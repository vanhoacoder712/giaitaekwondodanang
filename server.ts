import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { 
  initialTournamentInfo, 
  sampleAthletes, 
  sampleReferees, 
  sampleMatches, 
  presetBrackets 
} from "./src/data";

const DATA_FILE = path.join(process.cwd(), "tournament_data.json");

// Define custom initial user accounts
const initialUserAccounts = [
  { email: "admin@tkdgialai.com", password: "admin", role: "admin", name: "Trưởng ban giải (Admin)" },
  { email: "thuky1@tkd.com", password: "thuky1", role: "secretary1", name: "Thư ký Sân 1 (Thư ký 1)" },
  { email: "thuky2@tkd.com", password: "thuky2", role: "secretary2", name: "Thư ký Sân 2 (Thư ký 2)" },
  { email: "thuky3@tkd.com", password: "thuky3", role: "secretary3", name: "Thư ký Sân 3 (Thư ký 3)" },
  { email: "thuky4@tkd.com", password: "thuky4", role: "secretary4", name: "Thư ký Sân 4 (Thư ký 4)" },
];

interface TournamentState {
  info: any;
  athletes: any[];
  referees: any[];
  matches: any[];
  brackets: Record<string, any>;
  userAccounts: any[];
  version: number;
}

function loadData(): TournamentState {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf-8");
      const parsed = JSON.parse(raw);
      if (parsed && parsed.info) {
        return parsed;
      }
    }
  } catch (err) {
    console.error("Error reading data file, falling back to initial data:", err);
  }

  // Fallback to defaults
  const state: TournamentState = {
    info: initialTournamentInfo,
    athletes: sampleAthletes,
    referees: sampleReferees,
    matches: sampleMatches,
    brackets: presetBrackets,
    userAccounts: initialUserAccounts,
    version: 1
  };
  saveData(state);
  return state;
}

function saveData(state: TournamentState) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), "utf-8");
  } catch (err) {
    console.error("Error writing data file:", err);
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "50mb" }));

  let dbState = loadData();

  // API Route: Get complete state
  app.get("/api/tournament", (req, res) => {
    res.json(dbState);
  });

  // API Route: Save complete state
  app.post("/api/tournament/save", (req, res) => {
    const { info, athletes, referees, matches, brackets, userAccounts } = req.body;

    // We accept updates and save to persistent storage
    if (info !== undefined) dbState.info = info;
    if (athletes !== undefined) dbState.athletes = athletes;
    if (referees !== undefined) dbState.referees = referees;
    if (matches !== undefined) dbState.matches = matches;
    if (brackets !== undefined) dbState.brackets = brackets;
    if (userAccounts !== undefined) dbState.userAccounts = userAccounts;
    
    dbState.version += 1;
    saveData(dbState);

    res.json({ success: true, version: dbState.version });
  });

  // API Route: Poll for state updates
  app.get("/api/tournament/poll", (req, res) => {
    const clientVersionStr = req.query.version;
    const clientVersion = clientVersionStr ? parseInt(clientVersionStr as string, 10) : 0;

    if (clientVersion < dbState.version) {
      res.json({
        hasUpdate: true,
        version: dbState.version,
        data: {
          info: dbState.info,
          athletes: dbState.athletes,
          referees: dbState.referees,
          matches: dbState.matches,
          brackets: dbState.brackets,
          userAccounts: dbState.userAccounts
        }
      });
    } else {
      res.json({ hasUpdate: false });
    }
  });

  // Serve static files / Vite middleware
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
