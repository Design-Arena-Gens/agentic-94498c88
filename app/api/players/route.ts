import { NextResponse } from "next/server";

// Liquipedia Cargo API endpoint for Dota 2
const LIQUIPEDIA_CARGO = "https://liquipedia.net/dota2/api.php";

// Helper to run Cargo queries
async function cargoQuery(params: Record<string, string>) {
  const searchParams = new URLSearchParams({
    action: "cargoquery",
    format: "json",
    ...params,
  });
  const url = `${LIQUIPEDIA_CARGO}?${searchParams.toString()}`;
  const res = await fetch(url, {
    headers: {
      // Per Liquipedia API etiquette, set a descriptive UA
      "User-Agent": "agentic-94498c88/1.0 (contact: vercel app)",
      "Accept": "application/json",
    },
    // Avoid caching to keep results fresh
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Liquipedia request failed: ${res.status}`);
  }
  return (await res.json()) as any;
}

// Fetch Tier 1 tournaments in 2025
async function fetchTier1Tournaments2025(): Promise<{ name: string; page: string }[]> {
  // Using date bounds rather than YEAR() to avoid function support issues
  const where = [
    // Tier 1 (Liquipedia tier uses 1)
    'liquipediatier = "1"',
    // Overlapping 2025 (tournament that starts before end of 2025 and ends after start of 2025)
    // We handle inclusive ranges to catch tournaments spanning year boundaries
    '(startdate <= "2025-12-31" AND enddate >= "2025-01-01")',
  ].join(" AND ");

  const data = await cargoQuery({
    tables: "Tournaments",
    fields: "name,_pageName=page,liquipediatier,startdate,enddate",
    where,
    order_by: "startdate DESC",
    limit: "500",
  });

  const tournaments: { name: string; page: string }[] = (data?.cargoquery ?? [])
    .map((row: any) => row?.title)
    .filter(Boolean)
    .map((t: any) => ({ name: t.name, page: t.page }));

  return tournaments;
}

// From tournaments, collect players by reading match lineups (if available) or participant rosters.
// Liquipedia Dota 2 Cargo commonly exposes MatchScheduleGame player slots and TournamentPlayers (if present).
async function fetchPlayersFromTournaments(tournaments: { name: string; page: string }[]) {
  const players = new Map<string, { id: string; name: string; team?: string | null }>();

  // Strategy:
  // 1) Use MatchScheduleGame when possible to read player names referenced in games for the tournament overview page
  // 2) Fallback to Participants table if available

  for (const t of tournaments) {
    // Attempt 1: read players from MatchScheduleGame lineups (p1..p5 for each team)
    try {
      const where = `overviewpage = "${t.page}"`;
      const fields = [
        "p1", "p2", "p3", "p4", "p5",
        "p6", "p7", "p8", "p9", "p10",
        "t1", "t2",
      ].join(",");
      const data = await cargoQuery({
        tables: "MatchScheduleGame",
        fields,
        where,
        limit: "5000",
      });

      for (const row of data?.cargoquery ?? []) {
        const r = row?.title ?? {};
        const team1 = r.t1 || null;
        const team2 = r.t2 || null;
        const names = [r.p1, r.p2, r.p3, r.p4, r.p5, r.p6, r.p7, r.p8, r.p9, r.p10];
        for (const [idx, name] of names.entries()) {
          if (!name) continue;
          const id = name.toLowerCase();
          const team = idx < 5 ? team1 : team2;
          if (!players.has(id)) {
            players.set(id, { id, name, team });
          } else if (team && !players.get(id)!.team) {
            players.get(id)!.team = team;
          }
        }
      }
    } catch {}

    // Attempt 2: Participants table (teams and/or players)
    if (players.size === 0) {
      try {
        const where = `tournament = "${t.name}"`;
        const data = await cargoQuery({
          tables: "Participants",
          fields: "participant, player, team",
          where,
          limit: "5000",
        });
        for (const row of data?.cargoquery ?? []) {
          const r = row?.title ?? {};
          const name = r.player || r.participant; // sometimes only participant (team) exists
          if (!name) continue;
          const id = String(name).toLowerCase();
          const team = r.team ?? null;
          if (!players.has(id)) players.set(id, { id, name, team });
        }
      } catch {}
    }
  }

  return Array.from(players.values());
}

// Filter to nationality = China using Player table if available, otherwise heuristic by flag on Players table
async function filterChinesePlayers(candidates: { id: string; name: string; team?: string | null }[]) {
  const result: { id: string; name: string; team?: string | null }[] = [];

  for (const chunk of chunked(candidates, 50)) {
    // Query Player table to get country codes for this chunk by name
    // We use OR conditions on pagename/name where possible
    const namesCondition = chunk
      .map((p) => `name = "${escapeQuotes(p.name)}"`)
      .join(" OR ");

    try {
      const data = await cargoQuery({
        tables: "Players",
        fields: "name, country",
        where: `(${namesCondition})`,
        limit: "5000",
      });

      const countryByName = new Map<string, string | null>();
      for (const row of data?.cargoquery ?? []) {
        const r = row?.title ?? {};
        countryByName.set((r.name || "").toString().toLowerCase(), (r.country ?? null));
      }

      for (const p of chunk) {
        const code = countryByName.get(p.name.toLowerCase());
        if (isChina(code)) result.push(p);
      }
    } catch {
      // If Players table query fails, include none from this chunk
    }
  }

  // Deduplicate by normalized name
  const dedup = new Map<string, { id: string; name: string; team?: string | null }>();
  for (const p of result) {
    const k = p.name.trim().toLowerCase();
    if (!dedup.has(k)) dedup.set(k, p);
  }
  return Array.from(dedup.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function isChina(code?: string | null) {
  if (!code) return false;
  const c = code.toUpperCase();
  return c === "CN" || c === "CHN" || c === "CHINA";
}

function chunked<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function escapeQuotes(s: string) {
  return s.replace(/\\"/g, '\\"').replace(/\"/g, '\\"').replace(/"/g, '\\"');
}

export async function GET() {
  try {
    const tournaments = await fetchTier1Tournaments2025();
    if (tournaments.length === 0) {
      return NextResponse.json({ players: [] });
    }
    const candidates = await fetchPlayersFromTournaments(tournaments);
    const chinese = await filterChinesePlayers(candidates);
    return NextResponse.json({ players: chinese });
  } catch (e: any) {
    // Graceful fallback: return empty list with error message
    return NextResponse.json(
      { players: [], error: e?.message ?? "Unknown error" },
      { status: 200 }
    );
  }
}
