// Stable anchor id shared by the tournament cards, the site search index and
// the browser script that opens a linked card. The JSON id is already unique
// and stable, so the anchor is built from it; a title/date fallback keeps the
// helper safe if a future entry has no id.
export function tournamentAnchorId(tournament) {
  const t = tournament || {};
  const raw = t.id
    ? String(t.id)
    : `${t.date || "event"}-${t.title || ""}`;
  const safe = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return "tournament-" + (safe || "item");
}
