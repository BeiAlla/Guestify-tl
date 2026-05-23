import { useEffect, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import Layout from "../components/Layout";
import TeamSection from "../components/TeamSection";
import { api, formatApiErrorDetail } from "../lib/api";
import { connectPrinter, disconnectPrinter, getPrinterStatus, isBluetoothSupported, printTicket } from "../lib/btPrinter";
import PlanSelectionModal from "../components/PlanSelectionModal";
import { planAtLeast, planName, PLANS } from "../lib/plans";
import { fontFamilyFor } from "../lib/eventFonts";
import { LIVE_BOARD_THEMES } from "../lib/liveBoardThemes";
import {
  QrCode, ArrowLeft, ArrowRight, CheckCircle, Users, Armchair,
  CalendarBlank, MapPin, X, Camera, Printer, Bluetooth, BluetoothSlash, ShieldCheck, Lock, PencilSimple
} from "@phosphor-icons/react";

export default function EventMain() {
  const { id } = useParams();
  const [event, setEvent] = useState(null);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  const [scanOpen, setScanOpen] = useState(false);
  const [lastResult, setLastResult] = useState(null);
  const [planModalOpen, setPlanModalOpen] = useState(false);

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

  const effRole = event?.effective_role;
  const canManageMembers = effRole === "admin";
  const isGlobalAdmin = effRole === "admin";
  const plan = event?.plan || null;
  const hasSeating = planAtLeast(plan, "premium");
  const hasFullAccess = planAtLeast(plan, "luxury");

  // Auto-open plan modal for admins on events without a plan
  useEffect(() => {
    if (event && isGlobalAdmin && !plan) {
      setPlanModalOpen(true);
    }
  }, [event, isGlobalAdmin, plan]);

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
            {/* Hero with photo banner */}
            <div className="relative border border-zinc-900 overflow-hidden mb-10 bg-zinc-950" data-testid="event-hero">
              {/* Background photo */}
              <div className="relative h-72 md:h-96 overflow-hidden bg-zinc-900">
                <img
                  src={event.logo_url || `https://images.unsplash.com/photo-1519671482749-fd09be7ccebf?w=1600&q=70&auto=format`}
                  alt={event.name}
                  className="absolute inset-0 w-full h-full object-cover anim-slow-zoom"
                  onError={(e) => {
                    e.currentTarget.src = `https://images.unsplash.com/photo-1519671482749-fd09be7ccebf?w=1600&q=70&auto=format`;
                  }}
                />
                {/* Gradient overlay for legibility */}
                <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/55 to-zinc-950/10 anim-fade-in" />

                {/* Top-left badge */}
                <div className="absolute top-4 left-4 anim-fade-up delay-100">
                  <span className="inline-flex items-center gap-2 bg-white text-zinc-950 text-[10px] uppercase tracking-[0.3em] px-3 py-1.5 font-bold">
                    <span className="w-1.5 h-1.5 bg-emerald-500 anim-pulse-ring rounded-full" />
                    Live Event
                  </span>
                </div>

                {/* Welcome text top-right */}
                <div className="absolute top-4 right-4 anim-fade-up delay-300">
                  <span className="text-[10px] uppercase tracking-[0.4em] text-white/80">
                    ⟶ Welcome
                  </span>
                </div>

                {/* Centered welcome content */}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                  <div className="text-xs md:text-sm uppercase tracking-[0.4em] text-white/80 anim-fade-up delay-200">
                    {event.welcome_subtitle || "Welcome to"}
                  </div>
                  <h1
                    className="text-5xl md:text-7xl lg:text-8xl font-bold tracking-tight text-white mt-3 max-w-5xl leading-[1.05]"
                    style={{ fontFamily: fontFamilyFor(event.welcome_font) }}
                    data-testid="event-name-display"
                    aria-label={event.name}
                  >
                    {event.name.split(" ").map((word, wi) => (
                      <span key={`${wi}-${word}`} className="inline-block mr-3">
                        {word.split("").map((ch, ci) => (
                          <span
                            key={`${wi}-${ci}-${ch}`}
                            className="anim-letter"
                            style={{ animationDelay: `${0.35 + (wi * 0.05) + ci * 0.035}s` }}
                          >
                            {ch}
                          </span>
                        ))}
                      </span>
                    ))}
                  </h1>
                  <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm text-white/80 mt-5 anim-fade-up delay-700">
                    {event.date && (
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarBlank size={14} weight="bold" /> {event.date}
                      </span>
                    )}
                    {event.location && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin size={14} weight="bold" /> {event.location}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Action strip below photo */}
              <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 px-6 md:px-8 py-5 bg-white border-t border-zinc-200 anim-fade-up delay-800">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 border border-zinc-300 bg-white overflow-hidden flex items-center justify-center flex-shrink-0">
                    {event.logo_url ? (
                      <img src={event.logo_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="font-heading text-xl font-bold text-zinc-950">
                        {event.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.3em] text-zinc-500 flex items-center gap-2 flex-wrap">
                      Event Console
                      {effRole && (
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] uppercase tracking-wider font-bold ${
                          effRole === "admin"
                            ? "border border-zinc-950 bg-zinc-950 text-white"
                            : effRole === "subadmin"
                            ? "border border-zinc-700 text-zinc-900"
                            : "border border-zinc-300 text-zinc-600"
                        }`} data-testid="event-role-badge">
                          {effRole === "user" ? <Users size={10} weight="bold" /> : <ShieldCheck size={10} weight="bold" />}
                          {effRole}
                        </span>
                      )}
                      {plan && (
                        <button
                          onClick={() => isGlobalAdmin && setPlanModalOpen(true)}
                          disabled={!isGlobalAdmin}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] uppercase tracking-wider font-bold border ${
                            plan === "luxury"
                              ? "border-amber-600 bg-amber-100 text-amber-900"
                              : plan === "premium"
                              ? "border-amber-500 bg-amber-50 text-amber-900"
                              : "border-zinc-400 text-zinc-700"
                          } ${isGlobalAdmin ? "hover:bg-zinc-900 hover:text-white hover:border-zinc-900 cursor-pointer" : "cursor-default opacity-90"}`}
                          title={isGlobalAdmin ? "Click to change plan" : "Plan"}
                          data-testid="event-plan-badge">
                          <span>★ {planName(plan)}</span>
                          {isGlobalAdmin && <PencilSimple size={10} weight="bold" />}
                        </button>
                      )}
                      {isGlobalAdmin && hasFullAccess && (
                        <ThemeSwitcher
                          eventId={id}
                          current={event.live_board_theme}
                          onChanged={(newTheme) => setEvent({ ...event, live_board_theme: newTheme })}
                        />
                      )}
                    </div>
                    {event.description ? (
                      <div className="text-sm text-zinc-700 max-w-xl line-clamp-1">{event.description}</div>
                    ) : (
                      <div className="text-sm text-zinc-500">Manage check-in and seating</div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {hasFullAccess && (
                    <a
                      href={`/events/${id}/live`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary flex items-center justify-center gap-2 whitespace-nowrap"
                      data-testid="open-live-board-link"
                    >
                      <span className="w-2 h-2 bg-emerald-500 rounded-full anim-pulse-ring" />
                      Live Board
                    </a>
                  )}
                  <button
                    onClick={() => { setLastResult(null); setScanOpen(true); }}
                    className="bg-zinc-950 text-white hover:bg-zinc-800 px-5 py-2.5 rounded-none transition-colors flex items-center justify-center gap-2 uppercase tracking-wide font-bold text-sm whitespace-nowrap"
                    data-testid="open-scanner-button"
                  >
                    <QrCode size={18} weight="bold" />
                    <span>Scan QR</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Stats */}
            {stats && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-0 border border-zinc-200 mb-10 anim-fade-up delay-500" data-testid="event-stats-grid">
                <StatCard label="Total Guests" value={stats.total} testid="stat-total" />
                <StatCard label="Checked-In" value={stats.checked_in} accent="text-emerald-700" testid="stat-checked-in" />
                <StatCard label="Confirmed" value={stats.confirmed} accent="text-blue-700" testid="stat-confirmed" />
                <StatCard label="Tables" value={stats.tables} testid="stat-tables" />
              </div>
            )}

            {/* Event Team (luxury only) */}
            {hasFullAccess && <TeamSection eventId={id} canManage={canManageMembers} />}

            {/* Nav cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {hasSeating ? (
                <Link to={`/events/${id}/seats`}
                  className="card-flat p-8 group hover:-translate-y-1 hover:border-zinc-900 hover:shadow-[6px_6px_0_0_#18181b] transition-all anim-fade-up delay-600"
                  data-testid="nav-seats-link">
                  <Armchair size={32} weight="bold" />
                  <div className="text-xs uppercase tracking-widest text-zinc-500 mt-4">Page 2</div>
                  <h3 className="font-heading text-2xl font-bold mt-1">Seat Dashboard</h3>
                  <p className="text-zinc-600 text-sm mt-2">Visual seat grid, tables with capacity, and a list view of seat assignments.</p>
                  <div className="text-sm font-bold uppercase tracking-wider mt-6 inline-flex items-center gap-1 group-hover:gap-2 transition-all">
                    Open <ArrowRight size={14} weight="bold" />
                  </div>
                </Link>
              ) : (
                <LockedCard
                  icon={<Armchair size={32} weight="bold" />}
                  title="Seat Dashboard"
                  desc="Tables, seat assignment, and drag-and-drop floor plan."
                  requiredPlan="Premium"
                  onUpgrade={isGlobalAdmin ? () => setPlanModalOpen(true) : null}
                  testid="locked-seats-card"
                />
              )}
              <Link to={`/events/${id}/guests`}
                className="card-flat p-8 group hover:-translate-y-1 hover:border-zinc-900 hover:shadow-[6px_6px_0_0_#18181b] transition-all anim-fade-up delay-700"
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
      {planModalOpen && event && (
        <PlanSelectionModal
          event={event}
          allowClose={!!event.plan}
          onClose={() => setPlanModalOpen(false)}
          onChosen={(updated) => { setEvent(updated); setPlanModalOpen(false); }}
        />
      )}
    </Layout>
  );
}


function ThemeSwitcher({ eventId, current, onChanged }) {
  const [busy, setBusy] = useState(false);
  const change = async (newKey) => {
    if (newKey === (current || "midnight")) return;
    setBusy(true);
    try {
      await api.put(`/events/${eventId}`, { live_board_theme: newKey });
      onChanged(newKey);
    } catch {
      // ignore — keep current
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="relative inline-block">
      <select
        value={current || "midnight"}
        onChange={(e) => change(e.target.value)}
        disabled={busy}
        className="appearance-none border border-purple-500 bg-purple-50 text-purple-900 px-2 pr-7 py-0.5 text-[10px] uppercase tracking-wider font-bold cursor-pointer hover:bg-purple-100 disabled:opacity-50"
        title="Change Live Board theme"
        data-testid="theme-switcher">
        {LIVE_BOARD_THEMES.map((t) => (
          <option key={t.key} value={t.key}>🎨 {t.name}</option>
        ))}
      </select>
      <PencilSimple size={10} weight="bold" className="absolute right-1.5 top-1/2 -translate-y-1/2 text-purple-700 pointer-events-none" />
    </div>
  );
}

function LockedCard({ icon, title, desc, requiredPlan, onUpgrade, testid }) {
  return (
    <div
      className="p-8 border-2 border-dashed border-zinc-300 bg-zinc-50 relative anim-fade-up delay-600"
      data-testid={testid}>
      <div className="text-zinc-400">{icon}</div>
      <div className="absolute top-3 right-3 inline-flex items-center gap-1 text-[10px] uppercase tracking-widest font-bold border border-amber-500 bg-amber-50 text-amber-900 px-2 py-0.5">
        <Lock size={10} weight="bold" /> {requiredPlan}
      </div>
      <div className="text-xs uppercase tracking-widest text-zinc-400 mt-4">Locked</div>
      <h3 className="font-heading text-2xl font-bold mt-1 text-zinc-500">{title}</h3>
      <p className="text-zinc-500 text-sm mt-2">{desc}</p>
      {onUpgrade ? (
        <button
          onClick={onUpgrade}
          className="mt-6 inline-flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-zinc-900 hover:text-amber-700"
          data-testid={`${testid}-upgrade`}>
          Upgrade plan <ArrowRight size={14} weight="bold" />
        </button>
      ) : (
        <div className="mt-6 text-xs uppercase tracking-wider text-zinc-500">
          Contact admin to upgrade
        </div>
      )}
    </div>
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
  const [printer, setPrinter] = useState(getPrinterStatus());
  const [printStatus, setPrintStatus] = useState("");
  const [tablesMap, setTablesMap] = useState({});
  const [autoPrint, setAutoPrint] = useState(() => {
    return typeof localStorage !== "undefined" && localStorage.getItem("eventops_auto_print") === "1";
  });
  // Track in-flight print to prevent double-print / overlapping commands
  const printInFlightRef = useRef(false);
  // Track last printed guest ID to avoid auto-printing the same scan twice
  const lastPrintedIdRef = useRef(null);
  // Trigger to restart the scanner when user clicks "Scan Next"
  const [scanNonce, setScanNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get(`/events/${eventId}/tables`);
        if (cancelled) return;
        const map = {};
        for (const t of data || []) map[t.id] = t.name;
        setTablesMap(map);
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [eventId]);

  const refreshPrinter = () => setPrinter(getPrinterStatus());

  const handleConnect = async () => {
    setPrintStatus("");
    try {
      await connectPrinter();
      refreshPrinter();
    } catch (e) {
      setPrintStatus("error: " + (e.message || "Connect failed"));
    }
  };

  const handleDisconnect = () => {
    disconnectPrinter();
    refreshPrinter();
  };

  const toggleAutoPrint = () => {
    const next = !autoPrint;
    setAutoPrint(next);
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("eventops_auto_print", next ? "1" : "0");
    }
  };

  const handlePrint = async (guest) => {
    if (!guest) return;
    if (printInFlightRef.current) return;
    printInFlightRef.current = true;
    setPrintStatus("printing");
    try {
      await printTicket({
        name: guest.name || "",
        tableName: guest.table_id ? (tablesMap[guest.table_id] || "") : "",
        seatLabel: guest.seat_label || "",
      });
      await new Promise((r) => setTimeout(r, 700));
      setPrintStatus("ok");
      lastPrintedIdRef.current = guest.id || guest.qr_token || null;
    } catch (e) {
      setPrintStatus("error: " + (e.message || "Print failed"));
    } finally {
      printInFlightRef.current = false;
    }
  };

  const scanNext = () => {
    setError("");
    setPrintStatus("");
    setManualToken("");
    lastPrintedIdRef.current = null;
    onResult(null);
    setScanNonce((n) => n + 1);
  };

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
            try { scanner.clear(); } catch {}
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
        try {
          const p = s.stop();
          if (p && typeof p.then === "function") {
            p.then(() => { try { s.clear(); } catch {} }).catch(() => {});
          }
        } catch {
          // scanner wasn't running — ignore
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanNonce]);

  const processToken = async (token) => {
    setBusy(true);
    setError("");
    setPrintStatus("");
    try {
      const { data } = await api.post(`/events/${eventId}/check-in`, { qr_token: token.trim() });
      onResult({ ok: true, guest: data });
      // Auto-print only if connected, enabled, and not already printed this scan
      const guestKey = data.id || data.qr_token || null;
      if (autoPrint && getPrinterStatus().connected && guestKey !== lastPrintedIdRef.current) {
        handlePrint(data);
      }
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
            <div className="border border-emerald-500 bg-emerald-50 text-emerald-800 px-3 py-3 space-y-3" data-testid="scan-success">
              <div className="flex items-center gap-2 font-bold uppercase tracking-wide text-sm">
                <CheckCircle size={18} weight="fill" /> Checked-in
              </div>
              <div>
                <div className="text-sm font-medium text-zinc-950">{lastResult.guest.name}</div>
                {lastResult.guest.partner_name !== undefined && lastResult.guest.partner_name !== null && (
                  <div className="text-xs text-zinc-600">+ {lastResult.guest.partner_name || "Partner"}</div>
                )}
                {lastResult.guest.seat_label && (
                  <div className="text-xs uppercase tracking-widest text-zinc-700 mt-1">Seat {lastResult.guest.seat_label}</div>
                )}
              </div>
              <button
                onClick={() => handlePrint(lastResult.guest)}
                disabled={!printer.connected || printStatus === "printing"}
                className="w-full bg-zinc-950 text-white hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed px-4 py-2.5 flex items-center justify-center gap-2 uppercase tracking-wide font-bold text-sm"
                data-testid="print-qr-button">
                <Printer size={16} weight="bold" />
                {printStatus === "printing" ? "Printing…" : printer.connected ? "Print QR" : "Printer Not Connected"}
              </button>
              {printStatus === "ok" && (
                <div className="text-xs uppercase tracking-widest text-emerald-700">✓ Printed</div>
              )}
              {printStatus.startsWith("error:") && (
                <div className="text-xs text-red-700 break-words">{printStatus}</div>
              )}
              <button
                onClick={scanNext}
                disabled={busy || printStatus === "printing"}
                className="w-full border-2 border-zinc-900 hover:bg-zinc-900 hover:text-white disabled:opacity-40 px-4 py-2.5 flex items-center justify-center gap-2 uppercase tracking-wide font-bold text-sm transition-colors mt-2"
                data-testid="scan-next-button">
                <ArrowLeft size={16} weight="bold" /> Back · Scan Next Guest
              </button>
            </div>
          )}
          {lastResult && !lastResult.ok && (
            <div className="border border-red-500 bg-red-50 text-red-700 px-3 py-2 text-sm space-y-2" data-testid="scan-error">
              <div>{lastResult.error || "Unknown error"}</div>
              <button
                onClick={scanNext}
                className="w-full border-2 border-red-500 hover:bg-red-500 hover:text-white px-4 py-2 flex items-center justify-center gap-2 uppercase tracking-wide font-bold text-xs"
                data-testid="scan-next-error-button">
                <ArrowLeft size={14} weight="bold" /> Try Again
              </button>
            </div>
          )}

          {/* Bluetooth Printer Section */}
          <div className="border-t border-zinc-200 pt-4 space-y-2" data-testid="printer-section">
            <div className="flex items-center justify-between">
              <label className="label-flat !mb-0 flex items-center gap-1.5">
                {printer.connected
                  ? <><Bluetooth size={12} weight="bold" className="text-emerald-700" /> Printer Connected</>
                  : <><BluetoothSlash size={12} weight="bold" className="text-zinc-500" /> Bluetooth Printer</>}
              </label>
              <label className="flex items-center gap-1 text-xs uppercase tracking-widest text-zinc-600 cursor-pointer">
                <input type="checkbox" checked={autoPrint} onChange={toggleAutoPrint}
                  className="accent-zinc-950" data-testid="auto-print-toggle" />
                Auto
              </label>
            </div>
            {!isBluetoothSupported() ? (
              <div className="text-xs text-zinc-500 border border-yellow-300 bg-yellow-50 text-yellow-800 px-2 py-1.5">
                Web Bluetooth not supported. Use Chrome on Android or desktop.
              </div>
            ) : printer.connected ? (
              <div className="flex gap-2">
                <div className="flex-1 text-xs uppercase tracking-widest text-zinc-700 px-3 py-2 bg-zinc-100 truncate" data-testid="printer-name">
                  {printer.name || "Connected"}
                </div>
                <button onClick={handleDisconnect}
                  className="btn-secondary !px-3 !py-2 text-xs"
                  data-testid="disconnect-printer-button">
                  Disconnect
                </button>
              </div>
            ) : (
              <button onClick={handleConnect}
                className="btn-secondary w-full flex items-center justify-center gap-2"
                data-testid="connect-printer-button">
                <Bluetooth size={14} weight="bold" /> Connect Bluetooth Printer
              </button>
            )}
          </div>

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
