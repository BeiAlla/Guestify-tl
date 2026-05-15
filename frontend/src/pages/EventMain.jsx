import { useEffect, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import Layout from "../components/Layout";
import { api, formatApiErrorDetail } from "../lib/api";
import {
  QrCode, ArrowLeft, ArrowRight, CheckCircle, Users, Armchair,
  CalendarBlank, MapPin, X, Camera
} from "@phosphor-icons/react";

export default function EventMain() {
  const { id } = useParams();
  const [event, setEvent] = useState(null);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  const [scanOpen, setScanOpen] = useState(false);
  const [lastResult, setLastResult] = useState(null);

  const load = async () => {
    try {
      const [{ data: ev }, { data: st }] = await Promise.all([
        api.get(`/events/${id}`),
        api.get(`/events/${id}/stats`),
      ]);
      setEvent(ev);
      setStats(st);
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  useEffect(() => { load(); }, [id]);

  return (
    <Layout>
      <div className="max-w-7xl mx-auto px-6 py-10">
        <Link to="/events" className="text-xs uppercase tracking-widest text-zinc-600 hover:text-zinc-950 inline-flex items-center gap-1 mb-6"
          data-testid="back-to-events">
          <ArrowLeft size={14} weight="bold" /> All Events
        </Link>

        {error && <div className="border border-red-500 bg-red-50 text-red-700 px-4 py-3 text-sm mb-6">{error}</div>}

        {event && (
          <>
            <div className="border border-zinc-900 bg-white p-8 md:p-12 mb-10 grid-pattern">
              <div className="flex flex-col md:flex-row items-start md:items-center gap-8">
                <div className="w-28 h-28 md:w-32 md:h-32 border-2 border-zinc-950 bg-white overflow-hidden flex items-center justify-center flex-shrink-0">
                  {event.logo_url ? (
                    <img src={event.logo_url} alt={event.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="font-heading text-5xl font-bold text-zinc-950">
                      {event.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>
                <div className="flex-1">
                  <div className="text-xs uppercase tracking-[0.3em] text-zinc-500 mb-2">Live Event</div>
                  <h1 className="font-heading text-4xl md:text-5xl font-bold tracking-tight text-zinc-950"
                    data-testid="event-name-display">
                    {event.name}
                  </h1>
                  <div className="flex flex-wrap gap-4 text-sm text-zinc-700 mt-3">
                    {event.date && <span className="inline-flex items-center gap-1.5"><CalendarBlank size={14} weight="bold" />{event.date}</span>}
                    {event.location && <span className="inline-flex items-center gap-1.5"><MapPin size={14} weight="bold" />{event.location}</span>}
                  </div>
                  {event.description && <p className="text-zinc-600 mt-3 max-w-2xl">{event.description}</p>}
                </div>
                <button
                  onClick={() => { setLastResult(null); setScanOpen(true); }}
                  className="bg-zinc-950 text-white hover:bg-zinc-800 px-8 py-6 rounded-none transition-colors flex flex-col items-center gap-2 group"
                  data-testid="open-scanner-button"
                >
                  <QrCode size={36} weight="bold" />
                  <span className="text-sm uppercase tracking-wider font-bold">Scan QR</span>
                </button>
              </div>
            </div>

            {/* Stats */}
            {stats && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-0 border border-zinc-200 mb-10">
                <StatCard label="Total Guests" value={stats.total} testid="stat-total" />
                <StatCard label="Checked-In" value={stats.checked_in} accent="text-emerald-700" testid="stat-checked-in" />
                <StatCard label="Confirmed" value={stats.confirmed} accent="text-blue-700" testid="stat-confirmed" />
                <StatCard label="Tables" value={stats.tables} testid="stat-tables" />
              </div>
            )}

            {/* Nav cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Link to={`/events/${id}/seats`}
                className="card-flat p-8 group hover:-translate-y-1 hover:border-zinc-900 hover:shadow-[6px_6px_0_0_#18181b] transition-all"
                data-testid="nav-seats-link">
                <Armchair size={32} weight="bold" />
                <div className="text-xs uppercase tracking-widest text-zinc-500 mt-4">Page 2</div>
                <h3 className="font-heading text-2xl font-bold mt-1">Seat Dashboard</h3>
                <p className="text-zinc-600 text-sm mt-2">Visual seat grid, tables with capacity, and a list view of seat assignments.</p>
                <div className="text-sm font-bold uppercase tracking-wider mt-6 inline-flex items-center gap-1 group-hover:gap-2 transition-all">
                  Open <ArrowRight size={14} weight="bold" />
                </div>
              </Link>
              <Link to={`/events/${id}/guests`}
                className="card-flat p-8 group hover:-translate-y-1 hover:border-zinc-900 hover:shadow-[6px_6px_0_0_#18181b] transition-all"
                data-testid="nav-guests-link">
                <Users size={32} weight="bold" />
                <div className="text-xs uppercase tracking-widest text-zinc-500 mt-4">Page 3</div>
                <h3 className="font-heading text-2xl font-bold mt-1">Guest Database</h3>
                <p className="text-zinc-600 text-sm mt-2">Add, edit, and track guest RSVP status. Generate QR passes for check-in.</p>
                <div className="text-sm font-bold uppercase tracking-wider mt-6 inline-flex items-center gap-1 group-hover:gap-2 transition-all">
                  Open <ArrowRight size={14} weight="bold" />
                </div>
              </Link>
            </div>
          </>
        )}
      </div>

      {scanOpen && (
        <ScannerModal
          eventId={id}
          onClose={() => { setScanOpen(false); load(); }}
          onResult={(r) => setLastResult(r)}
          lastResult={lastResult}
        />
      )}
    </Layout>
  );
}

function StatCard({ label, value, accent = "text-zinc-950", testid }) {
  return (
    <div className="p-6 border-r border-b md:border-b-0 border-zinc-200 last:border-r-0" data-testid={testid}>
      <div className="text-xs uppercase tracking-widest text-zinc-500">{label}</div>
      <div className={`font-heading text-4xl font-bold mt-2 ${accent}`}>{value}</div>
    </div>
  );
}

function ScannerModal({ eventId, onClose, onResult, lastResult }) {
  const containerId = "qr-scanner-container";
  const scannerRef = useRef(null);
  const [error, setError] = useState("");
  const [manualToken, setManualToken] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    let scanner = null;
    let stopped = false;

    (async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (!mounted) return;
        scanner = new Html5Qrcode(containerId, { verbose: false });
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          async (decodedText) => {
            if (stopped) return;
            stopped = true;
            try { await scanner.stop(); } catch {}
            await processToken(decodedText);
          },
          () => {}
        );
      } catch (e) {
        setError("Unable to access camera. Use manual entry below.");
      }
    })();

    return () => {
      mounted = false;
      stopped = true;
      const s = scannerRef.current;
      if (s) {
        s.stop().then(() => s.clear()).catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const processToken = async (token) => {
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post(`/events/${eventId}/check-in`, { qr_token: token.trim() });
      onResult({ ok: true, guest: data });
    } catch (e) {
      onResult({ ok: false, error: formatApiErrorDetail(e.response?.data?.detail) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="bg-white max-w-md w-full border border-zinc-900" data-testid="scanner-modal">
        <div className="flex items-center justify-between p-4 border-b border-zinc-200">
          <div className="flex items-center gap-2">
            <Camera size={18} weight="bold" />
            <span className="font-heading font-bold uppercase tracking-wide text-sm">QR Check-in</span>
          </div>
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-900" data-testid="close-scanner-button">
            <X size={20} weight="bold" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div id={containerId} className="w-full aspect-square bg-zinc-100 border border-zinc-300" />

          {error && <div className="border border-yellow-500 bg-yellow-50 text-yellow-800 px-3 py-2 text-sm">{error}</div>}

          {lastResult && lastResult.ok && (
            <div className="border border-emerald-500 bg-emerald-50 text-emerald-800 px-3 py-3" data-testid="scan-success">
              <div className="flex items-center gap-2 font-bold uppercase tracking-wide text-sm">
                <CheckCircle size={18} weight="fill" /> Checked-in
              </div>
              <div className="text-sm mt-1">{lastResult.guest.name}</div>
            </div>
          )}
          {lastResult && !lastResult.ok && (
            <div className="border border-red-500 bg-red-50 text-red-700 px-3 py-2 text-sm" data-testid="scan-error">
              {lastResult.error || "Unknown error"}
            </div>
          )}

          <div className="border-t border-zinc-200 pt-4 space-y-2">
            <label className="label-flat">Manual Entry</label>
            <div className="flex gap-2">
              <input className="input-flat flex-1" placeholder="Paste QR token"
                value={manualToken} onChange={(e) => setManualToken(e.target.value)}
                data-testid="manual-token-input" />
              <button onClick={() => manualToken && processToken(manualToken)}
                disabled={busy || !manualToken}
                className="btn-primary"
                data-testid="manual-check-in-button">
                {busy ? "…" : "Check-in"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
