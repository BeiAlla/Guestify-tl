import { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import Layout from "../components/Layout";
import { api, formatApiErrorDetail } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { ArrowLeft, Plus, Trash, Armchair, GridFour, Table, List, X } from "@phosphor-icons/react";

export default function SeatsDashboard() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const [event, setEvent] = useState(null);
  const [tables, setTables] = useState([]);
  const [guests, setGuests] = useState([]);
  const [view, setView] = useState("grid"); // grid | tables | list
  const [error, setError] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [tableName, setTableName] = useState("");
  const [tableCap, setTableCap] = useState(8);
  const [assignFor, setAssignFor] = useState(null); // {tableId, seatLabel}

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

  const guestsByAssignment = useMemo(() => {
    const map = new Map();
    for (const g of guests) {
      if (g.table_id && g.seat_label) {
        map.set(`${g.table_id}::${g.seat_label}`, g);
      }
    }
    return map;
  }, [guests]);

  const unassignedGuests = guests.filter((g) => !g.table_id);

  const createTable = async (e) => {
    e.preventDefault();
    if (!tableName.trim()) return;
    try {
      await api.post(`/events/${id}/tables`, { name: tableName, capacity: Number(tableCap) || 8 });
      setTableName(""); setTableCap(8); setAddOpen(false);
      load();
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const removeTable = async (t) => {
    if (!window.confirm(`Delete table "${t.name}"?`)) return;
    await api.delete(`/events/${id}/tables/${t.id}`);
    load();
  };

  const assignGuest = async (guestId) => {
    if (!assignFor) return;
    await api.put(`/events/${id}/guests/${guestId}`, {
      table_id: assignFor.tableId, seat_label: assignFor.seatLabel,
    });
    setAssignFor(null);
    load();
  };

  const unassign = async (g) => {
    await api.put(`/events/${id}/guests/${g.id}`, { table_id: null, seat_label: null });
    load();
  };

  return (
    <Layout>
      <div className="max-w-7xl mx-auto px-6 py-10">
        <Link to={`/events/${id}`} className="text-xs uppercase tracking-widest text-zinc-600 hover:text-zinc-950 inline-flex items-center gap-1 mb-6"
          data-testid="back-to-event">
          <ArrowLeft size={14} weight="bold" /> Back to Event
        </Link>

        <div className="flex items-end justify-between flex-wrap gap-6 mb-8">
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-zinc-500 mb-2">Page 2 · Seat Dashboard</div>
            <h1 className="font-heading text-4xl md:text-5xl font-bold tracking-tight text-zinc-950">
              {event?.name ?? "Loading…"}
            </h1>
            <p className="text-zinc-600 mt-2">{tables.length} tables · {guests.length} guests · {guestsByAssignment.size} assigned</p>
          </div>
          <div className="flex gap-3">
            <ViewToggle view={view} setView={setView} />
            {isAdmin && (
              <button onClick={() => setAddOpen(true)} className="btn-primary flex items-center gap-2"
                data-testid="add-table-button">
                <Plus size={16} weight="bold" /> Add Table
              </button>
            )}
          </div>
        </div>

        {error && <div className="border border-red-500 bg-red-50 text-red-700 px-4 py-3 text-sm mb-6">{error}</div>}

        {tables.length === 0 ? (
          <div className="border border-dashed border-zinc-300 p-16 text-center" data-testid="seats-empty">
            <Armchair size={48} className="mx-auto text-zinc-400" weight="thin" />
            <h3 className="font-heading text-xl font-semibold mt-4">No tables yet</h3>
            <p className="text-zinc-600 text-sm mt-1">
              {isAdmin
                ? "Create tables to start assigning guests to seats."
                : "Ask an admin to add tables for this event."}
            </p>
          </div>
        ) : view === "grid" ? (
          <GridView tables={tables} guestsByAssignment={guestsByAssignment} onSeatClick={setAssignFor} onUnassign={unassign} onDeleteTable={removeTable} canDeleteTable={isAdmin} />
        ) : view === "tables" ? (
          <TablesView tables={tables} guestsByAssignment={guestsByAssignment} onSeatClick={setAssignFor} onUnassign={unassign} onDeleteTable={removeTable} canDeleteTable={isAdmin} />
        ) : (
          <ListView tables={tables} guests={guests} onUnassign={unassign} />
        )}
      </div>

      {addOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setAddOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={createTable}
            className="bg-white max-w-sm w-full border border-zinc-900 p-6 space-y-4" data-testid="add-table-modal">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-xl font-bold">Add Table</h3>
              <button type="button" onClick={() => setAddOpen(false)}><X size={18} weight="bold" /></button>
            </div>
            <div>
              <label className="label-flat">Table Name</label>
              <input className="input-flat" required value={tableName}
                onChange={(e) => setTableName(e.target.value)}
                placeholder="VIP 1" data-testid="table-name-input" />
            </div>
            <div>
              <label className="label-flat">Capacity</label>
              <input className="input-flat" type="number" min={1} max={50} value={tableCap}
                onChange={(e) => setTableCap(e.target.value)}
                data-testid="table-capacity-input" />
            </div>
            <button type="submit" className="btn-primary w-full" data-testid="submit-add-table">Create</button>
          </form>
        </div>
      )}

      {assignFor && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setAssignFor(null)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white max-w-md w-full border border-zinc-900 p-6 space-y-4 max-h-[80vh] flex flex-col" data-testid="assign-modal">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-widest text-zinc-500">Assign to seat</div>
                <h3 className="font-heading text-lg font-bold">{assignFor.tableName} · Seat {assignFor.seatLabel}</h3>
              </div>
              <button onClick={() => setAssignFor(null)}><X size={18} weight="bold" /></button>
            </div>
            <div className="overflow-y-auto border border-zinc-200">
              {unassignedGuests.length === 0 ? (
                <div className="p-4 text-sm text-zinc-500">All guests are assigned. Unassign someone first.</div>
              ) : (
                unassignedGuests.map((g) => (
                  <button key={g.id} onClick={() => assignGuest(g.id)}
                    className="w-full text-left p-3 border-b border-zinc-100 hover:bg-zinc-50 flex items-center justify-between"
                    data-testid={`assign-guest-${g.id}`}>
                    <div>
                      <div className="font-medium">{g.name}</div>
                      <div className="text-xs text-zinc-500">{g.contact || "—"}</div>
                    </div>
                    <span className="text-xs uppercase tracking-widest text-zinc-500">Assign →</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}

function ViewToggle({ view, setView }) {
  const items = [
    { key: "grid", label: "Grid", Icon: GridFour },
    { key: "tables", label: "Tables", Icon: Table },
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

function SeatGrid({ table, guestsByAssignment, onSeatClick, onUnassign }) {
  const seats = Array.from({ length: table.capacity }, (_, i) => i + 1);
  return (
    <div className="flex flex-wrap gap-2">
      {seats.map((n) => {
        const label = `S${n}`;
        const g = guestsByAssignment.get(`${table.id}::${label}`);
        return (
          <div key={n} className="relative group">
            <button
              onClick={() => g
                ? onUnassign(g)
                : onSeatClick({ tableId: table.id, tableName: table.name, seatLabel: label })}
              className={`seat-base ${seatStateClass(g)}`}
              title={g ? `${g.name} (click to unassign)` : `Seat ${label}`}
              data-testid={`seat-${table.id}-${label}`}>
              {n}
            </button>
            {g && (
              <div className="absolute z-10 left-1/2 -translate-x-1/2 bottom-full mb-1 hidden group-hover:block bg-zinc-950 text-white text-xs px-2 py-1 whitespace-nowrap">
                {g.name}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function GridView({ tables, guestsByAssignment, onSeatClick, onUnassign, onDeleteTable, canDeleteTable }) {
  return (
    <div className="space-y-6">
      <Legend />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {tables.map((t) => (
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
            <SeatGrid table={t} guestsByAssignment={guestsByAssignment} onSeatClick={onSeatClick} onUnassign={onUnassign} />
          </div>
        ))}
      </div>
    </div>
  );
}

function TablesView({ tables, guestsByAssignment, onSeatClick, onUnassign, onDeleteTable, canDeleteTable }) {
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
  const assigned = guests.filter((g) => g.table_id).sort((a, b) =>
    (tableMap[a.table_id]?.name || "").localeCompare(tableMap[b.table_id]?.name || "")
  );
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
                  <td className="px-4 py-2 font-medium">{g.name}</td>
                  <td className="px-4 py-2">{tableMap[g.table_id]?.name || "—"}</td>
                  <td className="px-4 py-2">{g.seat_label}</td>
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
