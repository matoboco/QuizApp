/** Teams a game can be split into, in this order. A player's `team` is an index into this list. */
export const TEAMS = [
  { name: 'Blue', color: '#3b82f6' },
  { name: 'Yellow', color: '#facc15' },
  { name: 'Green', color: '#22c55e' },
  { name: 'Purple', color: '#a855f7' },
  { name: 'Orange', color: '#fb923c' },
  { name: 'Pink', color: '#f472b6' },
] as const;

export const MIN_TEAMS = 2;
export const MAX_TEAMS = TEAMS.length;

/** 0 switches team mode off */
export function isValidTeamCount(value: unknown): value is number {
  return Number.isInteger(value) && (value === 0 || ((value as number) >= MIN_TEAMS && (value as number) <= MAX_TEAMS));
}

export interface TeamStanding {
  /** Index into TEAMS */
  team: number;
  /** Average score of the team's members, so a bigger team has no advantage */
  score: number;
  /** 1-based; teams with the same score share a rank */
  rank: number;
  memberCount: number;
}

/**
 * Standings of the teams that have at least one member, best first.
 */
export function computeTeamStandings(
  players: { team?: number; score: number }[],
  teamCount: number
): TeamStanding[] {
  const totals = Array.from({ length: teamCount }, () => ({ sum: 0, count: 0 }));
  for (const player of players) {
    if (player.team === undefined || player.team < 0 || player.team >= teamCount) continue;
    totals[player.team].sum += player.score;
    totals[player.team].count++;
  }

  const standings = totals
    .map((t, team) => ({ team, score: t.count > 0 ? Math.round(t.sum / t.count) : 0, memberCount: t.count, rank: 0 }))
    .filter((s) => s.memberCount > 0)
    .sort((a, b) => b.score - a.score || a.team - b.team);

  standings.forEach((s, i) => {
    s.rank = i > 0 && standings[i - 1].score === s.score ? standings[i - 1].rank : i + 1;
  });
  return standings;
}
