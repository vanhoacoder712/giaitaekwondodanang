import { Athlete, Referee, Match, Bracket } from "./types";

export const initialTournamentInfo = {
  name: "",
  date: "",
  logo: "", // Will fall back to a mock default logo or empty
};

export const sampleAthletes: Athlete[] = [];

export const sampleReferees: Referee[] = [];

export const sampleMatches: Match[] = [];

// Let's create a preset Bracket for U14 Nam -33kg
export const presetBrackets: Record<string, Bracket> = {};

