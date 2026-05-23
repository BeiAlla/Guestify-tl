// Font choices for event welcome hero — these CSS font names must match what's loaded in public/index.html.
export const EVENT_FONTS = [
  { key: "default", label: "Default · Modern", family: '"Inter", system-ui, sans-serif' },
  { key: "playfair", label: "Playfair · Classic", family: '"Playfair Display", Georgia, serif' },
  { key: "cormorant", label: "Cormorant · Elegant", family: '"Cormorant Garamond", Georgia, serif' },
  { key: "great_vibes", label: "Great Vibes · Script", family: '"Great Vibes", cursive' },
  { key: "dancing", label: "Dancing Script · Romantic", family: '"Dancing Script", cursive' },
  { key: "bebas", label: "Bebas Neue · Bold", family: '"Bebas Neue", Impact, sans-serif' },
];

export function fontFamilyFor(key) {
  return (EVENT_FONTS.find((f) => f.key === key) || EVENT_FONTS[0]).family;
}
