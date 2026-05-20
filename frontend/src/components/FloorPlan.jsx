import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { Trash, ArrowsOutCardinal, FloppyDisk } from "@phosphor-icons/react";

// Canvas in CSS units; tables snap to integer x,y
const CANVAS_W = 900;
const CANVAS_H = 600;
const GRID = 20;

function tableSize(t) {
  const cap = t.capacity || 8;
  const size = Math.max(60, Math.min(120, 50 + cap * 5));
  return { w: size, h: size };
}

function defaultPosition(index) {
  const cols = 4;
  return {
    x: 60 + (index % cols) * 180,
    y: 60 + Math.floor(index / cols) * 160,
  };
}

export default function FloorPlan({ eventId, tables, guestsByTable, canEdit, onDeleteTable, onSeatClick }) {
  // Local positions (drag state)
  const [positions, setPositions] = useState({});
  const [dirty, setDirty] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const dragRef = useRef(null);

  // Init positions from props
  useEffect(() => {
    const next = {};
    (tables || []).forEach((t, i) => {
      if (!t) return;
      if (t.position_x != null && t.position_y != null) {
        next[t.id] = { x: t.position_x, y: t.position_y };
      } else if (positions[t.id]) {
        next[t.id] = positions[t.id];
      } else {
        next[t.id] = defaultPosition(i);
      }
    });
    setPositions(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [(tables || []).filter(Boolean).map((t) => t.id).join(",")]);

  const onPointerDown = (e, t) => {
    if (!canEdit) return;
    e.preventDefault();
    const target = e.currentTarget;
    const rect = target.parentElement.getBoundingClientRect();
    const pos = positions[t.id] || { x: 0, y: 0 };
    dragRef.current = {
      id: t.id,
      offsetX: e.clientX - rect.left - pos.x,
      offsetY: e.clientY - rect.top - pos.y,
      rect,
    };
    target.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e) => {
    if (!dragRef.current) return;
    const { id, offsetX, offsetY, rect } = dragRef.current;
    let x = e.clientX - rect.left - offsetX;
    let y = e.clientY - rect.top - offsetY;
    // Snap to grid
    x = Math.round(x / GRID) * GRID;
    y = Math.round(y / GRID) * GRID;
    // Clamp
    x = Math.max(0, Math.min(CANVAS_W - 60, x));
    y = Math.max(0, Math.min(CANVAS_H - 60, y));
    setPositions((p) => ({ ...p, [id]: { x, y } }));
  };

  const onPointerUp = (e) => {
    if (!dragRef.current) return;
    const id = dragRef.current.id;
    dragRef.current = null;
    setDirty((d) => {
      const next = new Set(d);
      next.add(id);
      return next;
    });
  };

  const saveAll = async () => {
    if (dirty.size === 0) return;
    setSaving(true);
    try {
      await Promise.all(Array.from(dirty).map(async (tid) => {
        const p = positions[tid];
        if (!p) return;
        await api.put(`/events/${eventId}/tables/${tid}/position`, {
          position_x: p.x, position_y: p.y,
        });
      }));
      setDirty(new Set());
    } finally {
      setSaving(false);
    }
  };

  const autoArrange = () => {
    if (!canEdit) return;
    const next = {};
    const newDirty = new Set(dirty);
    tables.forEach((t, i) => {
      const p = defaultPosition(i);
      next[t.id] = p;
      newDirty.add(t.id);
    });
    setPositions(next);
    setDirty(newDirty);
  };

  return (
    <div className="space-y-4" data-testid="floor-plan">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="text-xs uppercase tracking-widest text-zinc-600 flex items-center gap-2">
          <ArrowsOutCardinal size={14} weight="bold" />
          {canEdit ? "Drag tables to arrange your venue floor plan" : "Floor plan layout (view only)"}
        </div>
        <div className="flex items-center gap-2">
          {canEdit && (
            <button onClick={autoArrange} className="btn-secondary !py-1.5 !px-3 text-xs"
              data-testid="auto-arrange-button">
              Auto Arrange
            </button>
          )}
          {canEdit && (
            <button onClick={saveAll} disabled={dirty.size === 0 || saving}
              className="btn-primary !py-1.5 !px-3 text-xs flex items-center gap-1 disabled:opacity-40"
              data-testid="save-floor-button">
              <FloppyDisk size={14} weight="bold" />
              {saving ? "Saving…" : dirty.size > 0 ? `Save (${dirty.size})` : "Saved"}
            </button>
          )}
        </div>
      </div>

      <div
        className="relative border-2 border-zinc-900 bg-zinc-50 overflow-auto"
        style={{
          width: "100%",
          height: CANVAS_H,
          backgroundImage: "linear-gradient(#0000000d 1px,transparent 1px),linear-gradient(90deg,#0000000d 1px,transparent 1px)",
          backgroundSize: `${GRID}px ${GRID}px`,
        }}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        data-testid="floor-canvas">

        {/* Stage area indicator at top */}
        <div className="absolute top-0 left-0 right-0 h-8 bg-zinc-200 border-b border-zinc-300 flex items-center justify-center text-[10px] uppercase tracking-[0.4em] text-zinc-500 font-bold pointer-events-none">
          — Stage / Front of Room —
        </div>

        {tables.map((t) => {
          const pos = positions[t.id] || { x: 60, y: 60 };
          const { w, h } = tableSize(t);
          const guestsHere = (guestsByTable.get(t.id) || []);
          const checkedIn = guestsHere.filter((g) => g.status === "checked_in").length;
          const isDirty = dirty.has(t.id);
          return (
            <div
              key={t.id}
              onPointerDown={(e) => onPointerDown(e, t)}
              className={`absolute select-none ${canEdit ? "cursor-move" : ""} ${
                isDirty ? "ring-2 ring-yellow-400" : ""
              }`}
              style={{
                left: pos.x,
                top: pos.y,
                width: w,
                height: h,
                touchAction: "none",
              }}
              data-testid={`floor-table-${t.id}`}
              title={`${t.name} · capacity ${t.capacity}`}
            >
              <div className="w-full h-full bg-white border-2 border-zinc-950 flex flex-col items-center justify-center text-center px-1 hover:shadow-[3px_3px_0_0_#18181b] transition-shadow">
                <div className="font-heading font-bold text-sm leading-tight truncate w-full">
                  {t.name}
                </div>
                <div className="text-[10px] uppercase tracking-widest text-zinc-500 mt-0.5">
                  {checkedIn}/{guestsHere.length || 0} · cap {t.capacity}
                </div>
                {checkedIn > 0 && (
                  <div className="w-full mt-1 h-1 bg-zinc-100">
                    <div className="h-full bg-emerald-500"
                      style={{ width: `${Math.min(100, (checkedIn / t.capacity) * 100)}%` }} />
                  </div>
                )}
              </div>
              {canEdit && (
                <button
                  onPointerDown={(e) => { e.stopPropagation(); }}
                  onClick={(e) => { e.stopPropagation(); onDeleteTable(t); }}
                  className="absolute -top-2 -right-2 w-5 h-5 bg-white border border-zinc-300 hover:bg-red-50 hover:border-red-500 hover:text-red-600 text-zinc-500 flex items-center justify-center"
                  title="Delete table"
                  data-testid={`floor-delete-${t.id}`}>
                  <Trash size={10} weight="bold" />
                </button>
              )}
            </div>
          );
        })}

        {tables.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="text-zinc-500 text-sm">No tables yet — add a table section to start arranging.</div>
          </div>
        )}
      </div>

      <div className="text-xs text-zinc-500">
        Tip: drag tables to plan your room layout. Positions snap to a 20px grid and are shared with all viewers when saved.
      </div>
    </div>
  );
}
