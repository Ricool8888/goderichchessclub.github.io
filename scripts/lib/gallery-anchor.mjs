// Stable anchor id shared by the gallery sections, the "View photos" links on
// tournament cards and the About page timeline. The section id in
// assets/gallery.json is already unique and stable, so the anchor is built
// from it; a title fallback keeps the helper safe if a section has no id.
export function galleryAnchorId(section) {
  const s = section || {};
  const raw = s.id ? String(s.id) : s.title || "section";
  const safe = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return "gallery-" + (safe || "section");
}

export function normalizeGalleryTitle(title) {
  return String(title || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

// A tournament and a gallery section belong together when they share a title,
// e.g. "Goderich Gambit" in assets/tournaments.json and assets/gallery.json.
export function findGallerySection(gallery, title) {
  const wanted = normalizeGalleryTitle(title);
  if (!wanted || !Array.isArray(gallery)) return null;
  for (const section of gallery) {
    if (section && normalizeGalleryTitle(section.title) === wanted) return section;
  }
  return null;
}

// The same title match in reverse: the tournament a gallery section belongs
// to, so the gallery can link back to the tournament card and its results.
export function findTournamentForGallerySection(tournaments, section) {
  const wanted = normalizeGalleryTitle(section && section.title);
  if (!wanted || !Array.isArray(tournaments)) return null;
  for (const tournament of tournaments) {
    if (tournament && normalizeGalleryTitle(tournament.title) === wanted) return tournament;
  }
  return null;
}
