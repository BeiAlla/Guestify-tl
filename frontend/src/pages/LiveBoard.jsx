import { useEffect, useState, useRef, useCallback } from "react";
import { useParams } from "react-router-dom";
import { API } from "../lib/api";
import axios from "axios";
import { CheckCircle, Users, CalendarBlank, MapPin } from "@phosphor-icons/react";

const POLL_MS = 4000;

export default function LiveBoard() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [newIds, setNewIds] = useState(new Set());
  const prevIdsRef = useRef(new Set());
  const lastUpdateRef = useRef(null);

  const fetchFeed = useCallback(async () => {
    try {
      const params = lastUpdateRef.current ? { since: lastUpdateRef.current } : {};
      const { data: feed } = await axios.get(`${API}/events/${id}/live`, {
        params: { limit: 30 },
        withCredentials: false,
      });
      setData(feed);
      const ids = new Set((feed.recent_check_ins || []).map((g) => g.id));
      // Detect new ones since last poll
      const newSet = new Set();
      for (const i of ids) {
        if (!prevIdsRef.current.has(i)) newSet.add(i);
      }
      if (prevIdsRef.current.size > 0 && newSet.size > 0) {
        setNewIds(newSet);
        // clear highlight after 6s
        setTimeout(() => setNewIds(new Set()), 6000);
      }
      prevIdsRef.current = ids;
      if (feed.recent_check_ins?.[0]?.checked_in_at) {
        lastUpdateRef.current = feed.recent_check_ins[0].checked_in_at;
      }
    } catch (e) {
      setError(e.response?.data?.detail || e.message);
    }
  }, [id]);

  useEffect(() => {
    fetchFeed();
    const t = setInterval(fetchFeed, POLL_MS);
    return () => clearInterval(t);
  }, [fetchFeed]);

  if (error) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex items-center justify-center p-10">
        <div className="text-center">
          <h1 className="font-heading text-3xl font-bold">Unable to load event</h1>
          <p className="text-zinc-400 mt-2">{error}</p>
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex items-center justify-center">
        <div className="text-xs uppercase tracking-[0.4em] text-zinc-500">Loading…</div>
      </div>
    );
  }

  const ev = data.event;
  const list = data.recent_check_ins || [];
  const featured = list[0];
  const rest = list.slice(1, 10);
  const stats = data.stats || {};

  return (
    <div className="min-h-screen bg-zinc-950 text-white overflow-hidden">
      {/* Header */}
      <header className="px-8 py-5 flex items-center justify-between border-b border-zinc-800 anim-fade-up">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-white text-zinc-950 flex items-center justify-center font-heading text-2xl font-bold">
            {ev.name?.charAt(0).toUpperCase() || "E"}
          </div>
          <div>
            <h1 className="font-heading text-2xl font-bold tracking-tight">{ev.name}</h1>
            <div className="flex items-center gap-3 text-xs uppercase tracking-widest text-zinc-400 mt-1">
              {ev.date && <span className="flex items-center gap-1"><CalendarBlank size={11} weight="bold" /> {ev.date}</span>}
              {ev.location && <span className="flex items-center gap-1"><MapPin size={11} weight="bold" /> {ev.location}</span>}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 bg-emerald-400 rounded-full anim-pulse-ring" />
          <span className="text-xs uppercase tracking-[0.4em] text-zinc-400">Live</span>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-0 min-h-[calc(100vh-80px)]">
        {/* Featured (most recent) — takes 2 cols */}
        <div className="lg:col-span-2 border-r border-zinc-800 p-10 flex flex-col justify-center">
          {featured ? (
            <div key={featured.id} className="anim-fade-up">
              <div className="text-xs uppercase tracking-[0.5em] text-emerald-400 mb-4 flex items-center gap-2">
                <CheckCircle size={14} weight="fill" /> Just Arrived
              </div>
              <h2 className="font-heading text-5xl md:text-7xl lg:text-8xl font-bold leading-[0.95] tracking-tight" data-testid="featured-name">
                Welcome,<br />
                <span className="text-emerald-300">{featured.name}</span>
              </h2>
              {featured.partner_name !== null && featured.partner_name !== undefined && (
                <div className="text-2xl md:text-3xl text-zinc-300 mt-4">
                  + {featured.partner_name || "Partner"}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-8 mt-10">
                {featured.table_name && (
                  <div>
                    <div className="text-xs uppercase tracking-[0.3em] text-zinc-500">Table</div>
                    <div className="font-heading text-4xl font-bold mt-1">{featured.table_name}</div>
                  </div>
                )}
                {featured.seat_label && (
                  <div>
                    <div className="text-xs uppercase tracking-[0.3em] text-zinc-500">Seat</div>
                    <div className="font-heading text-4xl font-bold mt-1 text-amber-300">{featured.seat_label}</div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="text-center">
              <div className="text-xs uppercase tracking-[0.5em] text-zinc-500 mb-3">Awaiting first arrival</div>
              <h2 className="font-heading text-4xl md:text-6xl font-bold text-zinc-700">No check-ins yet</h2>
              <p className="text-zinc-500 mt-3">The board will update automatically as guests arrive.</p>
            </div>
          )}
        </div>

        {/* Right column: stats + recent list */}
        <div className="p-8 flex flex-col">
          {/* Stats */}
          <div className="grid grid-cols-2 gap-4 mb-8">
            <StatTile label="Checked-In" value={stats.checked_in ?? 0} accent="text-emerald-300" />
            <StatTile label="Total Guests" value={stats.total ?? 0} />
          </div>

          {/* Progress bar */}
          {stats.total > 0 && (
            <div className="mb-8">
              <div className="text-xs uppercase tracking-widest text-zinc-500 mb-2">Attendance</div>
              <div className="h-2 bg-zinc-800 overflow-hidden">
                <div className="h-full bg-emerald-400 transition-all duration-700"
                  style={{ width: `${Math.round((stats.checked_in / stats.total) * 100)}%` }} />
              </div>
              <div className="text-xs text-zinc-500 mt-1">
                {Math.round((stats.checked_in / stats.total) * 100)}% present
              </div>
            </div>
          )}

          {/* Recent list */}
          <div className="flex-1 overflow-hidden">
            <div className="text-xs uppercase tracking-[0.3em] text-zinc-500 mb-3">Recent Arrivals</div>
            {rest.length === 0 ? (
              <div className="text-sm text-zinc-600">More arrivals will appear here.</div>
            ) : (
              <ul className="space-y-2.5" data-testid="recent-list">
                {rest.map((g) => (
                  <li key={g.id}
                    className={`px-3 py-2.5 border-l-2 transition-all duration-500 ${
                      newIds.has(g.id)
                        ? "border-emerald-300 bg-emerald-900/30"
                        : "border-zinc-800 hover:border-zinc-600"
                    }`}>
                    <div className="font-medium text-base">{g.name}</div>
                    <div className="text-xs uppercase tracking-widest text-zinc-500 mt-0.5">
                      {g.table_name ? `${g.table_name} · ` : ""}
                      {g.seat_label ? `Seat ${g.seat_label}` : "—"}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-zinc-800 pt-4 mt-4 text-[10px] uppercase tracking-[0.3em] text-zinc-600 text-center">
            Auto-updates every 4 seconds · EventOps Live
          </div>
        </div>
      </div>
    </div>
  );
}

function StatTile({ label, value, accent = "text-white" }) {
  return (
    <div className="border border-zinc-800 p-4">
      <div className="text-[10px] uppercase tracking-[0.3em] text-zinc-500">{label}</div>
      <div className={`font-heading text-4xl md:text-5xl font-bold mt-1 ${accent}`}>{value}</div>
    </div>
  );
}
