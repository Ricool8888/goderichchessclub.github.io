#!/usr/bin/env node
/**
 * Stamps sw.js with a cache version made from the files it precaches, so each
 * deploy that changes a cached page or asset installs a fresh offline cache
 * and deletes the old one. It also checks that every page in the site is
 * listed in OFFLINE_PAGES and PRECACHE, so no page is left out of the offline
 * cache. Run after changing any precached file, and commit the updated sw.js:
 *
 *   node scripts/stamp-sw.mjs
 *   node scripts/stamp-sw.mjs --check
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const CHECK = process.argv.includes("--check");
const SW = "sw.js";
const source = readFileSync(SW, "utf8");
const listMatch = source.match(/const PRECACHE = \[([\s\S]*?)\];/);
if (!listMatch) {
  console.error("stamp-sw: could not find the PRECACHE list in sw.js");
  process.exit(1);
}

const urls = [...listMatch[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
if (!urls.length) {
  console.error("stamp-sw: PRECACHE in sw.js is empty");
  process.exit(1);
}

// Every page served from the offline cache must also be precached.
const offlineMatch = source.match(/const OFFLINE_PAGES = \[([\s\S]*?)\];/);
if (!offlineMatch) {
  console.error("stamp-sw: could not find the OFFLINE_PAGES list in sw.js");
  process.exit(1);
}
const offlinePages = [...offlineMatch[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
const missingPages = offlinePages.filter((page) => !urls.includes(page));
if (missingPages.length) {
  console.error("stamp-sw: OFFLINE_PAGES entries missing from PRECACHE: " + missingPages.join(", "));
  process.exit(1);
}

// Every .html file in the repository is a page and must be saved offline.
// Content pages are cached under their clean address (/about); error pages
// keep their .html address (/404.html).
function offlinePathForPage(name) {
  if (name === "index.html") return "/";
  if (/^(400|403|404|500|503)\.html$/.test(name)) return "/" + name;
  return "/" + name.slice(0, -5);
}
const pageFiles = readdirSync(".").filter((name) => name.endsWith(".html")).sort();
const missingFromOffline = pageFiles
  .map((name) => ({ name, path: offlinePathForPage(name) }))
  .filter((entry) => !offlinePages.includes(entry.path) || !urls.includes(entry.path));
if (missingFromOffline.length) {
  console.error(
    "stamp-sw: every page must be in OFFLINE_PAGES and PRECACHE - add " +
      missingFromOffline.map((entry) => `${entry.name} (${entry.path})`).join(", ")
  );
  process.exit(1);
}

// Every local script a page loads must be in PRECACHE too, or an offline page
// asks for a file that is not there. The same goes for a script that another
// script loads when it starts (the puzzle board, imported by puzzle-loader.js).
function localAssetPath(ref, baseDir = "") {
  if (/^(?:[a-z]+:)?\/\//i.test(ref) || /^data:/i.test(ref)) return null;
  const clean = ref.split("?")[0].split("#")[0].replace(/^\.\//, "").replace(/^\/+/, "");
  if (!clean) return null;
  const joined = baseDir ? `${baseDir.replace(/\/+$/, "")}/${clean}` : clean;
  return "/" + joined.replace(/^\.\//, "");
}

const referencedScripts = new Set();
for (const page of pageFiles) {
  const html = readFileSync(page, "utf8");
  for (const match of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)) {
    const path = localAssetPath(match[1]);
    if (path && path.startsWith("/assets/")) referencedScripts.add(path);
  }
}
for (const name of readdirSync("assets").filter((entry) => entry.endsWith(".js")).sort()) {
  const source = readFileSync(`assets/${name}`, "utf8");
  for (const match of source.matchAll(/\bimport\s*\(\s*["']([^"']+)["']\s*\)/g)) {
    if (!match[1].startsWith(".")) continue;
    const path = localAssetPath(match[1], "assets");
    if (path) referencedScripts.add(path);
  }
}
const missingScripts = [...referencedScripts].filter((path) => !urls.includes(path)).sort();
if (missingScripts.length) {
  console.error(
    "stamp-sw: PRECACHE is missing script(s) the site loads: " + missingScripts.join(", ")
  );
  process.exit(1);
}

function fileForUrl(url) {
  const path = decodeURIComponent(url.split("?")[0].split("#")[0]);
  if (path === "/") return "index.html";
  if (path.startsWith("/assets/")) return path.slice(1);
  const name = path.replace(/^\/+/, "");
  return /\.[a-z0-9]+$/i.test(name) ? name : name + ".html";
}

const hash = createHash("sha256");
for (const url of urls) {
  let data;
  try {
    data = readFileSync(fileForUrl(url));
  } catch (error) {
    console.error(`stamp-sw: ${url} points at a file that could not be read (${fileForUrl(url)})`);
    process.exit(1);
  }
  hash.update(url);
  hash.update("\0");
  hash.update(data);
  hash.update("\0");
}

const version = hash.digest("hex").slice(0, 12);
const versionPattern = /const CACHE_VERSION = "[^"]*";/;
if (!versionPattern.test(source)) {
  console.error('stamp-sw: could not find const CACHE_VERSION = "..."; in sw.js');
  process.exit(1);
}
const updated = source.replace(versionPattern, `const CACHE_VERSION = "${version}";`);

if (updated === source) {
  console.log(`stamp-sw: sw.js cache version ${version} is current`);
  process.exit(0);
}

if (CHECK) {
  console.error("stamp-sw: sw.js cache version is out of date - run: node scripts/stamp-sw.mjs");
  process.exit(1);
}

writeFileSync(SW, updated);
console.log(`stamp-sw: wrote cache version ${version} to ${SW} (${urls.length} precached files)`);
