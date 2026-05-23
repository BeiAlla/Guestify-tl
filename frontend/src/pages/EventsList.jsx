import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Layout from "../components/Layout";
import { api, formatApiErrorDetail } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import ImageUploadField from "../components/ImageUploadField";
import { EVENT_FONTS, fontFamilyFor } from "../lib/eventFonts";
import { LIVE_BOARD_THEMES } from "../lib/liveBoardThemes";
import { Plus, CalendarBlank, MapPin, ArrowRight, Trash, X } from "@phosphor-icons/react";

const EVENT_IMAGES = [
  "https://images.unsplash.com/photo-1587825140708-dfaf72ae4b04?w=600&q=70",
  "https://images.unsplash.com/photo-1560439514-4e9645039924?w=600&q=70",
  "https://images.unsplash.com/photo-1531058020387-3be344556be6?w=600&q=70",
];

function pickImage(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return EVENT_IMAGES[h % EVENT_IMAGES.length];
}

export default function EventsList() {
  const { isAdmin } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", date: "", location: "", logo_url: "", description: "", organizer_name: "", organizer_logo_url: "", welcome_subtitle: "", welcome_font: "default", live_board_theme: "midnight" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/events");
      setEvents(data);
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      await api.post("/events", form);
      setOpen(false);
      setForm({ name: "", date: "", location: "", logo_url: "", description: "", organizer_name: "", organizer_logo_url: "", welcome_subtitle: "", welcome_font: "default", live_board_theme: "midnight" });
      load();
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail));
    } finally {
      setSubmitting(false);
    }
  };

  const removeEvent = async (id) => {
    if (!window.confirm("Delete this event? All guests and tables will be removed.")) return;
    await api.delete(`/events/${id}`);
    load();
  };

  return (
    <Layout>
      <div className="max-w-7xl mx-auto px-6 py-10">
        <div className="flex items-end justify-between flex-wrap gap-6 mb-10">
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-zinc-500 mb-2">Events</div>
            <h1 className="font-heading text-4xl md:text-5xl font-bold tracking-tight text-zinc-950">Your Events</h1>
            <p className="text-zinc-600 mt-2">Manage every event you organize from a single console.</p>
          </div>
          <button onClick={() => setOpen(true)} className="btn-primary flex items-center gap-2"
            data-testid="create-event-button"
            style={{ display: isAdmin ? undefined : "none" }}>
            <Plus size={16} weight="bold" /> New Event
          </button>
        </div>

        {error && (
          <div className="border border-red-500 bg-red-50 text-red-700 px-4 py-3 text-sm mb-6">{error}</div>
        )}

        {loading ? (
          <div className="text-xs uppercase tracking-widest text-zinc-500">Loading…</div>
        ) : events.length === 0 ? (
          <div className="border border-dashed border-zinc-300 p-16 text-center" data-testid="empty-events-state">
            <CalendarBlank size={48} className="mx-auto text-zinc-400" weight="thin" />
            <h3 className="font-heading text-xl font-semibold mt-4">No events yet</h3>
            <p className="text-zinc-600 text-sm mt-1">
              {isAdmin
                ? "Create your first event to start managing guests and seating."
                : "Ask an admin to create the first event."}
            </p>
            {isAdmin && (
              <button onClick={() => setOpen(true)} className="btn-primary mt-6 inline-flex items-center gap-2"
                data-testid="empty-create-event-button">
                <Plus size={16} weight="bold" /> Create Event
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" data-testid="events-grid">
            {events.map((ev) => (
              <div key={ev.id} className="card-flat group hover:-translate-y-1 hover:border-zinc-900 hover:shadow-[6px_6px_0_0_#18181b] transition-all duration-200"
                data-testid={`event-card-${ev.id}`}>
                <div className="aspect-[16/9] bg-zinc-100 overflow-hidden relative border-b border-zinc-200">
                  <img
                    src={ev.logo_url || pickImage(ev.id)}
                    alt={ev.name}
                    className="w-full h-full object-cover"
                    onError={(e) => { e.currentTarget.src = pickImage(ev.id); }}
                  />
                  <div className="absolute top-3 left-3 bg-white border border-zinc-900 px-2 py-0.5 text-[10px] uppercase tracking-widest font-bold">
                    Active
                  </div>
                </div>
                <div className="p-6 space-y-3">
                  <h3 className="font-heading text-xl font-semibold tracking-tight line-clamp-1">{ev.name}</h3>
                  <div className="text-sm text-zinc-600 space-y-1">
                    {ev.date && (
                      <div className="flex items-center gap-2"><CalendarBlank size={14} weight="bold" /> {ev.date}</div>
                    )}
                    {ev.location && (
                      <div className="flex items-center gap-2"><MapPin size={14} weight="bold" /> {ev.location}</div>
                    )}
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-zinc-200">
                    <Link to={`/events/${ev.id}`} className="text-sm font-semibold uppercase tracking-wider inline-flex items-center gap-1 hover:gap-2 transition-all"
                      data-testid={`open-event-${ev.id}`}>
                      Open <ArrowRight size={14} weight="bold" />
                    </Link>
                    <button onClick={() => removeEvent(ev.id)}
                      className="text-zinc-400 hover:text-red-600 transition-colors"
                      data-testid={`delete-event-${ev.id}`}
                      style={{ display: isAdmin ? undefined : "none" }}>
                      <Trash size={16} weight="bold" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={submit}
            className="bg-white max-w-lg w-full border border-zinc-900 p-8 space-y-5"
            data-testid="create-event-modal">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs uppercase tracking-[0.3em] text-zinc-500">New event</div>
                <h2 className="font-heading text-2xl font-bold tracking-tight">Create Event</h2>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="text-zinc-500 hover:text-zinc-900">
                <X size={20} weight="bold" />
              </button>
            </div>
            <div>
              <label className="label-flat">Event Name <span className="text-zinc-500 normal-case">(big title on dashboard)</span></label>
              <input required className="input-flat text-lg font-bold" value={form.name}
                placeholder="e.g. Jose & Joana"
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                data-testid="event-name-input" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="label-flat">Welcome Subtitle <span className="text-zinc-500 normal-case">(small text above name)</span></label>
                <input className="input-flat" value={form.welcome_subtitle}
                  placeholder="e.g. Welcome to the Wedding of"
                  onChange={(e) => setForm({ ...form, welcome_subtitle: e.target.value })}
                  data-testid="event-welcome-subtitle-input" />
              </div>
              <div>
                <label className="label-flat">Title Font</label>
                <select className="input-flat"
                  value={form.welcome_font || "default"}
                  onChange={(e) => setForm({ ...form, welcome_font: e.target.value })}
                  data-testid="event-welcome-font-select">
                  {EVENT_FONTS.map((f) => (
                    <option key={f.key} value={f.key}>{f.label}</option>
                  ))}
                </select>
                <div className="text-3xl mt-2 truncate"
                  style={{ fontFamily: fontFamilyFor(form.welcome_font) }}>
                  {form.name || "Jose & Joana"}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label-flat">Date</label>
                <input type="date" className="input-flat" value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  data-testid="event-date-input" />
              </div>
              <div>
                <label className="label-flat">Location</label>
                <input className="input-flat" value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  data-testid="event-location-input" />
              </div>
            </div>
            <ImageUploadField
              label="Background Image (Live Board)"
              value={form.logo_url}
              onChange={(v) => setForm({ ...form, logo_url: v })}
              testid="event-logo-upload"
              hint="Used as full-screen background on Live Board"
            />
            <div>
              <label className="label-flat">Live Board Theme</label>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-1">
                {LIVE_BOARD_THEMES.map((t) => {
                  const selected = (form.live_board_theme || "midnight") === t.key;
                  return (
                    <button
                      type="button"
                      key={t.key}
                      onClick={() => setForm({ ...form, live_board_theme: t.key })}
                      className={`text-left p-3 border-2 transition-all ${
                        selected ? "border-zinc-900 ring-2 ring-zinc-900 ring-offset-1" : "border-zinc-200 hover:border-zinc-500"
                      }`}
                      data-testid={`theme-card-${t.key}`}>
                      <div className={`h-10 mb-2 flex items-center justify-center text-xs font-bold ${t.isLight ? "bg-stone-100 text-stone-900" : "bg-zinc-900 text-white"}`}
                        style={{ fontFamily: t.fontFamily }}>
                        {t.name}
                      </div>
                      <div className="text-[10px] uppercase tracking-widest text-zinc-500">{t.isLight ? "Light" : "Dark"}</div>
                      <div className="text-[11px] text-zinc-600 mt-0.5">{t.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="label-flat">Organizer (EO) Name</label>
                <input className="input-flat" placeholder="e.g. PT Pesta Kreatif"
                  value={form.organizer_name}
                  onChange={(e) => setForm({ ...form, organizer_name: e.target.value })}
                  data-testid="event-organizer-name-input" />
              </div>
              <ImageUploadField
                label="Organizer Logo"
                value={form.organizer_logo_url}
                onChange={(v) => setForm({ ...form, organizer_logo_url: v })}
                testid="event-organizer-logo-upload"
                hint="Small logo shown on Live Board"
                maxMB={1}
              />
            </div>
            <div>
              <label className="label-flat">Description</label>
              <textarea rows={3} className="input-flat resize-none" value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                data-testid="event-description-input" />
            </div>
            {error && <div className="border border-red-500 bg-red-50 text-red-700 px-3 py-2 text-sm">{error}</div>}
            <div className="flex gap-3">
              <button type="button" onClick={() => setOpen(false)} className="btn-secondary flex-1">Cancel</button>
              <button type="submit" disabled={submitting} className="btn-primary flex-1"
                data-testid="submit-create-event">
                {submitting ? "Creating…" : "Create"}
              </button>
            </div>
          </form>
        </div>
      )}
    </Layout>
  );
}
