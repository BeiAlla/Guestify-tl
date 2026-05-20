// Plan tier utilities — keep in sync with backend PLAN_TIERS
export const PLAN_TIERS = { standard: 1, premium: 2, luxury: 3 };

export const PLANS = [
  {
    key: "standard",
    name: "Standard",
    tagline: "Essentials",
    price: "Starter",
    accent: "border-zinc-900 bg-white text-zinc-900",
    features: [
      "Guest registry (manual add/edit)",
      "Generate QR code per guest",
      "QR code scanner & check-in",
      "Bluetooth ticket printing",
    ],
    excluded: ["Seat & floor plan", "Import / bulk export", "Live board", "Team members"],
  },
  {
    key: "premium",
    name: "Premium",
    tagline: "+ Seating",
    price: "Most popular",
    accent: "border-amber-500 bg-amber-50 text-amber-950",
    features: [
      "Everything in Standard",
      "Tables & open zone management",
      "Theater rows & seat assignment",
      "Drag-and-drop floor plan",
    ],
    excluded: ["Import / bulk export", "Live board", "Team members", "Attendance PDF"],
  },
  {
    key: "luxury",
    name: "Luxury",
    tagline: "Full access",
    price: "Pro venue",
    accent: "border-zinc-950 bg-zinc-950 text-white",
    features: [
      "Everything in Premium",
      "CSV / Excel guest import",
      "Bulk QR exports (PDF, ZIP, WhatsApp)",
      "Attendance PDF (hadir / tidak hadir)",
      "Public Live Board for TV display",
      "Team members per event",
    ],
    excluded: [],
  },
];

export function planAtLeast(plan, required) {
  return (PLAN_TIERS[plan] || 0) >= (PLAN_TIERS[required] || 0);
}

export function planName(plan) {
  if (!plan) return "Not set";
  return PLANS.find((p) => p.key === plan)?.name || plan;
}
