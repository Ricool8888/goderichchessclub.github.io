#!/usr/bin/env node
/**
 * Builds assets/search-index.json, the small offline index used by the
 * site-wide search in the shortcut palette (assets/shortcuts.js).
 *
 * It indexes the twelve content pages, the two home page guides (New to the
 * Club? and Parents & Youth), the shared footer mailing list card, every FAQ
 * question/answer, every news post, every tournament card, every other
 * calendar event, every club closure and every book in the price table.
 * Everything comes from files already in the repository, so no server is
 * needed.
 *
 * Run from the repository root:
 *   node scripts/generate-search-index.mjs           rewrite the index
 *   node scripts/generate-search-index.mjs --check   fail if it is out of date
 */
import { readFileSync, writeFileSync } from "node:fs";
import { tournamentAnchorId } from "./lib/tournament-anchor.mjs";

const CHECK = process.argv.includes("--check");
const OUT = "assets/search-index.json";

const PAGES = [
  ["index.html", "/"],
  ["about.html", "/about"],
  ["posts-and-news.html", "/posts-and-news"],
  ["events-calendar.html", "/events-calendar"],
  ["tournaments.html", "/tournaments"],
  ["sponsors.html", "/sponsors"],
  ["merch.html", "/merch"],
  ["gallery.html", "/gallery"],
  ["faq.html", "/faq"],
  ["books-for-sale.html", "/books-for-sale"],
  ["privacy.html", "/privacy"],
  ["accessibility.html", "/accessibility"],
];

const ENTITIES = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
  "&mdash;": "\u2014",
  "&ndash;": "\u2013",
  "&rsquo;": "\u2019",
  "&lsquo;": "\u2018",
  "&ldquo;": "\u201c",
  "&rdquo;": "\u201d",
  "&hellip;": "\u2026",
  "&middot;": "\u00b7",
};

function decodeEntities(value) {
  return String(value)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, num) => String.fromCodePoint(parseInt(num, 10)))
    .replace(/&[a-zA-Z][a-zA-Z0-9]+;/g, (entity) => (entity in ENTITIES ? ENTITIES[entity] : entity));
}

function toText(html) {
  // Block-level tags separate words; inline tags (such as the gold span inside
  // "Access<span>ibility</span>") do not, so words are never split apart.
  const spaced = String(html).replace(
    /<\/?(?:p|div|li|ul|ol|h[1-6]|tr|td|th|section|article|aside|header|footer|main|nav|blockquote|figure|figcaption|br|hr|dt|dd|table|thead|tbody|details|summary|form|fieldset|legend|address)\b[^>]*>/gi,
    " "
  );
  return decodeEntities(spaced.replace(/<[^>]*>/g, ""))
    .replace(/\s+/g, " ")
    .trim();
}

function trimMeta(text, max = 110) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[,.;:\s]+$/, "") + "\u2026";
}

function formatDate(iso) {
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const parts = String(iso || "").split("-").map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return String(iso || "");
  return `${months[parts[1] - 1]} ${parts[2]}, ${parts[0]}`;
}

const entries = [];
const seen = new Set();

function add(entry) {
  const key = entry.type + "|" + entry.url + "|" + entry.title;
  if (seen.has(key)) return;
  seen.add(key);
  entries.push({
    type: entry.type,
    title: entry.title,
    meta: String(entry.meta || "").replace(/\s+/g, " ").trim(),
    url: entry.url,
    text: String(entry.text || "").replace(/\s+/g, " ").trim(),
  });
}

// Pages: title, description and the visible wording inside <main>. The header,
// menu and footer are left out so every page does not match the same menu
// links. Generated cards are part of their page's <main>; the search script
// ranks specific FAQ, post, tournament and book title matches ahead of a page
// that only mentions the words in its body.
for (const [file, url] of PAGES) {
  const html = readFileSync(file, "utf8");
  const titleTag = html.match(/<title>([\s\S]*?)<\/title>/i);
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const description = html.match(/<meta name="description" content="([^"]*)">/i);
  const title = toText((h1 && h1[1]) || (titleTag && titleTag[1]) || file.replace(/\.html$/, ""));
  const desc = description ? decodeEntities(description[1]) : "";
  const main = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  const bodyText = toText(
    (main ? main[1] : "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
  );
  add({
    type: "page",
    title,
    meta: trimMeta(desc),
    url,
    text: [title, desc, bodyText].join(" "),
  });
}

// Home page guides: a separate entry for each so a search match opens its tab
// instead of the default New to the Club? tab on the home page.
const homeHtml = readFileSync("index.html", "utf8");
const HOME_GUIDES = [
  { id: "homePanelNew", title: "New to the Club?", url: "/?tab=new" },
  { id: "homePanelParents", title: "Parents & Youth", url: "/?tab=parents" },
];

function homeGuideText(id) {
  const marker = 'id="' + id + '"';
  const markerIndex = homeHtml.indexOf(marker);
  if (markerIndex === -1) return "";
  const start = homeHtml.lastIndexOf("<", markerIndex);
  if (start === -1) return "";
  const nextPanel = homeHtml.indexOf('<div class="welcome-panel', start + 1);
  const sectionEnd = homeHtml.indexOf("</section>", start);
  let end = sectionEnd === -1 ? homeHtml.length : sectionEnd;
  if (nextPanel !== -1 && nextPanel < end) end = nextPanel;
  return toText(homeHtml.slice(start, end));
}

for (const guide of HOME_GUIDES) {
  const guideText = homeGuideText(guide.id);
  if (!guideText) {
    console.error("generate-search-index: no home page panel found for " + guide.id);
    process.exit(1);
  }
  add({
    type: "page",
    title: guide.title,
    meta: "Home page guide",
    url: guide.url,
    text: guideText,
  });
}

// Shared footer: the mailing list card is outside <main>, so the page loop
// leaves it out. Add one explicit page result so site search can still find
// the sign-up form and its link.
const footerHtml = readFileSync("partials/footer.html", "utf8");
const mailingStart = footerHtml.indexOf('<div class="footer-section footer-mailing">');
let mailingText = "";
if (mailingStart !== -1) {
  const middleStart = footerHtml.indexOf('<div class="footer-section footer-middle">', mailingStart);
  mailingText = toText(footerHtml.slice(mailingStart, middleStart === -1 ? footerHtml.length : middleStart));
}
if (!mailingText) {
  console.error("generate-search-index: no mailing list card found in partials/footer.html");
  process.exit(1);
}
add({
  type: "page",
  title: "Join Our Mailing List",
  meta: "Mailing list sign-up",
  url: "/#newsletter-heading",
  text: [mailingText, "Join our mailing list", "mailing list", "email sign-up", "newsletter", "subscribe"].join(" "),
});

// FAQ: same question/answer markup that scripts/generate-faq-schema.mjs reads.
const FAQ_ITEM =
  /<div class="faq-item">\s*(?:<h2 class="faq-heading">\s*)?<button class="faq-question"[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<span class="faq-icon"[\s\S]*?<div class="faq-answer"[^>]*><div class="faq-answer-inner">([\s\S]*?)<\/div><\/div>/g;
const faqHtml = readFileSync("faq.html", "utf8");
let faqCount = 0;
for (const match of faqHtml.matchAll(FAQ_ITEM)) {
  const id = match[1];
  const question = toText(match[2]);
  const answer = toText(match[3]);
  if (!id || !question || !answer) continue;
  faqCount += 1;
  add({
    type: "faq",
    title: question,
    meta: "FAQ",
    url: "/faq#" + id,
    text: question + " " + answer,
  });
}
if (!faqCount) {
  console.error("generate-search-index: no FAQ questions found in faq.html");
  process.exit(1);
}

// News posts.
const postsRaw = JSON.parse(readFileSync("assets/posts.json", "utf8"));
const posts = Array.isArray(postsRaw) ? postsRaw : postsRaw.posts || [];
for (const post of posts) {
  if (!post || !post.id || !post.title) continue;
  add({
    type: "post",
    title: post.title,
    meta: [post.category, formatDate(post.date)].filter(Boolean).join(" \u00b7 "),
    url: "/posts-and-news#" + post.id,
    text: [post.title, post.category, post.excerpt, post.content].filter(Boolean).join(" "),
  });
}

// Tournaments. The URL has no tab parameter: assets/tournaments.js opens the
// list that holds the linked card.
const tournamentsRaw = JSON.parse(readFileSync("assets/tournaments.json", "utf8"));
const tournaments = Array.isArray(tournamentsRaw) ? tournamentsRaw : tournamentsRaw.tournaments || [];
for (const t of tournaments) {
  if (!t || !t.title) continue;
  const description = String(t.description || "").replace(/\*\*/g, "");
  add({
    type: "tournament",
    title: t.title,
    meta: [formatDate(t.date), t.format].filter(Boolean).join(" \u00b7 "),
    url: "/tournaments#" + tournamentAnchorId(t),
    text: [t.title, t.date, t.time, t.format, t.location, t.entryFee, description].filter(Boolean).join(" "),
  });
}

// Calendar events that are not tournaments (assets/events.json). The calendar
// draws tournaments and these events together, so a match opens the calendar
// on that day (?date=). An event that repeats a tournament date and title is
// skipped, as the calendar does, because the Tournament entry already covers
// it.
const eventsRaw = JSON.parse(readFileSync("assets/events.json", "utf8"));
const events = Array.isArray(eventsRaw) ? eventsRaw : eventsRaw.events || [];
const tournamentKeys = new Set(tournaments.map((t) => t.date + "|" + t.title));
let eventCount = 0;
for (const event of events) {
  if (!event || !event.title || !event.date) continue;
  if (tournamentKeys.has(event.date + "|" + event.title)) continue;
  eventCount += 1;
  add({
    type: "event",
    title: event.title,
    meta: [formatDate(event.date), event.time].filter(Boolean).join(" \u00b7 "),
    url: "/events-calendar?date=" + event.date,
    text: [event.title, event.date, formatDate(event.date), event.time, event.description, "calendar event"]
      .filter(Boolean)
      .join(" "),
  });
}

// Club closures (assets/closures.json): nights with no meeting.
const closuresRaw = JSON.parse(readFileSync("assets/closures.json", "utf8"));
const closures = Array.isArray(closuresRaw) ? closuresRaw : closuresRaw.closures || [];
let closureCount = 0;
for (const closure of closures) {
  if (!closure || !closure.date) continue;
  const reason = String(closure.reason || "Club closed").trim();
  closureCount += 1;
  add({
    type: "closure",
    title: reason,
    meta: "Closure \u00b7 " + formatDate(closure.date),
    url: "/events-calendar?date=" + closure.date,
    text: [reason, closure.date, formatDate(closure.date), "closure", "club is closed", "no meeting"].join(" "),
  });
}

// Books: read the rendered price table, which already holds the titles,
// authors, descriptions and prices.
const booksHtml = readFileSync("books-for-sale.html", "utf8");
const BOOK_ROW =
  /<tr><td>([\s\S]*?)<\/td><td>([\s\S]*?)<\/td><td class="desc-col"[^>]*>([\s\S]*?)<\/td><td class="price-col"[^>]*>([\s\S]*?)<\/td><\/tr>/g;
let bookCount = 0;
for (const match of booksHtml.matchAll(BOOK_ROW)) {
  const title = toText(match[1]);
  const author = toText(match[2]);
  const description = toText(match[3]);
  const price = toText(match[4]);
  if (!title) continue;
  bookCount += 1;
  add({
    type: "book",
    title,
    meta: [author, price].filter(Boolean).join(" \u00b7 "),
    url: "/books-for-sale",
    text: [title, author, description, price].join(" "),
  });
}
if (!bookCount) {
  console.error("generate-search-index: no book rows found in books-for-sale.html");
  process.exit(1);
}

const output = JSON.stringify({ version: 1, entries }, null, 2) + "\n";
let current = "";
try {
  current = readFileSync(OUT, "utf8");
} catch (e) {
  current = "";
}

if (output === current) {
  console.log(`search index: ${entries.length} entries in ${OUT} are current`);
  process.exit(0);
}

if (CHECK) {
  console.error(
    `${OUT} is out of date - run: node scripts/generate-search-index.mjs`
  );
  process.exit(1);
}

writeFileSync(OUT, output);
console.log(
  `search-index: wrote ${entries.length} entries to ${OUT} ` +
    `(${PAGES.length} pages, ${HOME_GUIDES.length} guides, 1 mailing list, ${faqCount} FAQ, ${posts.length} posts, ` +
    `${tournaments.length} tournaments, ${eventCount} events, ${closureCount} closures, ${bookCount} books)`
);
