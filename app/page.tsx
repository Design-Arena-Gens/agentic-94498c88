"use client";

import { useState } from "react";

type Player = {
  id: string;
  name: string;
  team?: string | null;
};

export default function Page() {
  const [players, setPlayers] = useState<Player[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPlayers = async () => {
    setLoading(true);
    setError(null);
    setPlayers(null);
    try {
      const res = await fetch("/api/players", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Failed to fetch: ${res.status}`);
      }
      const data = (await res.json()) as { players: Player[] };
      setPlayers(data.players);
    } catch (e: any) {
      setError(e?.message ?? "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main style={{ padding: 24, maxWidth: 900, margin: '0 auto' }}>
      <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 8 }}>
        Chinese Dota 2 Players in 2025 Tier 1
      </h1>
      <p style={{ color: '#444', marginBottom: 16 }}>
        Data sourced via Liquipedia Cargo API at request time; deduped by player.
      </p>
      <button
        onClick={fetchPlayers}
        disabled={loading}
        style={{
          padding: '10px 14px',
          borderRadius: 8,
          background: '#111827',
          color: 'white',
          border: 'none',
          cursor: 'pointer',
        }}
      >
        {loading ? 'Fetching?' : 'Fetch Players'}
      </button>

      {error && (
        <div style={{ marginTop: 16, color: '#b91c1c' }}>
          Error: {error}
        </div>
      )}

      {players && (
        <div style={{ marginTop: 24 }}>
          <div style={{ marginBottom: 8, fontWeight: 600 }}>
            {players.length} player{players.length === 1 ? '' : 's'} found
          </div>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {players.map((p) => (
              <li key={p.id} style={{ padding: '8px 0', borderBottom: '1px solid #eee' }}>
                <div style={{ fontWeight: 600 }}>{p.name}</div>
                {p.team ? <div style={{ color: '#555' }}>Team: {p.team}</div> : null}
              </li>
            ))}
          </ul>
        </div>
      )}
    </main>
  );
}
