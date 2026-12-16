// The website's own icons (Material Symbols), for previews of what it shows.
// The font is the website's copy, so an icon it doesn't have shows nothing new here.

const files = import.meta.glob<string>("../../../../public/fonts/material-symbols-rounded-*.woff2", { query: "?url", import: "default", eager: true });
const url = Object.values(files)[0];
if (url) {
  const face = new FontFace("Material Symbols Rounded", `url(${url})`, { weight: "100 700" });
  document.fonts.add(face);
  void face.load().catch(() => undefined);
}

export const Symbol = ({ name, size, className = "" }: { name: string; size?: number; className?: string }) => (
  <span className={`material-symbols-rounded ${className}`} aria-hidden="true" style={size ? { fontSize: size, width: size, height: size, overflow: "hidden" } : undefined}>{name}</span>
);
