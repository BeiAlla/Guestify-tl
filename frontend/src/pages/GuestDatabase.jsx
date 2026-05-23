import { useEffect, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import QRCode from "react-qr-code";
import Layout from "../components/Layout";
import { api, API, formatApiErrorDetail } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { ArrowLeft, Plus, Trash, MagnifyingGlass, QrCode, X, DownloadSimple, PencilSimple, UploadSimple, FilePdf, FileZip, FileCsv, CheckCircle, WarningCircle, Lock, Crown } from "@phosphor-icons/react";
import { planAtLeast } from "../lib/plans";

export default function GuestDatabase() {
  const { id } = useParams();
  const { isAdmin: globalAdmin } = useAuth();
  const [event, setEvent] = useState(null);
  const [guests, setGuests] = useState([]);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", contact: "", partner_name: "", has_partner: false, vip: false });
  const [editingId, setEditingId] = useState(null);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [qrFor, setQrFor] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const isAdmin = event?.effective_role === "admin" || event?.effective_role === "subadmin" || globalAdmin;
  const hasLuxury = planAtLeast(event?.plan, "luxury");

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
      const payload = {
        name: form.name,
        contact: form.contact || null,
        partner_name: form.has_partner ? (form.partner_name || "Partner") : null,
        vip: !!form.vip,
      };
      if (editingId) {
        await api.put(`/events/${id}/guests/${editingId}`, payload);
      } else {
        await api.post(`/events/${id}/guests`, payload);
      }
      setOpen(false);
      setEditingId(null);
      setForm({ name: "", contact: "", partner_name: "", has_partner: false, vip: false });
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
    setForm({
      name: g.name,
      contact: g.contact || "",
      partner_name: g.partner_name || "",
      has_partner: g.partner_name !== null && g.partner_name !== undefined,
      vip: !!g.vip,
    });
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
          <div className="flex flex-wrap gap-3">
            {isAdmin && (
              <>
                {hasLuxury ? (
                  <>
                    <button onClick={() => setImportOpen(true)}
                      className="btn-secondary flex items-center gap-2" data-testid="import-guests-button">
                      <UploadSimple size={16} weight="bold" /> Import
                    </button>
                <div className="relative">
                  <button onClick={() => setExportMenuOpen((o) => !o)}
                    className="btn-secondary flex items-center gap-2" data-testid="export-qr-button"
                    disabled={guests.length === 0}
                    title={guests.length === 0 ? "Add guests first" : "Export QR passes"}>
                    <DownloadSimple size={16} weight="bold" /> Export QR
                  </button>
                  {exportMenuOpen && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setExportMenuOpen(false)} />
                      <div className="absolute right-0 top-full mt-1 bg-white border border-zinc-900 w-80 z-20 shadow-[4px_4px_0_0_#18181b] max-h-[80vh] overflow-y-auto" data-testid="export-menu">
                        <div className="bg-zinc-50 px-4 py-2 text-[10px] uppercase tracking-widest font-bold text-zinc-600 border-b border-zinc-200">
                          QR Passes
                        </div>
                        <a href={`${API}/events/${id}/guests/export-qr-pdf`} target="_blank" rel="noopener"
                          onClick={() => setExportMenuOpen(false)}
                          className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 border-b border-zinc-100 text-sm"
                          data-testid="export-pdf-link">
                          <FilePdf size={18} weight="bold" />
                          <div>
                            <div className="font-medium">PDF · Grid (8 per page)</div>
                            <div className="text-xs text-zinc-500">A4, compact list</div>
                          </div>
                        </a>
                        <a href={`${API}/events/${id}/guests/export-qr-cards-pdf`} target="_blank" rel="noopener"
                          onClick={() => setExportMenuOpen(false)}
                          className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 border-b border-zinc-100 text-sm"
                          data-testid="export-pdf-cards-link">
                          <FilePdf size={18} weight="bold" />
                          <div>
                            <div className="font-medium">PDF · Cards (1 per page)</div>
                            <div className="text-xs text-zinc-500">A4, branded badge per guest</div>
                          </div>
                        </a>
                        <a href={`${API}/events/${id}/guests/export-qr-whatsapp-zip`} target="_blank" rel="noopener"
                          onClick={() => setExportMenuOpen(false)}
                          className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 border-b border-zinc-100 text-sm"
                          data-testid="export-whatsapp-link">
                          <FileZip size={18} weight="bold" />
                          <div>
                            <div className="font-medium">ZIP · WhatsApp Cards</div>
                            <div className="text-xs text-zinc-500">1080×1080 PNG per guest</div>
                          </div>
                        </a>
                        <a href={`${API}/events/${id}/guests/export-qr-zip`} target="_blank" rel="noopener"
                          onClick={() => setExportMenuOpen(false)}
                          className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 text-sm border-b border-zinc-200"
                          data-testid="export-zip-link">
                          <FileZip size={18} weight="bold" />
                          <div>
                            <div className="font-medium">ZIP · Plain QR PNGs</div>
                            <div className="text-xs text-zinc-500">Raw QR per guest</div>
                          </div>
                        </a>
                        <div className="bg-zinc-50 px-4 py-2 text-[10px] uppercase tracking-widest font-bold text-zinc-600 border-b border-zinc-200">
                          Attendance Report
                        </div>
                        <a href={`${API}/events/${id}/guests/export-attendance-pdf?mode=combined`}
                          target="_blank" rel="noopener"
                          onClick={() => setExportMenuOpen(false)}
                          className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 text-sm border-b border-zinc-100"
                          data-testid="export-attendance-combined">
                          <FilePdf size={18} weight="bold" />
                          <div>
                            <div className="font-medium">PDF · Combined</div>
                            <div className="text-xs text-zinc-500">Attended + Not Attended</div>
                          </div>
                        </a>
                        <a href={`${API}/events/${id}/guests/export-attendance-pdf?mode=attended`}
                          target="_blank" rel="noopener"
                          onClick={() => setExportMenuOpen(false)}
                          className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 text-sm border-b border-zinc-100"
                          data-testid="export-attendance-attended">
                          <FilePdf size={18} weight="bold" />
                          <div>
                            <div className="font-medium">PDF · Attended Only</div>
                            <div className="text-xs text-zinc-500">Guests who checked-in</div>
                          </div>
                        </a>
                        <a href={`${API}/events/${id}/guests/export-attendance-pdf?mode=not_attended`}
                          target="_blank" rel="noopener"
                          onClick={() => setExportMenuOpen(false)}
                          className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 text-sm"
                          data-testid="export-attendance-absent">
                          <FilePdf size={18} weight="bold" />
                          <div>
                            <div className="font-medium">PDF · Not Attended</div>
                            <div className="text-xs text-zinc-500">No-shows / pending</div>
                          </div>
                        </a>
                      </div>
                    </>
                  )}
                </div>
                  </>
                ) : (
                  <div className="inline-flex items-center gap-2 px-3 py-2 border border-zinc-300 text-zinc-500 bg-zinc-50 text-xs uppercase tracking-widest"
                    title="Bulk import/export require Luxury plan" data-testid="bulk-tools-locked">
                    <Lock size={14} weight="bold" /> Bulk tools — Luxury only
                  </div>
                )}
                <button onClick={() => { setEditingId(null); setForm({ name: "", contact: "", partner_name: "", has_partner: false, vip: false }); setOpen(true); }}
                  className="btn-primary flex items-center gap-2" data-testid="add-guest-button">
                  <Plus size={16} weight="bold" /> Add Guest
                </button>
              </>
            )}
          </div>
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
                <th className="text-left px-4 py-3 text-xs uppercase tracking-wider">Type</th>
                <th className="text-left px-4 py-3 text-xs uppercase tracking-wider">Seat</th>
                <th className="text-left px-4 py-3 text-xs uppercase tracking-wider">Check-in</th>
                <th className="px-4 py-3 text-right text-xs uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={5} className="p-8 text-center text-sm text-zinc-500">No guests match.</td></tr>
              ) : filtered.map((g) => (
                <tr key={g.id} className="border-b border-zinc-100 hover:bg-zinc-50" data-testid={`guest-row-${g.id}`}>
                  <td className="px-4 py-3 font-medium">
                    <div className="flex items-center gap-2 flex-wrap">
                      {g.vip && (
                        <span className="inline-flex items-center justify-center w-6 h-6 bg-amber-400 text-amber-950"
                          title="VIP guest" data-testid={`vip-badge-${g.id}`}>
                          <Crown size={14} weight="fill" />
                        </span>
                      )}
                      <span className={g.vip ? "font-bold" : ""}>{g.name}</span>
                      {g.partner_name !== null && g.partner_name !== undefined && (
                        <span className="inline-flex items-center px-1.5 py-0.5 border border-purple-400 text-purple-700 bg-purple-50 text-[10px] font-bold uppercase tracking-widest"
                          title={`Partner: ${g.partner_name || "Partner"}`}
                          data-testid={`partner-badge-${g.id}`}>
                          +1 {g.partner_name ? `· ${g.partner_name}` : ""}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 text-[10px] uppercase tracking-widest font-bold border ${
                      g.vip ? "border-amber-500 bg-amber-50 text-amber-900" : "border-zinc-300 text-zinc-700"
                    }`} data-testid={`type-badge-${g.id}`}>
                      {g.vip ? "VIP" : "Guest"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-zinc-700">{g.seat_label ? `${g.seat_label}` : "—"}</td>
                  <td className="px-4 py-3">
                    {g.status === "checked_in" ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 text-xs uppercase tracking-widest font-bold">
                        <CheckCircle size={14} weight="fill" /> Checked-in
                      </span>
                    ) : (
                      <span className="text-zinc-400 text-xs uppercase tracking-widest">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      {isAdmin && (
                        <button onClick={() => setQrFor(g)} className="btn-ghost"
                          title="Generate QR" data-testid={`qr-button-${g.id}`}>
                          <QrCode size={16} weight="bold" />
                        </button>
                      )}
                      {isAdmin && (
                        <button onClick={() => startEdit(g)} className="btn-ghost"
                          title="Edit" data-testid={`edit-button-${g.id}`}>
                          <PencilSimple size={16} weight="bold" />
                        </button>
                      )}
                      {isAdmin && (
                        <button onClick={() => remove(g)} className="btn-ghost hover:!text-red-600"
                          title="Delete" data-testid={`delete-button-${g.id}`}>
                          <Trash size={16} weight="bold" />
                        </button>
                      )}
                      {!isAdmin && (
                        <span className="text-xs text-zinc-400 uppercase tracking-widest">—</span>
                      )}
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
            <div className="border-t border-zinc-200 pt-4">
              <label className="label-flat">QR Pass Type</label>
              <div className="grid grid-cols-2 gap-2 mt-1">
                <label className={`flex items-start gap-2 p-3 border-2 cursor-pointer transition-all ${!form.has_partner ? "border-zinc-950 bg-zinc-50" : "border-zinc-200 hover:border-zinc-400"}`}>
                  <input type="radio" name="qr_pass_type" checked={!form.has_partner}
                    onChange={() => setForm({ ...form, has_partner: false, partner_name: "" })}
                    className="mt-1"
                    data-testid="pass-type-single" />
                  <div>
                    <div className="font-bold text-sm">1 Seat</div>
                    <div className="text-xs text-zinc-600">Single guest. 1 QR = 1 entry.</div>
                  </div>
                </label>
                <label className={`flex items-start gap-2 p-3 border-2 cursor-pointer transition-all ${form.has_partner ? "border-zinc-950 bg-zinc-50" : "border-zinc-200 hover:border-zinc-400"}`}>
                  <input type="radio" name="qr_pass_type" checked={!!form.has_partner}
                    onChange={() => setForm({ ...form, has_partner: true })}
                    className="mt-1"
                    data-testid="pass-type-couple" />
                  <div>
                    <div className="font-bold text-sm">2 Seats (couple)</div>
                    <div className="text-xs text-zinc-600">Guest + partner. 1 QR = 2 adjacent seats.</div>
                  </div>
                </label>
              </div>
              {form.has_partner && (
                <div className="mt-3">
                  <label className="label-flat">Partner Name (optional)</label>
                  <input className="input-flat" value={form.partner_name}
                    onChange={(e) => setForm({ ...form, partner_name: e.target.value })}
                    placeholder='Empty = displayed as "Partner"'
                    data-testid="partner-name-input" />
                  <div className="text-xs text-zinc-500 mt-1">
                    System will allocate 2 adjacent seats. Use seat format <code className="bg-zinc-100 px-1">S1+S2</code>.
                  </div>
                </div>
              )}
            </div>
            <div className="border-2 border-amber-300 bg-amber-50/50 p-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={!!form.vip}
                  onChange={(e) => setForm({ ...form, vip: e.target.checked })}
                  className="w-4 h-4"
                  data-testid="vip-checkbox" />
                <span className="text-sm font-bold flex items-center gap-1.5">
                  <Crown size={16} weight="fill" className="text-amber-500" />
                  Mark as VIP Guest
                </span>
              </label>
              <div className="text-xs text-zinc-600 mt-1 ml-6">
                VIP guests get a golden glow, confetti animation, and crown icon on the Live Board.
              </div>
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

      {importOpen && (
        <ImportGuestsModal
          eventId={id}
          onClose={() => setImportOpen(false)}
          onDone={() => { setImportOpen(false); load(); }}
        />
      )}
    </Layout>
  );
}

function ImportGuestsModal({ eventId, onClose, onDone }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState("");
  const [dragOver, setDragOver] = useState(false);

  const onPick = (e) => {
    const f = e.target.files?.[0];
    if (f) { setFile(f); setResult(null); setErr(""); }
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) { setFile(f); setResult(null); setErr(""); }
  };

  const submit = async () => {
    if (!file) return;
    setBusy(true);
    setErr("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const { data } = await api.post(`/events/${eventId}/guests/import`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setResult(data);
    } catch (e) {
      setErr(formatApiErrorDetail(e.response?.data?.detail) || "Import failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}
        className="bg-white max-w-lg w-full border border-zinc-900 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
        data-testid="import-modal">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-zinc-500">Import</div>
            <h3 className="font-heading text-xl font-bold">Import Guest List</h3>
            <p className="text-sm text-zinc-600 mt-1">Upload a CSV or Excel (.xlsx) file. Duplicates by name are skipped.</p>
          </div>
          <button onClick={onClose} data-testid="close-import-modal"><X size={18} weight="bold" /></button>
        </div>

        <div>
          <div className="text-xs uppercase tracking-widest text-zinc-700 font-bold mb-2">
            Step 1 · Download a Template
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <a href={`${API}/events/${eventId}/guests/import-template?pass_type=single`} target="_blank" rel="noopener"
              className="flex items-start gap-3 border-2 border-zinc-300 hover:border-zinc-900 px-4 py-3 text-sm transition-colors"
              data-testid="download-template-single">
              <FileCsv size={24} weight="bold" className="flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <div className="font-bold">1 QR = 1 Guest</div>
                <div className="text-xs text-zinc-600 mt-0.5">Single attendee per QR code.</div>
                <div className="text-[10px] uppercase tracking-widest text-zinc-500 mt-1">Cols: name · vip · table_name · seat_label</div>
              </div>
              <DownloadSimple size={16} weight="bold" className="flex-shrink-0 mt-1" />
            </a>
            <a href={`${API}/events/${eventId}/guests/import-template?pass_type=couple`} target="_blank" rel="noopener"
              className="flex items-start gap-3 border-2 border-zinc-300 hover:border-zinc-900 px-4 py-3 text-sm transition-colors"
              data-testid="download-template-couple">
              <FileCsv size={24} weight="bold" className="flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <div className="font-bold">1 QR = 2 Guests (Couple)</div>
                <div className="text-xs text-zinc-600 mt-0.5">Guest + Partner sharing 1 QR (2 adjacent seats).</div>
                <div className="text-[10px] uppercase tracking-widest text-zinc-500 mt-1">Cols: name · vip · partner_name · table_name · seat_label</div>
              </div>
              <DownloadSimple size={16} weight="bold" className="flex-shrink-0 mt-1" />
            </a>
          </div>
          <div className="text-[11px] text-zinc-500 mt-2">Tip: set <code className="bg-zinc-100 px-1">vip</code> column to <code className="bg-zinc-100 px-1">vip</code> or leave empty for regular guest.</div>
        </div>

        {!result && (
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            onClick={() => inputRef.current?.click()}
            className={`border-2 border-dashed p-8 text-center cursor-pointer transition-colors ${
              dragOver ? "border-zinc-900 bg-zinc-50" : "border-zinc-300 hover:border-zinc-600"
            }`}
            data-testid="import-dropzone">
            <UploadSimple size={32} weight="thin" className="mx-auto text-zinc-500" />
            <div className="font-medium mt-2">
              {file ? file.name : "Drag file here or click to select"}
            </div>
            <div className="text-xs text-zinc-500 mt-1">.csv or .xlsx · max ~5MB</div>
            <input ref={inputRef} type="file" accept=".csv,.xlsx,.xlsm,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden" onChange={onPick}
              data-testid="import-file-input" />
          </div>
        )}

        {err && (
          <div className="border border-red-500 bg-red-50 text-red-700 px-3 py-2 text-sm" data-testid="import-error">{err}</div>
        )}

        {result && (
          <div className="space-y-3" data-testid="import-result">
            <div className="grid grid-cols-3 border border-zinc-200">
              <Stat label="Imported" value={result.imported} accent="text-emerald-700" />
              <Stat label="Skipped" value={result.skipped} accent="text-yellow-700" />
              <Stat label="Errors" value={result.errors?.length || 0} accent="text-red-700" />
            </div>
            {result.errors?.length > 0 && (
              <div className="border border-zinc-200 max-h-48 overflow-y-auto">
                <div className="bg-zinc-50 border-b border-zinc-900 px-3 py-2 text-xs uppercase tracking-widest font-bold flex items-center gap-2">
                  <WarningCircle size={14} weight="bold" /> Errors ({result.errors.length})
                </div>
                <ul className="divide-y divide-zinc-100 text-sm">
                  {result.errors.map((e, i) => (
                    <li key={`${e.row}-${i}`} className="px-3 py-2">
                      <span className="text-zinc-500">Row {e.row}:</span> {e.error}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {result.imported > 0 && (
              <>
                <div className="border border-emerald-500 bg-emerald-50 text-emerald-800 px-3 py-2 text-sm flex items-center gap-2">
                  <CheckCircle size={16} weight="fill" /> {result.imported} guest(s) imported with auto-generated QR tokens.
                </div>
                <div className="border border-zinc-900 bg-white">
                  <div className="bg-zinc-950 text-white px-3 py-2 text-xs uppercase tracking-widest font-bold flex items-center gap-2">
                    <DownloadSimple size={14} weight="bold" /> Download QR for {result.imported} new guest{result.imported > 1 ? "s" : ""}
                  </div>
                  <div className="divide-y divide-zinc-100">
                    <a href={`${API}/events/${eventId}/guests/export-qr-cards-pdf?ids=${(result.imported_ids || []).join(",")}`}
                      target="_blank" rel="noopener"
                      className="flex items-center gap-3 px-3 py-3 hover:bg-zinc-50 text-sm"
                      data-testid="post-import-cards-pdf">
                      <FilePdf size={18} weight="bold" />
                      <div className="flex-1">
                        <div className="font-medium">PDF · Cards (1 per page)</div>
                        <div className="text-xs text-zinc-500">A4 branded badge per guest</div>
                      </div>
                      <DownloadSimple size={14} weight="bold" />
                    </a>
                    <a href={`${API}/events/${eventId}/guests/export-qr-whatsapp-zip?ids=${(result.imported_ids || []).join(",")}`}
                      target="_blank" rel="noopener"
                      className="flex items-center gap-3 px-3 py-3 hover:bg-zinc-50 text-sm"
                      data-testid="post-import-whatsapp">
                      <FileZip size={18} weight="bold" />
                      <div className="flex-1">
                        <div className="font-medium">ZIP · WhatsApp Cards</div>
                        <div className="text-xs text-zinc-500">1080×1080 PNG · ready to share</div>
                      </div>
                      <DownloadSimple size={14} weight="bold" />
                    </a>
                    <a href={`${API}/events/${eventId}/guests/export-qr-pdf?ids=${(result.imported_ids || []).join(",")}`}
                      target="_blank" rel="noopener"
                      className="flex items-center gap-3 px-3 py-3 hover:bg-zinc-50 text-sm"
                      data-testid="post-import-pdf-grid">
                      <FilePdf size={18} weight="bold" />
                      <div className="flex-1">
                        <div className="font-medium">PDF · Grid (8 per page)</div>
                        <div className="text-xs text-zinc-500">A4 compact list</div>
                      </div>
                      <DownloadSimple size={14} weight="bold" />
                    </a>
                    <a href={`${API}/events/${eventId}/guests/export-qr-zip?ids=${(result.imported_ids || []).join(",")}`}
                      target="_blank" rel="noopener"
                      className="flex items-center gap-3 px-3 py-3 hover:bg-zinc-50 text-sm"
                      data-testid="post-import-zip-plain">
                      <FileZip size={18} weight="bold" />
                      <div className="flex-1">
                        <div className="font-medium">ZIP · Plain QR PNGs</div>
                        <div className="text-xs text-zinc-500">Raw QR per guest</div>
                      </div>
                      <DownloadSimple size={14} weight="bold" />
                    </a>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <button onClick={onClose} className="btn-secondary flex-1" data-testid="import-cancel-button">
            {result ? "Close" : "Cancel"}
          </button>
          {!result ? (
            <button onClick={submit} disabled={!file || busy} className="btn-primary flex-1"
              data-testid="import-submit-button">
              {busy ? "Importing…" : "Import"}
            </button>
          ) : (
            <button onClick={onDone} className="btn-primary flex-1" data-testid="import-done-button">
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, accent }) {
  return (
    <div className="p-3 border-r border-zinc-200 last:border-r-0 text-center">
      <div className="text-xs uppercase tracking-widest text-zinc-500">{label}</div>
      <div className={`font-heading text-2xl font-bold mt-1 ${accent}`}>{value}</div>
    </div>
  );
}

function statusSelectClass(status) {
  if (status === "checked_in") return "border-emerald-500 text-emerald-700 bg-emerald-50";
  if (status === "confirmed") return "border-blue-500 text-blue-700 bg-blue-50";
  if (status === "absent") return "border-red-500 text-red-700 bg-red-50";
  return "border-yellow-500 text-yellow-700 bg-yellow-50";
}
