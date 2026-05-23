import { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import Layout from "../components/Layout";
import { api, formatApiErrorDetail } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import {
  ArrowLeft, Plus, Trash, Armchair, GridFour, Table as TableIcon, List,
  X, Buildings, FilmStrip, Tag, MapTrifold
} from "@phosphor-icons/react";
import FloorPlan from "../components/FloorPlan";

const TYPE_TABLE = "table";
const TYPE_ROW = "row";
const TYPE_OPEN = "open";

export default function SeatsDashboard() {
  const { id } = useParams();
  const { isAdmin: globalAdmin } = useAuth();
  const [event, setEvent] = useState(null);
  const [tables, setTables] = useState([]);
  const [guests, setGuests] = useState([]);
  const [tab, setTab] = useState("tables"); // tables | open
  const [view, setView] = useState("grid"); // grid | round | list — only for table tab
  const [error, setError] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState({ name: "", type: TYPE_TABLE, capacity: 8, rows: 1, quantity: 1 });
  const [assignFor, setAssignFor] = useState(null);

  const isAdmin = event?.effective_role === "admin" || event?.effective_role === "subadmin" || globalAdmin;

  const load = async () => {
    try {
      const [{ data: ev }, { data: ts }, { data: gs }] = await Promise.all([
        api.get(`/events/${id}`),
        api.get(`/events/${id}/tables`),
        api.get(`/events/${id}/guests`),
      ]);
      setEvent(ev);
      setTables(ts);
      setGuests(gs);
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail));
    }
  };
  useEffect(() => { load(); }, [id]);

  const tableSections = tables.filter((t) => (t.type || TYPE_TABLE) === TYPE_TABLE);
  const openSections = tables.filter((t) => (t.type || TYPE_TABLE) !== TYPE_TABLE);

  // Map seats: "S1+S2" splits to ["S1","S2"]; "A1" stands alone
  const guestsByAssignment = useMemo(() => {
    const map = new Map();
    for (const g of guests) {
      if (g.table_id && g.seat_label) {
        const seats = g.seat_label.split("+").map((s) => s.trim()).filter(Boolean);
        for (const s of seats) {
          map.set(`${g.table_id}::${s}`, g);
        }
      }
    }
    return map;
  }, [guests]);

  const guestsByTable = useMemo(() => {
    const map = new Map();
    for (const g of guests) {
      if (g.table_id) {
        const arr = map.get(g.table_id) || [];
        arr.push(g);
        map.set(g.table_id, arr);
      }
    }
    return map;
  }, [guests]);

  const unassignedGuests = guests.filter((g) => !g.table_id);

  const createSection = async (e) => {
    e.preventDefault();
    const namePrefix = addForm.name.trim();
    if (!namePrefix) return;
    const qty = Math.max(1, Math.min(200, Number(addForm.quantity) || 1));
    try {
      const baseBody = {
        type: addForm.type,
        capacity: Number(addForm.capacity) || 8,
        rows: Number(addForm.rows) || 1,
      };
      if (qty === 1) {
        await api.post(`/events/${id}/tables`, { ...baseBody, name: namePrefix });
      } else {
        // Bulk create with auto-numbering "Prefix 1" .. "Prefix N"
        for (let i = 1; i <= qty; i++) {
          // eslint-disable-next-line no-await-in-loop
          await api.post(`/events/${id}/tables`, { ...baseBody, name: `${namePrefix} ${i}` });
        }
      }
      setAddForm({ name: "", type: TYPE_TABLE, capacity: 8, rows: 1, quantity: 1 });
      setAddOpen(false);
      load();
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const removeTable = async (t) => {
    if (!window.confirm(`Delete "${t.name}"?`)) return;
    await api.delete(`/events/${id}/tables/${t.id}`);
    load();
  };

  const assignGuest = async (guestId, seatLabel) => {
    if (!assignFor) return;
    if (!isAdmin) return;
    await api.put(`/events/${id}/guests/${guestId}`, {
      table_id: assignFor.tableId,
      seat_label: seatLabel,
    });
    setAssignFor(null);
    load();
  };

  const assignGuestToOpenZone = async (guestId, tableId) => {
    if (!isAdmin) return;
    await api.put(`/events/${id}/guests/${guestId}`, {
      table_id: tableId,
      seat_label: null,
    });
    load();
  };

  const unassign = async (g) => {
    if (!isAdmin) return;
    await api.put(`/events/${id}/guests/${g.id}`, { table_id: null, seat_label: null });
    load();
  };

  const handleSeatClick = (info) => {
    if (!isAdmin) return; // read-only for users
    setAssignFor(info);
  };

  return (
    <Layout>
      <div className="max-w-7xl mx-auto px-6 py-10">
        <Link to={`/events/${id}`} className="text-xs uppercase tracking-widest text-zinc-600 hover:text-zinc-950 inline-flex items-center gap-1 mb-6"
          data-testid="back-to-event">
          <ArrowLeft size={14} weight="bold" /> Back to Event
        </Link>

        <div className="flex items-end justify-between flex-wrap gap-6 mb-6">
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-zinc-500 mb-2">Page 2 · Seat Dashboard</div>
            <h1 className="font-heading text-4xl md:text-5xl font-bold tracking-tight text-zinc-950">
              {event?.name ?? "Loading…"}
            </h1>
            <p className="text-zinc-600 mt-2">
              {tableSections.length} tables · {openSections.length} open sections · {guests.length} guests
            </p>
          </div>
          {isAdmin && (
            <button onClick={() => { setAddForm({ name: "", type: tab === "open" ? TYPE_ROW : TYPE_TABLE, capacity: 8, rows: 1, quantity: 1 }); setAddOpen(true); }}
              className="btn-primary flex items-center gap-2" data-testid="add-section-button">
              <Plus size={16} weight="bold" /> Add Section
            </button>
          )}
        </div>

        {/* Tabs */}
        <div className="flex border border-zinc-300 mb-6 max-w-md" data-testid="seat-tabs">
          <button onClick={() => setTab("tables")}
            className={`flex-1 px-4 py-3 text-xs uppercase tracking-wider font-bold flex items-center justify-center gap-2 ${
              tab === "tables" ? "bg-zinc-950 text-white" : "bg-white text-zinc-700 hover:bg-zinc-50"
            }`}
            data-testid="tab-tables">
            <Buildings size={14} weight="bold" /> With Tables ({tableSections.length})
          </button>
          <button onClick={() => setTab("open")}
            className={`flex-1 px-4 py-3 text-xs uppercase tracking-wider font-bold flex items-center justify-center gap-2 ${
              tab === "open" ? "bg-zinc-950 text-white" : "bg-white text-zinc-700 hover:bg-zinc-50"
            }`}
            data-testid="tab-open">
            <FilmStrip size={14} weight="bold" /> No Tables / Open ({openSections.length})
          </button>
        </div>

        {error && <div className="border border-red-500 bg-red-50 text-red-700 px-4 py-3 text-sm mb-6">{error}</div>}

        {tab === "tables" ? (
          tableSections.length === 0 ? (
            <EmptyState
              icon={<Buildings size={48} className="mx-auto text-zinc-400" weight="thin" />}
              title="No table seating yet"
              desc={isAdmin ? "Add tables to assign guests to specific seats." : "Ask an admin to add tables."}
            />
          ) : (
            <>
              <div className="flex gap-3 mb-4 items-center">
                <ViewToggle view={view} setView={setView} />
              </div>
              {view === "grid" ? (
                <GridView tables={tableSections} guestsByAssignment={guestsByAssignment}
                  onSeatClick={handleSeatClick} onUnassign={unassign}
                  onDeleteTable={removeTable} canDeleteTable={isAdmin} />
              ) : view === "round" ? (
                <RoundView tables={tableSections} guestsByAssignment={guestsByAssignment}
                  onSeatClick={handleSeatClick} onUnassign={unassign}
                  onDeleteTable={removeTable} canDeleteTable={isAdmin} />
              ) : view === "floor" ? (
                <FloorPlan eventId={id} tables={tableSections}
                  guestsByTable={guestsByTable} canEdit={isAdmin}
                  onDeleteTable={removeTable}
                  onSeatClick={handleSeatClick} />
              ) : (
                <ListView tables={tableSections} guests={guests} onUnassign={unassign} />
              )}
            </>
          )
        ) : (
          openSections.length === 0 ? (
            <EmptyState
              icon={<FilmStrip size={48} className="mx-auto text-zinc-400" weight="thin" />}
              title="No open seating sections yet"
              desc={isAdmin ? "Add a theater row or open zone (e.g., General Admission)." : "Ask an admin to set up open seating."}
            />
          ) : (
            <OpenSectionsView
              sections={openSections}
              guestsByAssignment={guestsByAssignment}
              guestsByTable={guestsByTable}
              onSeatClick={handleSeatClick}
              onUnassign={unassign}
              onDeleteTable={removeTable}
              canDelete={isAdmin}
              onTagGuestToZone={(tableId) => { if (!isAdmin) return; setAssignFor({ tableId, tableName: tables.find((t) => t.id === tableId)?.name, seatLabel: null, openZone: true }); }}
            />
          )
        )}
      </div>

      {/* Add section modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setAddOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={createSection}
            className="bg-white max-w-md w-full border border-zinc-900 p-6 space-y-4" data-testid="add-section-modal">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-xl font-bold">Add Section</h3>
              <button type="button" onClick={() => setAddOpen(false)}><X size={18} weight="bold" /></button>
            </div>
            <div>
              <label className="label-flat">Section Type</label>
              <div className="grid grid-cols-3 border border-zinc-300" data-testid="section-type-toggle">
                {[
                  { v: TYPE_TABLE, l: "Table", Icon: Buildings, desc: "Round/Square table with N seats" },
                  { v: TYPE_ROW, l: "Theater", Icon: FilmStrip, desc: "Rows × seats (A1, A2..)" },
                  { v: TYPE_OPEN, l: "Open Zone", Icon: Tag, desc: "Free standing, no seat #" },
                ].map(({ v, l, Icon }) => (
                  <button key={v} type="button" onClick={() => setAddForm({ ...addForm, type: v })}
                    className={`px-3 py-3 text-xs uppercase tracking-wider font-bold flex flex-col items-center gap-1.5 transition-colors border-r border-zinc-300 last:border-r-0 ${
                      addForm.type === v ? "bg-zinc-950 text-white" : "bg-white text-zinc-700 hover:bg-zinc-50"
                    }`}
                    data-testid={`section-type-${v}`}>
                    <Icon size={18} weight="bold" /> {l}
                  </button>
                ))}
              </div>
              <div className="text-xs text-zinc-500 mt-1">
                {addForm.type === TYPE_TABLE && "Numbered seats S1..Sn around the table."}
                {addForm.type === TYPE_ROW && "Multiple rows. Seats labeled A1..An, B1..Bn, etc."}
                {addForm.type === TYPE_OPEN && "Just a zone label. Tag guests here, no seat numbers."}
              </div>
            </div>
            <div>
              <label className="label-flat">Section Name <span className="text-zinc-500 normal-case">(prefix when quantity {">"} 1)</span></label>
              <input className="input-flat" required value={addForm.name}
                onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                placeholder={addForm.type === TYPE_TABLE ? "VIP / Guest" : addForm.type === TYPE_ROW ? "Theater Block" : "General Admission"}
                data-testid="section-name-input" />
              {Number(addForm.quantity) > 1 && (
                <div className="text-xs text-zinc-600 mt-1">
                  Will create: <code className="bg-zinc-100 px-1">{addForm.name || "Section"} 1</code>,
                  {" "}<code className="bg-zinc-100 px-1">{addForm.name || "Section"} 2</code>,
                  {" "}…, <code className="bg-zinc-100 px-1">{addForm.name || "Section"} {addForm.quantity}</code>
                </div>
              )}
            </div>
            {addForm.type !== TYPE_OPEN && (
              <div className="grid grid-cols-2 gap-3">
                {addForm.type === TYPE_ROW && (
                  <div>
                    <label className="label-flat">Rows</label>
                    <input className="input-flat" type="number" min={1} max={26} value={addForm.rows}
                      onChange={(e) => setAddForm({ ...addForm, rows: e.target.value })}
                      data-testid="section-rows-input" />
                    <div className="text-xs text-zinc-500 mt-1">Labels A, B, C…</div>
                  </div>
                )}
                <div className={addForm.type === TYPE_ROW ? "" : "col-span-2"}>
                  <label className="label-flat">
                    {addForm.type === TYPE_ROW ? "Seats per Row" : "Capacity (seats per table)"}
                  </label>
                  <input className="input-flat" type="number" min={1} max={100} value={addForm.capacity}
                    onChange={(e) => setAddForm({ ...addForm, capacity: e.target.value })}
                    data-testid="section-capacity-input" />
                </div>
              </div>
            )}
            {addForm.type === TYPE_OPEN && (
              <div>
                <label className="label-flat">Max Capacity</label>
                <input className="input-flat" type="number" min={1} max={5000} value={addForm.capacity}
                  onChange={(e) => setAddForm({ ...addForm, capacity: e.target.value })}
                  data-testid="section-zone-capacity-input" />
                <div className="text-xs text-zinc-500 mt-1">Soft limit for tagging guests.</div>
              </div>
            )}
            <div>
              <label className="label-flat">Quantity <span className="text-zinc-500 normal-case">(how many of this section to create)</span></label>
              <input className="input-flat" type="number" min={1} max={200} value={addForm.quantity}
                onChange={(e) => setAddForm({ ...addForm, quantity: e.target.value })}
                data-testid="section-quantity-input" />
              <div className="text-xs text-zinc-500 mt-1">
                Example: name "Guest" × quantity 50 → creates 50 tables named Guest 1 … Guest 50, each with the capacity above.
              </div>
            </div>
            <button type="submit" className="btn-primary w-full" data-testid="submit-add-section">
              {Number(addForm.quantity) > 1 ? `Create ${addForm.quantity} sections` : "Create"}
            </button>
          </form>
        </div>
      )}

      {/* Assign guest modal */}
      {assignFor && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setAssignFor(null)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white max-w-md w-full border border-zinc-900 p-6 space-y-4 max-h-[80vh] flex flex-col" data-testid="assign-modal">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-widest text-zinc-500">
                  {assignFor.openZone ? "Tag guest to zone" : "Assign to seat"}
                </div>
                <h3 className="font-heading text-lg font-bold">
                  {assignFor.tableName}{!assignFor.openZone && ` · Seat ${assignFor.seatLabel}`}
                </h3>
              </div>
              <button onClick={() => setAssignFor(null)}><X size={18} weight="bold" /></button>
            </div>
            <div className="overflow-y-auto border border-zinc-200">
              {unassignedGuests.length === 0 ? (
                <div className="p-4 text-sm text-zinc-500">All guests are assigned.</div>
              ) : (
                unassignedGuests.map((g) => {
                  const isDuo = g.partner_name !== null && g.partner_name !== undefined;
                  let nextSeat = assignFor.seatLabel;
                  let pairWarn = null;
                  if (isDuo && !assignFor.openZone && assignFor.seatLabel) {
                    // Try to auto-allocate adjacent seat
                    const t = tables.find((tb) => tb.id === assignFor.tableId);
                    const candidate = adjacentSeat(t, assignFor.seatLabel, guestsByAssignment);
                    if (candidate) {
                      nextSeat = `${assignFor.seatLabel}+${candidate}`;
                    } else {
                      pairWarn = "No adjacent free seat — will assign 1 seat only";
                      nextSeat = assignFor.seatLabel;
                    }
                  }
                  return (
                    <button key={g.id} onClick={() => {
                      if (assignFor.openZone) {
                        assignGuestToOpenZone(g.id, assignFor.tableId);
                      } else {
                        assignGuest(g.id, nextSeat);
                      }
                    }}
                      className="w-full text-left p-3 border-b border-zinc-100 hover:bg-zinc-50 flex items-center justify-between"
                      data-testid={`assign-guest-${g.id}`}>
                      <div>
                        <div className="font-medium flex items-center gap-2">
                          {g.name}
                          {isDuo && (
                            <span className="text-[10px] uppercase tracking-widest border border-purple-400 text-purple-700 bg-purple-50 px-1.5 py-0.5">
                              +1 {g.partner_name ? `· ${g.partner_name}` : "Partner"}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-zinc-500">{g.contact || "—"}</div>
                        {pairWarn && <div className="text-xs text-yellow-700 mt-1">⚠ {pairWarn}</div>}
                        {!pairWarn && isDuo && !assignFor.openZone && nextSeat !== assignFor.seatLabel && (
                          <div className="text-xs text-emerald-700 mt-1">→ {nextSeat}</div>
                        )}
                      </div>
                      <span className="text-xs uppercase tracking-widest text-zinc-500">{assignFor.openZone ? "Tag →" : "Assign →"}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}

// --- Helper: find an adjacent free seat for duo allocation ---
function adjacentSeat(table, seatLabel, guestsByAssignment) {
  if (!table) return null;
  const type = table.type || TYPE_TABLE;
  if (type === TYPE_OPEN) return null;
  if (type === TYPE_TABLE) {
    const m = seatLabel.match(/^S(\d+)$/);
    if (!m) return null;
    const n = parseInt(m[1], 10);
    const cap = table.capacity;
    const candidates = [];
    if (n + 1 <= cap) candidates.push(`S${n + 1}`);
    if (n - 1 >= 1) candidates.push(`S${n - 1}`);
    for (const c of candidates) {
      if (!guestsByAssignment.get(`${table.id}::${c}`)) return c;
    }
    return null;
  }
  if (type === TYPE_ROW) {
    const m = seatLabel.match(/^([A-Z])(\d+)$/);
    if (!m) return null;
    const row = m[1];
    const n = parseInt(m[2], 10);
    const cap = table.capacity;
    const candidates = [];
    if (n + 1 <= cap) candidates.push(`${row}${n + 1}`);
    if (n - 1 >= 1) candidates.push(`${row}${n - 1}`);
    for (const c of candidates) {
      if (!guestsByAssignment.get(`${table.id}::${c}`)) return c;
    }
    return null;
  }
  return null;
}

function EmptyState({ icon, title, desc }) {
  return (
    <div className="border border-dashed border-zinc-300 p-16 text-center" data-testid="seats-empty">
      {icon}
      <h3 className="font-heading text-xl font-semibold mt-4">{title}</h3>
      <p className="text-zinc-600 text-sm mt-1">{desc}</p>
    </div>
  );
}

function ViewToggle({ view, setView }) {
  const items = [
    { key: "grid", label: "Grid", Icon: GridFour },
    { key: "round", label: "Round", Icon: TableIcon },
    { key: "floor", label: "Floor", Icon: MapTrifold },
    { key: "list", label: "List", Icon: List },
  ];
  return (
    <div className="flex border border-zinc-300" data-testid="view-toggle">
      {items.map(({ key, label, Icon }) => (
        <button key={key} onClick={() => setView(key)}
          className={`px-4 py-2 text-xs uppercase tracking-wider font-bold flex items-center gap-1.5 transition-colors ${
            view === key ? "bg-zinc-950 text-white" : "bg-white text-zinc-700 hover:bg-zinc-50"
          }`}
          data-testid={`view-${key}`}>
          <Icon size={14} weight="bold" /> {label}
        </button>
      ))}
    </div>
  );
}

function seatStateClass(g) {
  if (!g) return "seat-available";
  if (g.status === "checked_in") return "seat-checked-in";
  return "seat-reserved";
}

function SeatTile({ table, label, guestsByAssignment, onSeatClick, onUnassign, testidPrefix = "seat" }) {
  const g = guestsByAssignment.get(`${table.id}::${label}`);
  return (
    <div className="relative group">
      <button
        onClick={() => g
          ? onUnassign(g)
          : onSeatClick({ tableId: table.id, tableName: table.name, seatLabel: label })}
        className={`seat-base ${seatStateClass(g)}`}
        title={g ? `${g.name} (click to unassign)` : `Seat ${label}`}
        data-testid={`${testidPrefix}-${table.id}-${label}`}>
        {label.length > 3 ? label.slice(0, 3) : label}
      </button>
      {g && (
        <div className="absolute z-10 left-1/2 -translate-x-1/2 bottom-full mb-1 hidden group-hover:block bg-zinc-950 text-white text-xs px-2 py-1 whitespace-nowrap">
          {g.name}
        </div>
      )}
    </div>
  );
}

function GridView({ tables, guestsByAssignment, onSeatClick, onUnassign, onDeleteTable, canDeleteTable }) {
  return (
    <div className="space-y-6">
      <Legend />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {tables.map((t) => {
          const seats = Array.from({ length: t.capacity }, (_, i) => `S${i + 1}`);
          return (
            <div key={t.id} className="card-flat p-6" data-testid={`table-card-${t.id}`}>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-heading text-lg font-bold">{t.name}</h3>
                  <div className="text-xs uppercase tracking-widest text-zinc-500">Capacity {t.capacity}</div>
                </div>
                <button onClick={() => onDeleteTable(t)} className="text-zinc-400 hover:text-red-600"
                  data-testid={`delete-table-${t.id}`}
                  style={{ display: canDeleteTable ? undefined : "none" }}>
                  <Trash size={16} weight="bold" />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {seats.map((label) => (
                  <SeatTile key={label} table={t} label={label}
                    guestsByAssignment={guestsByAssignment}
                    onSeatClick={onSeatClick} onUnassign={onUnassign} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function RoundView({ tables, guestsByAssignment, onSeatClick, onUnassign, onDeleteTable, canDeleteTable }) {
  return (
    <div className="space-y-6">
      <Legend />
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {tables.map((t) => {
          const seats = Array.from({ length: t.capacity }, (_, i) => i + 1);
          const radius = Math.max(80, 40 + t.capacity * 6);
          return (
            <div key={t.id} className="card-flat p-6 flex flex-col items-center" data-testid={`table-round-${t.id}`}>
              <div className="w-full flex justify-between items-start">
                <div>
                  <h3 className="font-heading text-lg font-bold">{t.name}</h3>
                  <div className="text-xs uppercase tracking-widest text-zinc-500">{t.capacity} seats</div>
                </div>
                <button onClick={() => onDeleteTable(t)} className="text-zinc-400 hover:text-red-600"
                  style={{ display: canDeleteTable ? undefined : "none" }}>
                  <Trash size={16} weight="bold" />
                </button>
              </div>
              <div className="relative my-6" style={{ width: radius * 2 + 60, height: radius * 2 + 60 }}>
                <div className="absolute inset-6 border-2 border-zinc-900 rounded-full bg-zinc-50 flex items-center justify-center">
                  <span className="font-heading font-bold text-zinc-700">{t.name}</span>
                </div>
                {seats.map((n) => {
                  const angle = (2 * Math.PI * (n - 1)) / t.capacity - Math.PI / 2;
                  const label = `S${n}`;
                  const g = guestsByAssignment.get(`${t.id}::${label}`);
                  const cx = radius + 30 + Math.cos(angle) * radius - 24;
                  const cy = radius + 30 + Math.sin(angle) * radius - 24;
                  return (
                    <button
                      key={n}
                      onClick={() => g
                        ? onUnassign(g)
                        : onSeatClick({ tableId: t.id, tableName: t.name, seatLabel: label })}
                      style={{ left: cx, top: cy, position: "absolute" }}
                      className={`seat-base ${seatStateClass(g)}`}
                      title={g ? g.name : `Seat ${label}`}
                      data-testid={`round-seat-${t.id}-${label}`}>
                      {n}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ListView({ tables, guests, onUnassign }) {
  const tableMap = Object.fromEntries(tables.map((t) => [t.id, t]));
  const assigned = guests.filter((g) => g.table_id && tableMap[g.table_id])
    .sort((a, b) => (tableMap[a.table_id]?.name || "").localeCompare(tableMap[b.table_id]?.name || ""));
  const unassigned = guests.filter((g) => !g.table_id);

  return (
    <div className="space-y-8">
      <Legend />
      <div className="border border-zinc-200">
        <div className="bg-zinc-50 border-b border-zinc-900 px-4 py-3 font-heading font-bold uppercase tracking-wider text-sm">
          Assigned ({assigned.length})
        </div>
        {assigned.length === 0 ? (
          <div className="p-6 text-sm text-zinc-500">No guests assigned yet.</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b-2 border-zinc-900 bg-zinc-50">
                <th className="text-left px-4 py-2 text-xs uppercase tracking-wider">Guest</th>
                <th className="text-left px-4 py-2 text-xs uppercase tracking-wider">Table</th>
                <th className="text-left px-4 py-2 text-xs uppercase tracking-wider">Seat</th>
                <th className="text-left px-4 py-2 text-xs uppercase tracking-wider">Status</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {assigned.map((g) => (
                <tr key={g.id} className="border-b border-zinc-100 hover:bg-zinc-50" data-testid={`list-row-${g.id}`}>
                  <td className="px-4 py-2 font-medium">
                    {g.name}
                    {g.partner_name !== null && g.partner_name !== undefined && (
                      <span className="ml-2 text-[10px] uppercase tracking-widest border border-purple-400 text-purple-700 bg-purple-50 px-1.5 py-0.5">
                        +1
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2">{tableMap[g.table_id]?.name || "—"}</td>
                  <td className="px-4 py-2">{g.seat_label || "—"}</td>
                  <td className="px-4 py-2"><StatusBadge status={g.status} /></td>
                  <td className="px-4 py-2 text-right">
                    <button onClick={() => onUnassign(g)}
                      className="text-xs uppercase tracking-wider font-bold text-zinc-600 hover:text-red-600">
                      Unassign
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="border border-zinc-200">
        <div className="bg-zinc-50 border-b border-zinc-900 px-4 py-3 font-heading font-bold uppercase tracking-wider text-sm">
          Unassigned ({unassigned.length})
        </div>
        {unassigned.length === 0 ? (
          <div className="p-6 text-sm text-zinc-500">Everyone has a seat.</div>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {unassigned.map((g) => (
              <li key={g.id} className="px-4 py-3 text-sm flex items-center justify-between">
                <div>
                  <div className="font-medium">{g.name}</div>
                  <div className="text-xs text-zinc-500">{g.contact || "—"}</div>
                </div>
                <StatusBadge status={g.status} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function OpenSectionsView({ sections, guestsByAssignment, guestsByTable, onSeatClick, onUnassign, onDeleteTable, canDelete, onTagGuestToZone }) {
  return (
    <div className="space-y-6">
      <Legend />
      <div className="space-y-6">
        {sections.map((s) => (
          <div key={s.id} className="card-flat p-6" data-testid={`section-card-${s.id}`}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-heading text-lg font-bold flex items-center gap-2">
                  {s.type === TYPE_ROW ? <FilmStrip size={18} weight="bold" /> : <Tag size={18} weight="bold" />}
                  {s.name}
                </h3>
                <div className="text-xs uppercase tracking-widest text-zinc-500">
                  {s.type === TYPE_ROW ? `Theater · ${s.rows} rows × ${s.capacity} seats` : `Open Zone · ${(guestsByTable.get(s.id) || []).length}/${s.capacity}`}
                </div>
              </div>
              <button onClick={() => onDeleteTable(s)} className="text-zinc-400 hover:text-red-600"
                style={{ display: canDelete ? undefined : "none" }}
                data-testid={`delete-section-${s.id}`}>
                <Trash size={16} weight="bold" />
              </button>
            </div>

            {s.type === TYPE_ROW ? (
              <TheaterGrid section={s} guestsByAssignment={guestsByAssignment}
                onSeatClick={onSeatClick} onUnassign={onUnassign} />
            ) : (
              <OpenZoneList section={s} guests={guestsByTable.get(s.id) || []}
                onUnassign={onUnassign}
                onTagGuest={() => onTagGuestToZone(s.id)} />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function TheaterGrid({ section, guestsByAssignment, onSeatClick, onUnassign }) {
  const rows = Math.max(1, section.rows || 1);
  const seatsPerRow = Math.max(1, section.capacity);
  const rowLabels = Array.from({ length: rows }, (_, i) => String.fromCharCode(65 + i));

  return (
    <div className="space-y-2 overflow-x-auto pb-2">
      {/* Stage indicator */}
      <div className="text-center text-[10px] uppercase tracking-[0.4em] text-zinc-500 border-b-2 border-zinc-900 py-2 mb-4">
        — Stage / Front —
      </div>
      {rowLabels.map((rl) => (
        <div key={rl} className="flex items-center gap-2">
          <span className="font-heading font-bold text-zinc-700 w-6 text-center">{rl}</span>
          <div className="flex gap-1.5">
            {Array.from({ length: seatsPerRow }, (_, i) => i + 1).map((n) => {
              const label = `${rl}${n}`;
              return (
                <SeatTile key={label} table={section} label={label}
                  guestsByAssignment={guestsByAssignment}
                  onSeatClick={onSeatClick} onUnassign={onUnassign}
                  testidPrefix="theater-seat" />
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function OpenZoneList({ section, guests, onUnassign, onTagGuest }) {
  const checkedIn = guests.filter((g) => g.status === "checked_in").length;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-0 border border-zinc-200">
        <div className="p-3 border-r border-zinc-200">
          <div className="text-xs uppercase tracking-widest text-zinc-500">Tagged</div>
          <div className="font-heading text-2xl font-bold">{guests.length}<span className="text-zinc-400 text-base"> / {section.capacity}</span></div>
        </div>
        <div className="p-3 border-r border-zinc-200">
          <div className="text-xs uppercase tracking-widest text-zinc-500">Checked-in</div>
          <div className="font-heading text-2xl font-bold text-emerald-700">{checkedIn}</div>
        </div>
        <div className="p-3 flex items-center justify-end">
          <button onClick={onTagGuest} className="btn-primary !py-1.5 !px-3 text-xs flex items-center gap-1"
            data-testid={`tag-guest-${section.id}`}>
            <Plus size={12} weight="bold" /> Tag Guest
          </button>
        </div>
      </div>
      {guests.length === 0 ? (
        <div className="border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500">
          No guests tagged to this zone yet.
        </div>
      ) : (
        <div className="border border-zinc-200 divide-y divide-zinc-100">
          {guests.map((g) => (
            <div key={g.id} className="flex items-center justify-between px-4 py-2 hover:bg-zinc-50"
              data-testid={`zone-guest-${g.id}`}>
              <div className="flex items-center gap-2">
                <span className="font-medium text-sm">{g.name}</span>
                {g.partner_name !== null && g.partner_name !== undefined && (
                  <span className="text-[10px] uppercase tracking-widest border border-purple-400 text-purple-700 bg-purple-50 px-1.5 py-0.5">+1</span>
                )}
                <StatusBadge status={g.status} />
              </div>
              <button onClick={() => onUnassign(g)}
                className="text-xs uppercase tracking-wider font-bold text-zinc-600 hover:text-red-600">
                Untag
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }) {
  const cls = status === "checked_in" ? "badge-checked-in"
    : status === "confirmed" ? "badge-confirmed"
    : status === "absent" ? "badge-absent"
    : "badge-invited";
  const label = status?.replace("_", "-") || "invited";
  return <span className={cls}>{label}</span>;
}

function Legend() {
  return (
    <div className="flex gap-4 text-xs uppercase tracking-widest text-zinc-600">
      <div className="flex items-center gap-2"><span className="seat-base seat-available !w-5 !h-5 !text-[10px]">·</span> Available</div>
      <div className="flex items-center gap-2"><span className="seat-base seat-reserved !w-5 !h-5 !text-[10px]">·</span> Reserved</div>
      <div className="flex items-center gap-2"><span className="seat-base seat-checked-in !w-5 !h-5 !text-[10px]">·</span> Checked-in</div>
    </div>
  );
}
