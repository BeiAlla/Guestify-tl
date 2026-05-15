import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import QRCode from "react-qr-code";
import Layout from "../components/Layout";
import { api, formatApiErrorDetail } from "../lib/api";
import { ArrowLeft, Plus, Trash, MagnifyingGlass, QrCode, X, DownloadSimple, PencilSimple } from "@phosphor-icons/react";

export default function GuestDatabase() {
  const { id } = useParams();
  const [event, setEvent] = useState(null);
  const [guests, setGuests] = useState([]);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", contact: "" });
  const [editingId, setEditingId] = useState(null);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [qrFor, setQrFor] = useState(null);

  const load = async () => {
    try {
      const [{ data: ev }, { data: gs }] = await Promise.all([
        api.get(`/events/${id}`),
        api.get(`/events/${id}/guests`),
      ]);
      setEvent(ev);
      setGuests(gs);
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail));
    }
  };
  useEffect(() => { load(); }, [id]);

  const counts = {
    all: guests.length,
    invited: guests.filter((g) => g.status === "invited").length,
    confirmed: guests.filter((g) => g.status === "confirmed").length,
    checked_in: guests.filter((g) => g.status === "checked_in").length,
  };

  const filtered = guests.filter((g) => {
    if (filter !== "all" && g.status !== filter) return false;
    if (query && !`${g.name} ${g.contact || ""}`.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  });

  const submit = async (e) => {
    e.preventDefault();
    try {
      if (editingId) {
        await api.put(`/events/${id}/guests/${editingId}`, form);
      } else {
        await api.post(`/events/${id}/guests`, form);
      }
      setOpen(false);
      setEditingId(null);
      setForm({ name: "", contact: "" });
      load();
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const setStatus = async (g, status) => {
    await api.put(`/events/${id}/guests/${g.id}`, { status });
    load();
  };

  const remove = async (g) => {
    if (!window.confirm(`Remove ${g.name}?`)) return;
    await api.delete(`/events/${id}/guests/${g.id}`);
    load();
  };

  const startEdit = (g) => {
    setEditingId(g.id);
    setForm({ name: g.name, contact: g.contact || "" });
    setOpen(true);
  };

  const downloadQR = () => {
    if (!qrFor) return;
    const svg = document.getElementById("guest-qr-svg");
    if (!svg) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${qrFor.name.replace(/\s+/g, "_")}_QR.svg`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Layout>
      <div className="max-w-7xl mx-auto px-6 py-10">
        <Link to={`/events/${id}`} className="text-xs uppercase tracking-widest text-zinc-600 hover:text-zinc-950 inline-flex items-center gap-1 mb-6"
          data-testid="back-to-event-from-guests">
          <ArrowLeft size={14} weight="bold" /> Back to Event
        </Link>

        <div className="flex items-end justify-between flex-wrap gap-6 mb-8">
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-zinc-500 mb-2">Page 3 · Guest Database</div>
            <h1 className="font-heading text-4xl md:text-5xl font-bold tracking-tight text-zinc-950">
              {event?.name ?? "Loading…"}
            </h1>
            <p className="text-zinc-600 mt-2">Guest registry, RSVP status, and QR pass generation.</p>
          </div>
          <button onClick={() => { setEditingId(null); setForm({ name: "", contact: "" }); setOpen(true); }}
            className="btn-primary flex items-center gap-2" data-testid="add-guest-button">
            <Plus size={16} weight="bold" /> Add Guest
          </button>
        </div>

        {error && <div className="border border-red-500 bg-red-50 text-red-700 px-4 py-3 text-sm mb-6">{error}</div>}

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <div className="flex border border-zinc-300">
            {[
              { k: "all", l: `All (${counts.all})` },
              { k: "invited", l: `Invited (${counts.invited})` },
              { k: "confirmed", l: `Confirmed (${counts.confirmed})` },
              { k: "checked_in", l: `Checked-in (${counts.checked_in})` },
            ].map(({ k, l }) => (
              <button key={k} onClick={() => setFilter(k)}
                className={`px-4 py-2 text-xs uppercase tracking-wider font-bold ${
                  filter === k ? "bg-zinc-950 text-white" : "bg-white text-zinc-700 hover:bg-zinc-50"
                }`}
                data-testid={`filter-${k}`}>
                {l}
              </button>
            ))}
          </div>
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <MagnifyingGlass size={14} weight="bold" className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input className="input-flat pl-9" placeholder="Search guests…"
              value={query} onChange={(e) => setQuery(e.target.value)}
              data-testid="guest-search-input" />
          </div>
        </div>

        {/* Table */}
        <div className="border border-zinc-200 overflow-x-auto" data-testid="guests-table">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b-2 border-zinc-900 bg-zinc-50">
                <th className="text-left px-4 py-3 text-xs uppercase tracking-wider">Name</th>
                <th className="text-left px-4 py-3 text-xs uppercase tracking-wider">Contact</th>
                <th className="text-left px-4 py-3 text-xs uppercase tracking-wider">Status</th>
                <th className="text-left px-4 py-3 text-xs uppercase tracking-wider">Seat</th>
                <th className="px-4 py-3 text-right text-xs uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={5} className="p-8 text-center text-sm text-zinc-500">No guests match.</td></tr>
              ) : filtered.map((g) => (
                <tr key={g.id} className="border-b border-zinc-100 hover:bg-zinc-50" data-testid={`guest-row-${g.id}`}>
                  <td className="px-4 py-3 font-medium">{g.name}</td>
                  <td className="px-4 py-3 text-zinc-700">{g.contact || "—"}</td>
                  <td className="px-4 py-3">
                    <select value={g.status} onChange={(e) => setStatus(g, e.target.value)}
                      className={`border px-2 py-1 text-xs uppercase tracking-wider font-bold cursor-pointer rounded-none ${statusSelectClass(g.status)}`}
                      data-testid={`status-select-${g.id}`}>
                      <option value="invited">Invited</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="checked_in">Checked-in</option>
                      <option value="absent">Absent</option>
                    </select>
                  </td>
                  <td className="px-4 py-3 text-zinc-700">{g.seat_label ? `${g.seat_label}` : "—"}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button onClick={() => setQrFor(g)} className="btn-ghost"
                        title="Generate QR" data-testid={`qr-button-${g.id}`}>
                        <QrCode size={16} weight="bold" />
                      </button>
                      <button onClick={() => startEdit(g)} className="btn-ghost"
                        title="Edit" data-testid={`edit-button-${g.id}`}>
                        <PencilSimple size={16} weight="bold" />
                      </button>
                      <button onClick={() => remove(g)} className="btn-ghost hover:!text-red-600"
                        title="Delete" data-testid={`delete-button-${g.id}`}>
                        <Trash size={16} weight="bold" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit modal */}
      {open && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={submit}
            className="bg-white max-w-sm w-full border border-zinc-900 p-6 space-y-4" data-testid="guest-modal">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-xl font-bold">{editingId ? "Edit Guest" : "Add Guest"}</h3>
              <button type="button" onClick={() => setOpen(false)}><X size={18} weight="bold" /></button>
            </div>
            <div>
              <label className="label-flat">Name</label>
              <input required className="input-flat" value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                data-testid="guest-name-input" />
            </div>
            <div>
              <label className="label-flat">Contact (phone / email)</label>
              <input className="input-flat" value={form.contact}
                onChange={(e) => setForm({ ...form, contact: e.target.value })}
                data-testid="guest-contact-input" />
            </div>
            <button type="submit" className="btn-primary w-full" data-testid="submit-guest">
              {editingId ? "Save" : "Add Guest"}
            </button>
          </form>
        </div>
      )}

      {/* QR modal */}
      {qrFor && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setQrFor(null)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white max-w-sm w-full border border-zinc-900 p-6 space-y-4" data-testid="qr-modal">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-widest text-zinc-500">Guest QR Pass</div>
                <h3 className="font-heading text-xl font-bold">{qrFor.name}</h3>
              </div>
              <button onClick={() => setQrFor(null)}><X size={18} weight="bold" /></button>
            </div>
            <div className="border border-zinc-200 p-4 flex justify-center bg-white">
              <QRCode id="guest-qr-svg" value={qrFor.qr_token} size={220} fgColor="#09090b" bgColor="#ffffff" />
            </div>
            <div className="text-xs uppercase tracking-widest text-zinc-500 break-all">
              Token: <span className="text-zinc-800 normal-case font-mono">{qrFor.qr_token}</span>
            </div>
            <button onClick={downloadQR} className="btn-secondary w-full flex items-center justify-center gap-2"
              data-testid="download-qr-button">
              <DownloadSimple size={16} weight="bold" /> Download SVG
            </button>
          </div>
        </div>
      )}
    </Layout>
  );
}

function statusSelectClass(status) {
  if (status === "checked_in") return "border-emerald-500 text-emerald-700 bg-emerald-50";
  if (status === "confirmed") return "border-blue-500 text-blue-700 bg-blue-50";
  if (status === "absent") return "border-red-500 text-red-700 bg-red-50";
  return "border-yellow-500 text-yellow-700 bg-yellow-50";
}
