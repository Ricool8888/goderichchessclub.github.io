#!/usr/bin/env node
/**
 * Checks that every clock time shown on the site names the club's time zone
 * ("Eastern Time").
 *
 * It reads the visible text of every page (scripts, styles and comments are
 * removed), each page's description meta tags, the visible text in the content
 * data files, and the downloadable contact card. A clock time must be followed
 * directly by "Eastern Time", with only closing punctuation or the second time
 * of a range in between, as in "6:00 PM - 8:00 PM Eastern Time".
 *
 * Run from the repository root:  node scripts/check-timezones.mjs
 */
import { readFileSync, readdirSync } from "node:fs";

const TIME = /\b(?:\d{1,2}:\d{2}|\d{1,2})\s*(?:a\.?m\.?|p\.?m\.?)(?![A-Za-z])/gi;
const TAIL = 40;
const RANGE_TAIL = /^\s*(?:-|to|until|till|through)\s*\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)(?![A-Za-z])/i;
const DIRECT_ZONE = /^\s*[),;:.\-]?\s*\(?\s*Eastern Time\b/i;
const DATA_FILES = [
  "assets/meetings.json",
  "assets/tournaments.json",
  "assets/posts.json",
  "assets/events.json",
  "assets/banner.json",
  "assets/closures.json",
];
const problems = [];

function normalize(text) {
  return String(text || "")
    .replace(/\\n/g, " ")
    .replace(/&ndash;|&#8211;|&#x2013;/gi, "-")
    .replace(/&mdash;|&#8212;/gi, "-")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ");
}

function namesZoneAfter(clean, end) {
  var tail = clean.slice(end, end + TAIL);
  if (DIRECT_ZONE.test(tail)) return true;
  tail = tail.replace(RANGE_TAIL, "");
  return DIRECT_ZONE.test(tail);
}

function stripToText(html) {
  return normalize(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]+>/g, " ")
  );
}

function checkText(label, text) {
  const clean = normalize(text);
  TIME.lastIndex = 0;
  let match;
  while ((match = TIME.exec(clean)) !== null) {
    if (!namesZoneAfter(clean, match.index + match[0].length)) {
      const start = Math.max(0, match.index - 35);
      const end = Math.min(clean.length, match.index + match[0].length + 35);
      problems.push(`${label}: "${clean.slice(start, end).trim()}" has a time without "Eastern Time"`);
    }
  }
}

function checkValue(label, value) {
  if (typeof value === "string") {
    checkText(label, value);
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => checkValue(`${label}[${index}]`, item));
  } else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) checkValue(`${label}.${key}`, item);
  }
}

const pages = readdirSync(".").filter((name) => name.endsWith(".html")).sort();

for (const page of pages) {
  const html = readFileSync(page, "utf8");
  checkText(page, stripToText(html));

  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = match[0];
    if (!/\b(?:name|property)=["'](?:description|og:description|twitter:description)["']/i.test(tag)) continue;
    const content = tag.match(/\bcontent=["']([^"']*)["']/i);
    if (content) checkText(`${page} meta description`, content[1]);
  }
}

for (const file of DATA_FILES) {
  const data = JSON.parse(readFileSync(file, "utf8"));
  checkValue(file, data);
}

checkText("goderich-chess.vcf", readFileSync("goderich-chess.vcf", "utf8"));

if (problems.length) {
  console.error(
    `check-timezones: ${problems.length} time(s) do not name Eastern Time\n  ` + problems.join("\n  ")
  );
  process.exit(1);
}

console.log(
  `check-timezones: every clock time in ${pages.length} pages, page descriptions, content data and the contact card names Eastern Time`
);
