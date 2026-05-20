import { useState } from "react";
import { api, formatApiErrorDetail } from "../lib/api";
import { PLANS } from "../lib/plans";
import { Check, X as XIcon, Sparkle, Star, Crown } from "@phosphor-icons/react";

const ICONS = { standard: Sparkle, premium: Star, luxury: Crown };

export default function PlanSelectionModal({ event, onChosen, onClose, allowClose = true }) {
  const [selected, setSelected] = useState(event?.plan || null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const choose = async () => {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      const { data } = await api.put(`/events/${event.id}/plan`, { plan: selected });
      onChosen(data);
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail) || e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onClick={allowClose ? onClose : undefined}
      data-testid="plan-selection-modal">
      <div
        className="bg-white w-full max-w-5xl border-2 border-zinc-950 my-8"
        onClick={(e) => e.stopPropagation()}>
        <div className="px-7 py-5 border-b-2 border-zinc-950 flex items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-[0.4em] text-zinc-500">Choose a plan</div>
            <h2 className="font-heading font-bold text-2xl mt-1">{event?.name || "Event"}</h2>
            {!allowClose && (
              <p className="text-sm text-zinc-600 mt-1">
                Select a plan to unlock features for this event. You can upgrade later.
              </p>
            )}
          </div>
          {allowClose && (
            <button onClick={onClose} className="p-2 hover:bg-zinc-100" data-testid="plan-modal-close">
              <XIcon size={20} weight="bold" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-0 border-b-2 border-zinc-950">
          {PLANS.map((p) => {
            const Icon = ICONS[p.key];
            const isSelected = selected === p.key;
            const isCurrent = event?.plan === p.key;
            return (
              <button
                type="button"
                onClick={() => setSelected(p.key)}
                key={p.key}
                className={`text-left p-7 border-r-2 border-zinc-950 last:border-r-0 transition-all relative ${
                  isSelected ? "bg-zinc-50 ring-4 ring-inset ring-zinc-900" : "bg-white hover:bg-zinc-50"
                }`}
                data-testid={`plan-card-${p.key}`}>
                {isCurrent && (
                  <span className="absolute top-2 right-2 text-[9px] uppercase tracking-widest bg-emerald-100 text-emerald-800 px-2 py-0.5 border border-emerald-300">
                    Current
                  </span>
                )}
                <div className={`inline-flex items-center justify-center w-12 h-12 border-2 ${p.accent} mb-4`}>
                  <Icon size={24} weight="bold" />
                </div>
                <div className="text-xs uppercase tracking-widest text-zinc-500">{p.tagline}</div>
                <div className="font-heading font-bold text-3xl mt-1">{p.name}</div>
                <div className="text-[10px] uppercase tracking-[0.3em] text-zinc-400 mt-1">{p.price}</div>
                <ul className="mt-5 space-y-2">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm">
                      <Check size={14} weight="bold" className="text-emerald-600 mt-1 flex-shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                  {p.excluded.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm text-zinc-400">
                      <XIcon size={14} weight="bold" className="mt-1 flex-shrink-0" />
                      <span className="line-through">{f}</span>
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>

        <div className="px-7 py-5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-zinc-500">
            {selected ? (
              <>You picked <b className="text-zinc-900">{PLANS.find((p) => p.key === selected)?.name}</b>.</>
            ) : (
              <>Select a plan above to continue.</>
            )}
          </div>
          {error && (
            <div className="text-sm text-red-600 border border-red-200 bg-red-50 px-3 py-1.5">{error}</div>
          )}
          <div className="flex items-center gap-2 ml-auto">
            {allowClose && (
              <button
                onClick={onClose}
                className="btn-secondary"
                data-testid="plan-cancel-button">
                Cancel
              </button>
            )}
            <button
              onClick={choose}
              disabled={!selected || busy || selected === event?.plan}
              className="btn-primary disabled:opacity-40"
              data-testid="plan-confirm-button">
              {busy ? "Applying…" : selected === event?.plan ? "Already active" : "Apply plan"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
