import { useEffect, useState, useRef, useCallback } from "react";
import { useParams } from "react-router-dom";
import { API } from "../lib/api";
import axios from "axios";
import confetti from "canvas-confetti";
import { useBranding } from "../context/BrandingContext";
import { liveBoardTheme } from "../lib/liveBoardThemes";
import { fontFamilyFor } from "../lib/eventFonts";
import {
  CheckCircle,
  CalendarBlank,
  MapPin,
  ArrowsOut,
  ArrowsIn,
  Crown,
  SpeakerHigh,
  SpeakerSlash,
} from "@phosphor-icons/react";

const POLL_MS = 4000;

// Speak event name welcome using browser SpeechSynthesis (English) — fallback when no sound file uploaded.
function speakWelcome(eventName, isVip) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(`Welcome to ${eventName}`);
    u.lang = "en-US";
    u.rate = 0.95;
    u.pitch = isVip ? 1.15 : 1.0;
    u.volume = 1;
    window.speechSynthesis.speak(u);
  } catch {
    // ignore
  }
}

function playCustomSound(url) {
  if (!url) return false;
  try {
    const a = new Audio(url);
    a.volume = 1;
    a.play().catch(() => {});
    return true;
  } catch {
    return false;
  }
}

function fireConfetti() {
  const defaults = { spread: 70, ticks: 70, gravity: 0.9, decay: 0.94, startVelocity: 30 };
  confetti({ ...defaults, particleCount: 80, origin: { x: 0.2, y: 0.7 }, colors: ["#facc15", "#fbbf24", "#fde047", "#ffffff"] });
  confetti({ ...defaults, particleCount: 80, origin: { x: 0.8, y: 0.7 }, colors: ["#facc15", "#fbbf24", "#fde047", "#ffffff"] });
  setTimeout(() => confetti({ ...defaults, particleCount: 60, origin: { x: 0.5, y: 0.4 }, colors: ["#facc15", "#fbbf24", "#fde047"] }), 350);
}

export default function LiveBoard() {
  const { id } = useParams();
  const { sound: customSound } = useBranding();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [newIds, setNewIds] = useState(new Set());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [audioOn, setAudioOn] = useState(() => {
    if (typeof localStorage === "undefined") return false;
    return localStorage.getItem("liveboard_audio") === "1";
  });
  const prevIdsRef = useRef(new Set());
  const lastUpdateRef = useRef(null);
  const containerRef = useRef(null);
  const audioOnRef = useRef(audioOn);

  const customSoundRef = useRef(customSound);
  useEffect(() => { customSoundRef.current = customSound; }, [customSound]);

  // Keep ref in sync so polling closure reads latest value
  useEffect(() => { audioOnRef.current = audioOn; }, [audioOn]);

  const fetchFeed = useCallback(async () => {
    try {
      const { data: feed } = await axios.get(`${API}/events/${id}/live`, {
        params: { limit: 30 },
        withCredentials: false,
      });
      setData(feed);
      const checkins = feed.recent_check_ins || [];
      const ids = new Set(checkins.map((g) => g.id));
      const newSet = new Set();
      for (const i of ids) {
        if (!prevIdsRef.current.has(i)) newSet.add(i);
      }
      if (prevIdsRef.current.size > 0 && newSet.size > 0) {
        setNewIds(newSet);
        // Effects for any new arrival: VIP gets confetti + special voice
        const newGuests = checkins.filter((g) => newSet.has(g.id));
        const hasVip = newGuests.some((g) => g.vip);
        if (hasVip) {
          fireConfetti();
        }
        if (audioOnRef.current && newGuests[0]) {
          // Prefer custom uploaded sound; fall back to browser TTS.
          if (!playCustomSound(customSoundRef.current)) {
            speakWelcome(feed.event?.name || "the event", !!newGuests[0].vip);
          }
        }
        setTimeout(() => setNewIds(new Set()), 6000);
      }
      prevIdsRef.current = ids;
      if (checkins[0]?.checked_in_at) {
        lastUpdateRef.current = checkins[0].checked_in_at;
      }
    } catch (e) {
      setError(e.response?.data?.detail || e.message);
    }
  }, [id]);

  const toggleAudio = () => {
    setAudioOn((v) => {
      const next = !v;
      if (typeof localStorage !== "undefined") localStorage.setItem("liveboard_audio", next ? "1" : "0");
      if (next) {
        // Test ping so the user knows audio is unlocked (browser requires user gesture).
        try {
          const u = new SpeechSynthesisUtterance("Audio enabled");
          u.lang = "en-US";
          window.speechSynthesis?.speak(u);
        } catch { /* ignore */ }
      } else {
        window.speechSynthesis?.cancel();
      }
      return next;
    });
  };

  useEffect(() => {
    fetchFeed();
    const t = setInterval(fetchFeed, POLL_MS);
    return () => clearInterval(t);
  }, [fetchFeed]);

  // Fullscreen handling
  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await (containerRef.current?.requestFullscreen?.() ||
          document.documentElement.requestFullscreen());
      } else {
        await document.exitFullscreen();
      }
    } catch (e) {
      // ignore - some browsers block on programmatic call
    }
  };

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
  const FALLBACK_BG = "https://images.unsplash.com/photo-1519671482749-fd09be7ccebf?w=1920&q=70&auto=format";
  const bgUrl = ev.logo_url || FALLBACK_BG;
  const theme = liveBoardTheme(ev.live_board_theme);
  const isLight = theme.isLight;
  const nameFont = ev.welcome_font ? fontFamilyFor(ev.welcome_font) : theme.fontFamily;

  return (
    <div
      ref={containerRef}
      className={`relative min-h-screen overflow-hidden ${isLight ? "bg-stone-50 text-stone-900" : "bg-zinc-950 text-white"}`}
      data-testid="live-board"
      data-theme={theme.key}
    >
      {/* Background image with theme overlay */}
      <div
        className="absolute inset-0 bg-cover bg-center scale-105"
        style={{ backgroundImage: `url(${bgUrl})`, filter: isLight ? "brightness(1.0) saturate(0.9)" : "brightness(0.55) saturate(1.1)" }}
        aria-hidden="true"
      />
      <div className={`absolute inset-0 ${theme.overlay}`} aria-hidden="true" />
      <div className={`absolute inset-0 ${theme.overlay2}`} aria-hidden="true" />

      {/* Content */}
      <div className="relative z-10 flex flex-col min-h-screen">
        {/* Header */}
        <header className={`px-8 py-5 flex items-center justify-between ${theme.headerBorder} anim-fade-up`}>
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 flex items-center justify-center font-bold text-2xl ${isLight ? "bg-zinc-950 text-white" : "bg-white text-zinc-950"}`}>
              {ev.name?.charAt(0).toUpperCase() || "E"}
            </div>
            <div>
              <h1 className={`text-2xl font-bold tracking-tight ${theme.text}`}
                style={{ fontFamily: nameFont }}>{ev.name}</h1>
              <div className={`flex items-center gap-3 text-xs uppercase tracking-widest mt-1 ${theme.muted}`}>
                {ev.date && <span className="flex items-center gap-1"><CalendarBlank size={11} weight="bold" /> {ev.date}</span>}
                {ev.location && <span className="flex items-center gap-1"><MapPin size={11} weight="bold" /> {ev.location}</span>}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-5">
            {(ev.organizer_name || ev.organizer_logo_url) && (
              <div className={`flex items-center gap-2 pr-2 border-r ${theme.borderColor}`} data-testid="organizer-display">
                {ev.organizer_logo_url && (
                  <img
                    src={ev.organizer_logo_url}
                    alt="organizer"
                    className={`w-8 h-8 object-contain border p-1 ${isLight ? "bg-white/60 border-stone-300" : "bg-white/5 border-white/10"}`}
                    onError={(e) => { e.currentTarget.style.display = "none"; }}
                  />
                )}
                {ev.organizer_name && (
                  <div className="leading-tight">
                    <div className={`text-[9px] uppercase tracking-[0.3em] ${theme.muted}`}>Organized by</div>
                    <div className="text-xs uppercase tracking-wider text-zinc-200 font-bold" data-testid="organizer-name">{ev.organizer_name}</div>
                  </div>
                )}
              </div>
            )}
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-emerald-400 rounded-full anim-pulse-ring" />
              <span className={`text-xs uppercase tracking-[0.4em] ${theme.muted}`}>Live</span>
            </div>
            <button
              onClick={toggleAudio}
              title={audioOn ? "Mute welcome voice" : "Enable welcome voice"}
              className={`px-3 py-2 border transition-colors flex items-center gap-2 text-xs uppercase tracking-widest ${
                audioOn
                  ? "border-emerald-400/60 bg-emerald-900/30 text-emerald-100"
                  : `${theme.borderColor} hover:opacity-100 opacity-90 ${theme.cardBg} ${theme.muted}`
              }`}
              data-testid="audio-toggle">
              {audioOn ? <SpeakerHigh size={14} weight="bold" /> : <SpeakerSlash size={14} weight="bold" />}
              <span className="hidden md:inline">{audioOn ? "Voice On" : "Voice Off"}</span>
            </button>
            <button
              onClick={toggleFullscreen}
              title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              className={`px-3 py-2 border transition-colors flex items-center gap-2 text-xs uppercase tracking-widest ${theme.borderColor} ${theme.cardBg} ${theme.muted}`}
              data-testid="fullscreen-toggle">
              {isFullscreen ? <ArrowsIn size={14} weight="bold" /> : <ArrowsOut size={14} weight="bold" />}
              <span className="hidden md:inline">{isFullscreen ? "Exit" : "Fullscreen"}</span>
            </button>
          </div>
        </header>

        {/* 80/20 split: main area + sidebar */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-5 gap-0">
          {/* Featured (main 80%) */}
          <div className={`lg:col-span-4 border-r ${theme.borderColor} p-10 lg:p-16 flex flex-col justify-center`}>
            {featured ? (
              <div key={featured.id} className="anim-fade-up">
                <div className={`text-xs uppercase tracking-[0.5em] mb-6 flex items-center gap-2 ${
                  featured.vip ? theme.vipAccent : theme.accent
                }`}>
                  {featured.vip ? (
                    <>
                      <Crown size={14} weight="fill" /> VIP Arrival
                    </>
                  ) : (
                    <>
                      <CheckCircle size={14} weight="fill" /> Just Arrived
                    </>
                  )}
                </div>
                <h2
                  className="font-bold leading-[0.9] tracking-tight text-6xl md:text-8xl lg:text-9xl"
                  style={{ fontFamily: nameFont }}
                  data-testid="featured-name">
                  Welcome,<br />
                  <span className={`${
                    featured.vip
                      ? `${theme.vipAccent} ${theme.vipGlow} anim-vip-glow`
                      : `${theme.accent} ${theme.accentGlow}`
                  }`}>{featured.name}</span>
                </h2>
                {featured.partner_name !== null && featured.partner_name !== undefined && (
                  <div className={`text-3xl md:text-4xl mt-6 ${theme.muted}`}>
                    + {featured.partner_name || "Partner"}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-10 mt-12">
                  {featured.table_name && (
                    <div>
                      <div className={`text-xs uppercase tracking-[0.3em] ${theme.muted}`}>Table</div>
                      <div className={`text-5xl md:text-6xl font-bold mt-1 ${theme.text}`}
                        style={{ fontFamily: nameFont }}>{featured.table_name}</div>
                    </div>
                  )}
                  {featured.seat_label && (
                    <div>
                      <div className={`text-xs uppercase tracking-[0.3em] ${theme.muted}`}>Seat</div>
                      <div className={`text-5xl md:text-6xl font-bold mt-1 ${theme.vipAccent}`}
                        style={{ fontFamily: nameFont }}>{featured.seat_label}</div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-center">
                <div className={`text-xs uppercase tracking-[0.5em] mb-3 ${theme.muted}`}>Awaiting first arrival</div>
                <h2 className={`text-5xl md:text-7xl font-bold ${theme.muted}`}
                  style={{ fontFamily: nameFont }}>No check-ins yet</h2>
                <p className={`mt-3 ${theme.muted}`}>The board will update automatically as guests arrive.</p>
              </div>
            )}
          </div>

          {/* Sidebar (20%) — compact stats + list */}
          <div className={`lg:col-span-1 p-5 lg:p-6 flex flex-col ${theme.sidebarBg}`}>
            {/* Compact stat */}
            <div className={`border ${theme.borderColor} ${theme.cardBg} px-4 py-4 mb-5`}>
              <div className={`text-[10px] uppercase tracking-[0.3em] ${theme.muted}`}>Checked-In</div>
              <div className="flex items-baseline gap-2 mt-1">
                <span
                  className={`font-bold ${theme.accent} text-4xl md:text-5xl leading-none`}
                  style={{ fontFamily: nameFont }}
                  data-testid="stat-checked-in">
                  {stats.checked_in ?? 0}
                </span>
                <span className={`text-xl ${theme.muted}`}>/ {stats.total ?? 0}</span>
              </div>
              {stats.total > 0 && (
                <>
                  <div className={`h-1.5 mt-3 overflow-hidden ${isLight ? "bg-stone-200" : "bg-white/10"}`}>
                    <div
                      className="h-full bg-emerald-400 transition-all duration-700"
                      style={{ width: `${Math.round((stats.checked_in / stats.total) * 100)}%` }}
                    />
                  </div>
                  <div className={`text-[10px] uppercase tracking-widest mt-1.5 ${theme.muted}`}>
                    {Math.round((stats.checked_in / stats.total) * 100)}% present
                  </div>
                </>
              )}
            </div>

            {/* Recent list */}
            <div className="flex-1 overflow-hidden">
              <div className={`text-[10px] uppercase tracking-[0.3em] mb-2.5 ${theme.muted}`}>Recent Arrivals</div>
              {rest.length === 0 ? (
                <div className={`text-xs ${theme.muted}`}>More arrivals will appear here.</div>
              ) : (
                <ul className="space-y-1.5" data-testid="recent-list">
                  {rest.map((g) => (
                    <li
                      key={g.id}
                      className={`px-2.5 py-1.5 border-l-2 transition-all duration-500 ${
                        newIds.has(g.id)
                          ? "border-emerald-300 bg-emerald-900/40"
                          : g.vip
                          ? `border-amber-400 ${isLight ? "bg-amber-100/60" : "bg-amber-900/20"}`
                          : `${theme.borderColor} ${theme.cardBg}`
                      }`}>
                      <div className={`font-medium text-sm truncate flex items-center gap-1 ${theme.text}`}>
                        {g.vip && <Crown size={11} weight="fill" className={`${theme.vipAccent} flex-shrink-0`} />}
                        <span className={g.vip ? `${theme.vipAccent} font-bold` : ""}>{g.name}</span>
                      </div>
                      <div className={`text-[10px] uppercase tracking-widest mt-0.5 truncate ${theme.muted}`}>
                        {g.table_name ? `${g.table_name}` : ""}
                        {g.seat_label ? ` · S${g.seat_label.replace(/^S/, "")}` : ""}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className={`border-t ${theme.borderColor} pt-3 mt-3 text-[9px] uppercase tracking-[0.3em] text-center ${theme.muted}`} data-testid="liveboard-watermark">
              Powered by <span className={`font-bold ${theme.text}`}>guestify.tl</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
