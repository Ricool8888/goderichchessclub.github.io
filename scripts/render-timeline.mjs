#!/usr/bin/env node
/**
 * Writes the Club History timeline into about.html from the two milestones
 * kept in this script and every tournament in assets/tournaments.json. Each
 * tournament's photos come from the gallery section with the same title in
 * assets/gallery.json.
 *
 * The timeline cards and the detail window content are both in about.html,
 * so the dates and milestones are readable without JavaScript;
 * assets/timeline.js opens the full-screen detail window when a date or card
 * is clicked.
 *
 * Run from the repository root:
 *
 *   node scripts/render-timeline.mjs           rewrite the timeline
 *   node scripts/render-timeline.mjs --check   fail if it is out of date
 *
 * The deploy workflow runs it, and the validate workflow runs --check, so a
 * new tournament or gallery section cannot leave the timeline behind.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { tournamentAnchorId } from "./lib/tournament-anchor.mjs";
import { findGallerySection, galleryAnchorId } from "./lib/gallery-anchor.mjs";

const PAGE = "about.html";
const TOURNAMENTS_FILE = "assets/tournaments.json";
const GALLERY_FILE = "assets/gallery.json";
const START = "<!-- timeline:start - generated from milestones and assets/tournaments.json by scripts/render-timeline.mjs -->";
const END = "<!-- timeline:end -->";
const checkOnly = process.argv.includes("--check");

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// Fixed club milestones. Add a new one here with an ISO date, a one-line
// summary for the card and the paragraphs shown in the detail window.
const MILESTONES = [
  {
    id: "established",
    date: "2026-01-20",
    title: "Goderich Chess Club is established",
    tag: "Milestone",
    tagClass: "is-milestone",
    summary: "A free, all-ages community chess club opens in Goderich.",
    details: [
      "Goderich Chess Club was founded on January 20, 2026 by Riley, a FIDE Arbiter and the club's President.",
      "The club meets at Goderich Branch, Huron County Library, 52 Montreal St, Goderich. Admission and membership is free, and players of all skill levels are welcome, even those who have never played.",
    ],
    meta: [
      ["Founded", "January 20, 2026"],
      ["Founder", "Riley, FIDE Arbiter & Club President"],
      ["Weekly meeting", "Tuesdays, 6-8 pm at Goderich Library"],
    ],
  },
  {
    id: "website-launch",
    date: "2026-07-01",
    title: "Club website launches",
    tag: "Milestone",
    tagClass: "is-milestone",
    summary: "goderichchessclub.com goes live with club news, events and tournament details.",
    details: [
      "On July 1, 2026, Goderich Chess Club launched its website, goderichchessclub.com.",
      "The site shares meeting times, the events calendar, tournament listings, the photo gallery and club news in one place.",
    ],
    meta: [
      ["Launched", "July 1, 2026"],
      ["Website", "goderichchessclub.com"],
    ],
  },
  {
    id: "first-sponsor-partnership",
    date: "2026-07-20",
    title: "First sponsor partnership",
    tag: "Milestone",
    tagClass: "is-milestone",
    summary: "The club welcomes its first sponsor partner to help keep chess free.",
    details: [
      "On July 20, 2026, the club formed its first sponsor partnership.",
      "Sponsors and community supporters help cover equipment, tournament prizes and hosting costs so admission stays free for everyone.",
    ],
    meta: [
      ["Partnership", "First sponsor"],
      ["Date", "July 20, 2026"],
    ],
  },
  {
    id: "legion-partnership",
    date: "2026-07-24",
    title: "Legion partnership: chess twice a week",
    tag: "Milestone",
    tagClass: "is-milestone",
    summary: "The club partners with the Goderich Legion and runs twice a week.",
    details: [
      "On July 24, 2026, the club partnered with the Goderich Legion so chess runs twice a week.",
      "Meetings run on Tuesdays, 6-8 pm, at Goderich Branch, Huron County Library, 52 Montreal St, and on Fridays, 6-9 pm, at Goderich Legion, 56 Kingston St, Goderich.",
    ],
    meta: [
      ["Partnership", "Goderich Legion"],
      ["Tuesdays", "6-8 pm at Goderich Library"],
      ["Fridays", "6-9 pm at Goderich Legion"],
    ],
  },
  {
    id: "incorporation",
    date: "2026-08-10",
    title: "Goderich Chess Club Inc. is incorporated",
    tag: "Milestone",
    tagClass: "is-milestone",
    summary: "The club incorporates in Ontario as Goderich Chess Club Inc.",
    details: [
      "On August 10, 2026, Goderich Chess Club Inc. was incorporated in Ontario, Canada.",
      "The club continues as a volunteer-run, free community chess club in Goderich.",
    ],
    meta: [
      ["Incorporated", "August 10, 2026"],
      ["Location", "Ontario, Canada"],
    ],
  },
  {
    id: "one-year-anniversary",
    date: "2027-01-20",
    title: "One-year anniversary",
    tag: "Anniversary",
    tagClass: "is-milestone",
    summary: "The club marks one year since it was established on January 20, 2026.",
    details: [
      "January 20, 2027 marks one year since the Goderich Chess Club was established on January 20, 2026.",
      "Thank you to every player, volunteer and supporter who helped the club grow in its first year.",
    ],
    meta: [
      ["Date", "January 20, 2027"],
      ["Established", "January 20, 2026"],
    ],
  },
];

const rawTournaments = JSON.parse(readFileSync(TOURNAMENTS_FILE, "utf8"));
const tournaments = Array.isArray(rawTournaments) ? rawTournaments : [];
const rawGallery = JSON.parse(readFileSync(GALLERY_FILE, "utf8"));
const gallery = Array.isArray(rawGallery) ? rawGallery : [];
const page = readFileSync(PAGE, "utf8");

// The JSON "status" field is only a fallback: the date decides, so a past
// tournament does not stay labelled Upcoming. assets/tournaments.js applies
// the same rule in the visitor's browser. A page built while a tournament was
// still upcoming is accepted by --check after its date has passed, the same
// way scripts/render-tournaments.mjs does it.
const TODAY = new Date().toISOString().slice(0, 10);
let statusMode = "date";

function statusOf(t) {
  if (statusMode === "declared") return t.status === "upcoming" ? "upcoming" : "completed";
  return (t.endDate || t.date) < TODAY ? "completed" : "upcoming";
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// The JSON uses **bold** inside tournament descriptions; everything else is
// plain text. Trailing spaces on a line are invisible on the page but show up
// as markup errors, so they are dropped here.
function richText(value) {
  const trimmed = String(value)
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/, ""))
    .join("\n");
  return escapeHtml(trimmed).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

function parts(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return { year, month, day };
}

function fullDate(iso) {
  const { year, month, day } = parts(iso);
  return `${MONTHS[month - 1]} ${day}, ${year}`;
}

function dateRange(t) {
  if (!t.endDate || t.endDate === t.date) return fullDate(t.date);

  const start = parts(t.date);
  const end = parts(t.endDate);

  if (start.year === end.year && start.month === end.month) {
    return `${MONTHS[start.month - 1]} ${start.day}\u2013${end.day}, ${start.year}`;
  }
  if (start.year === end.year) {
    return `${MONTHS[start.month - 1]} ${start.day} \u2013 ${MONTHS[end.month - 1]} ${end.day}, ${start.year}`;
  }
  return `${fullDate(t.date)} \u2013 ${fullDate(t.endDate)}`;
}

// Only real destinations become links; a placeholder such as "TBD" would be a
// broken link in the page.
function isLink(value) {
  return typeof value === "string" && (/^https?:\/\//i.test(value) || /^mailto:/i.test(value));
}

function venueName(location) {
  return String(location || "").split(/\s+[-\u2013\u2014]\s+|,/)[0].trim();
}

function milestoneDetail(m) {
  const paragraphs = m.details
    .map((text) => `              <p class="timeline-detail-desc">${escapeHtml(text)}</p>`)
    .join("\n");
  const metaRows = (m.meta || [])
    .filter(([, value]) => value)
    .map(([label, value]) => `                <li><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</li>`)
    .join("\n");
  const meta = metaRows
    ? `\n              <ul class="timeline-detail-meta">\n${metaRows}\n              </ul>`
    : "";

  return `              <div class="timeline-detail-head">
                <p class="timeline-detail-date"><time datetime="${escapeHtml(m.date)}">${escapeHtml(fullDate(m.date))}</time></p>
                <span class="timeline-tag ${escapeHtml(m.tagClass)}">${escapeHtml(m.tag)}</span>
              </div>
              <h3 class="timeline-detail-title">${escapeHtml(m.title)}</h3>
${paragraphs}${meta}`;
}

function tournamentDetail(t, status, statusLabel, photos, anchor) {
  const description = t.description
    ? `\n              <p class="timeline-detail-desc">${richText(t.description)}</p>`
    : "";

  const metaRows = [
    ["Time", t.time],
    ["Location", t.location],
    ["Format", t.format],
    ["Entry fee", t.entryFee],
  ]
    .filter(([, value]) => value)
    .map(([label, value]) => `                <li><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</li>`)
    .join("\n");
  const meta = metaRows
    ? `\n              <ul class="timeline-detail-meta">\n${metaRows}\n              </ul>`
    : "";

  const links = [];
  if (isLink(t.resultsUrl)) {
    links.push({ label: "View Full Results", url: t.resultsUrl, external: true });
  }
  if (isLink(t.registerUrl)) {
    links.push({ label: "Register / Inquire", url: t.registerUrl, external: !/^mailto:/i.test(t.registerUrl) });
  }
  if (Array.isArray(t.extraLinks)) {
    for (const link of t.extraLinks) {
      if (!link || !link.label || !isLink(link.url)) continue;
      links.push({ label: link.label, url: link.url, external: !/^mailto:/i.test(link.url) });
    }
  }
  links.push({ label: "Tournament page", url: `tournaments#${tournamentAnchorId(t)}`, external: false });
  if (photos.length && anchor) {
    links.push({
      label: `View all ${photos.length} ${photos.length === 1 ? "photo" : "photos"} in the gallery`,
      url: `gallery#${anchor}`,
      external: false,
    });
  }

  const linkHtml = links
    .map((link) => `                <a href="${escapeHtml(link.url)}"${link.external ? ' target="_blank" rel="noopener noreferrer"' : ""}>${escapeHtml(link.label)}</a>`)
    .join("\n");
  const linksBlock = linkHtml
    ? `\n              <div class="timeline-detail-links">\n${linkHtml}\n              </div>`
    : "";

  let photosHtml;
  if (photos.length && anchor) {
    const items = photos
      .slice(0, 4)
      .map((photo) => {
        const thumb = `assets/gallery/thumbs/${String(photo.filename || "")}`;
        const alt = escapeHtml(photo.alt || photo.caption || "");
        return `                <a class="timeline-photo" href="gallery#${escapeHtml(anchor)}"><img src="${escapeHtml(thumb)}-480.webp" srcset="${escapeHtml(thumb)}-480.webp 480w, ${escapeHtml(thumb)}-960.webp 960w" sizes="(max-width: 639px) 45vw, 220px" alt="${alt}" loading="lazy" decoding="async"></a>`;
      })
      .join("\n");
    photosHtml = `\n              <p class="timeline-detail-subhead">Photos from ${escapeHtml(t.title)}</p>\n              <div class="timeline-photos">\n${items}\n              </div>`;
  } else {
    const note = status === "upcoming"
      ? `Photos from ${t.title} will be added to the gallery after the tournament.`
      : `Photos from ${t.title} have not been added to the gallery yet.`;
    photosHtml = `\n              <p class="timeline-detail-subhead">Photos</p>\n              <div class="timeline-photo-empty"><span class="timeline-photo-empty-icon" aria-hidden="true">&#9822;</span><span>${escapeHtml(note)}</span></div>`;
  }

  return `              <div class="timeline-detail-head">
                <p class="timeline-detail-date"><time datetime="${escapeHtml(t.date)}">${escapeHtml(dateRange(t))}</time></p>
                <span class="timeline-tag ${status === "upcoming" ? "is-upcoming" : "is-past"}">${escapeHtml(statusLabel)}</span>
              </div>
              <h3 class="timeline-detail-title">${escapeHtml(t.title)}</h3>${description}${meta}${photosHtml}${linksBlock}`;
}

function milestoneEntry(m) {
  return {
    kind: "milestone",
    sortDate: m.date,
    id: "timeline-source-" + m.id,
    dateHtml: `<time datetime="${escapeHtml(m.date)}">${escapeHtml(fullDate(m.date))}</time>`,
    tag: m.tag,
    tagClass: m.tagClass,
    title: m.title,
    summary: m.summary,
    detailHtml: milestoneDetail(m),
  };
}

function tournamentEntry(t) {
  const section = findGallerySection(gallery, t.title);
  const status = statusOf(t);
  const statusLabel = status === "upcoming" ? "Upcoming tournament" : "Past tournament";
  const photos = section && Array.isArray(section.photos) ? section.photos : [];
  const anchor = section ? galleryAnchorId(section) : "";

  return {
    kind: "tournament",
    sortDate: t.date,
    id: "timeline-source-" + tournamentAnchorId(t),
    dateHtml: `<time datetime="${escapeHtml(t.date)}">${escapeHtml(dateRange(t))}</time>`,
    tag: statusLabel,
    tagClass: status === "upcoming" ? "is-upcoming" : "is-past",
    title: t.title,
    summary: [t.format, venueName(t.location)].filter(Boolean).join(" \u00b7 "),
    detailHtml: tournamentDetail(t, status, statusLabel, photos, anchor),
  };
}

function entryHtml(entry) {
  return `        <li class="timeline-item">
          <button type="button" class="timeline-entry" data-timeline-target="${escapeHtml(entry.id)}" aria-haspopup="dialog" aria-controls="timelineOverlay">
            <span class="timeline-marker" aria-hidden="true"></span>
            <span class="timeline-date">${entry.dateHtml}</span>
            <span class="timeline-card">
              <span class="timeline-tag ${escapeHtml(entry.tagClass)}">${escapeHtml(entry.tag)}</span>
              <span class="timeline-title">${escapeHtml(entry.title)}</span>
              <span class="timeline-summary">${escapeHtml(entry.summary)}</span>
              <span class="timeline-cta" aria-hidden="true">View details <span class="timeline-cta-arrow">&#8594;</span></span>
            </span>
          </button>
          <div class="timeline-detail" id="${escapeHtml(entry.id)}" hidden>
${entry.detailHtml}
          </div>
        </li>`;
}

function renderPage(mode) {
  statusMode = mode;

  const milestoneEntries = MILESTONES.map(milestoneEntry);
  const tournamentEntries = tournaments
    .filter((t) => t && t.title && t.date)
    .map(tournamentEntry);
  const entries = milestoneEntries
    .concat(tournamentEntries)
    .sort((a, b) => a.sortDate.localeCompare(b.sortDate) || a.title.localeCompare(b.title));

  const block = [
    "      " + START,
    '      <ol class="timeline-list">',
    entries.map(entryHtml).join("\n"),
    "      </ol>",
    "      " + END,
  ].join("\n");

  const startIndex = page.indexOf(START);
  const endIndex = page.indexOf(END);
  if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) {
    console.error(`render-timeline: markers not found in ${PAGE}`);
    process.exit(1);
  }

  // Keep the markers' own indentation instead of writing them at column 0.
  const before = page.slice(0, startIndex).replace(/[ \t]+$/, "");
  return before + block + page.slice(endIndex + END.length);
}

const updated = renderPage("date");

if (updated === page) {
  console.log(`${PAGE}: club history timeline matches the milestones, ${TOURNAMENTS_FILE} and ${GALLERY_FILE}`);
  process.exit();
}

if (checkOnly) {
  if (renderPage("declared") === page) {
    console.log(`${PAGE}: club history timeline matches (no tournament has changed status since it was built)`);
    process.exit();
  }

  console.error(`${PAGE} is out of date - run: node scripts/render-timeline.mjs`);
  process.exitCode = 1;
  process.exit();
}

writeFileSync(PAGE, updated);
console.log(`${PAGE}: club history timeline rebuilt from milestones, ${TOURNAMENTS_FILE} and ${GALLERY_FILE}`);
