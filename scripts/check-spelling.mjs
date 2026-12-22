#!/usr/bin/env node
/**
 * Spell-checks the text in the site pages and content data files.
 *
 * It checks:
 *   - every *.html page in the repository root, using the page text plus
 *     image alt text, link titles, aria-labels, placeholders and meta
 *     descriptions (scripts, styles, comments and markup are ignored)
 *   - the human text in the content JSON files listed in CONTENT_DATA:
 *     events, closures, meetings, posts, tournaments, gallery, banners and
 *     book descriptions
 *
 * Text that browser scripts add at run time is not checked.
 *
 * The text is written to a temporary folder and checked with cspell, using
 * the allowlist and settings in .cspell.json. The temporary folder is deleted
 * afterwards. cspell is downloaded with npx and pinned below, so this check
 * lives in validate.yml next to html-validate and lychee instead of in
 * scripts/check-all.mjs.
 *
 * Run from the repository root:
 *
 *   node scripts/check-spelling.mjs
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CSPELL_VERSION = "8.19.4";

// Human text from the content JSON files. Most of it also appears in the
// rendered HTML, but checking the source catches a typo before the page is
// rebuilt and covers calendar data that only the browser draws at run time.
const CONTENT_DATA = [
  ["assets/events.json", "data-events.json.txt"],
  ["assets/closures.json", "data-closures.json.txt"],
  ["assets/meetings.json", "data-meetings.json.txt"],
  ["assets/posts.json", "data-posts.json.txt"],
  ["assets/tournaments.json", "data-tournaments.json.txt"],
  ["assets/gallery.json", "data-gallery.json.txt"],
  ["assets/banner.json", "data-banner.json.txt"],
  ["assets/books/descriptions.json", "data-books-descriptions.json.txt"],
];

// Values that are machine data, not prose: ids, dates, times, file names and
// paths. A typo in an id can be a broken link, but it is not a spelling error.
const SKIP_KEYS = new Set([
  "id",
  "url",
  "href",
  "link",
  "linkUrl",
  "slug",
  "filename",
  "date",
  "endDate",
  "startDate",
  "start",
  "end",
  "time",
  "deadlineUTC",
  "timezone",
  "byDay",
  "cssClass",
  "updated",
  "status",
  "resultsUrl",
  "calendarStartDate",
  "firstDate",
  "addressCountry",
  "addressRegion",
  "postalCode",
]);

// Inline tags must vanish without a space so markup such as
// Access<span>ibility</span> stays one word. Block tags become line breaks.
const INLINE_TAGS = new Set([
  "a",
  "abbr",
  "b",
  "bdi",
  "bdo",
  "cite",
  "code",
  "data",
  "del",
  "dfn",
  "em",
  "i",
  "ins",
  "kbd",
  "mark",
  "q",
  "rp",
  "rt",
  "ruby",
  "s",
  "samp",
  "small",
  "span",
  "strong",
  "sub",
  "sup",
  "time",
  "u",
  "var",
  "wbr",
]);

const READABLE_ATTRIBUTES = ["alt", "title", "aria-label", "placeholder"];

const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  rsquo: "'",
  lsquo: "'",
  ldquo: '"',
  rdquo: '"',
  mdash: "-",
  ndash: "-",
  hellip: "...",
  bull: " ",
  middot: " ",
  rarr: " ",
  times: "x",
  frac12: "1/2",
  copy: "",
  reg: "",
  trade: "",
};

function decodeEntities(text) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (match, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (match, number) => String.fromCodePoint(parseInt(number, 10)))
    .replace(/&([a-z0-9]+);/gi, (match, name) => {
      const key = name.toLowerCase();
      return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, key) ? NAMED_ENTITIES[key] : " ";
    });
}

function cleanLines(text) {
  return (
    text
      .split("\n")
      .map((line) => line.replace(/[ \t\f\v]+/g, " ").trim())
      .filter(Boolean)
      .join("\n") + "\n"
  );
}

function quotedAttribute(tag, attribute) {
  const pattern = new RegExp(
    "(?:^|\\s)" + attribute + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')",
    "gi"
  );
  const values = [];
  let match;
  while ((match = pattern.exec(tag))) {
    values.push(decodeEntities(match[1] ?? match[2]));
  }
  return values;
}

function pageText(file) {
  let html = readFileSync(join(ROOT, file), "utf8");
  const chunks = [];

  html = html.replace(/<!--[\s\S]*?-->/g, " ");

  html = html.replace(/<meta\b[^>]*>/gi, (tag) => {
    const name = tag.match(/(?:^|\s)name\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const content = tag.match(/(?:^|\s)content\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (name && content && /^description$/i.test(name[1] ?? name[2])) {
      chunks.push(decodeEntities(content[1] ?? content[2]));
    }
    return " ";
  });

  html = html.replace(/<script\b[\s\S]*?<\/script>/gi, " ");
  html = html.replace(/<style\b[\s\S]*?<\/style>/gi, " ");

  html = html.replace(/<\/?[a-z][^>]*>/gi, (tag) => {
    if (!tag.startsWith("</")) {
      for (const attribute of READABLE_ATTRIBUTES) chunks.push(...quotedAttribute(tag, attribute));
    }
    return tag;
  });

  html = html.replace(/<![^>]*>/g, " ");

  html = html.replace(/<(\/?)([a-z][a-z0-9-]*)\b[^>]*>/gi, (match, closing, tag) => {
    const name = tag.toLowerCase();
    if (name === "br" || name === "hr") return "\n";
    return INLINE_TAGS.has(name) ? "" : "\n";
  });

  chunks.push(decodeEntities(html));
  return cleanLines(chunks.join("\n"));
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(join(ROOT, file), "utf8"));
  } catch (error) {
    throw new Error(`${file}: ${error.message}`);
  }
}

function collectStrings(value, strings, key = "") {
  if (typeof value === "string") {
    if (!key.startsWith("_") && !SKIP_KEYS.has(key)) strings.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, strings, key);
  } else if (value && typeof value === "object") {
    for (const [childKey, child] of Object.entries(value)) collectStrings(child, strings, childKey);
  }
}

function main() {
  const pages = readdirSync(ROOT)
    .filter((name) => name.endsWith(".html"))
    .sort();
  const outDir = mkdtempSync(join(tmpdir(), "gcc-spell-"));

  try {
    writeFileSync(join(outDir, ".cspell.json"), readFileSync(join(ROOT, ".cspell.json"), "utf8"));

    for (const page of pages) {
      const text = pageText(page);
      if (!/[A-Za-z]/.test(text)) {
        throw new Error(`${page}: no page text was found; fix the extractor before trusting a spelling pass`);
      }
      writeFileSync(join(outDir, `${page}.txt`), text);
    }

    for (const [file, name] of CONTENT_DATA) {
      const strings = [];
      collectStrings(readJson(file), strings);
      writeFileSync(join(outDir, name), cleanLines(strings.join("\n")));
    }

    const npx = process.platform === "win32" ? "npx.cmd" : "npx";
    const files = [...pages.map((page) => `${page}.txt`), ...CONTENT_DATA.map(([, name]) => name)];
    const result = spawnSync(
      npx,
      [
        "--yes",
        `cspell@${CSPELL_VERSION}`,
        "--config",
        ".cspell.json",
        "--no-progress",
        "--no-color",
        "--show-context",
        ...files,
      ],
      {
        cwd: outDir,
        encoding: "utf8",
        env: process.env,
        shell: process.platform === "win32",
      }
    );

    if (result.error) {
      console.error(`Spell check could not start cspell: ${result.error.message}`);
      process.exitCode = 1;
      return;
    }

    const output = [result.stdout, result.stderr].filter(Boolean).join("").trim();
    if (output) console.log(output);

    if (result.status === 0) {
      const checked = output.match(/Files checked:\s*(\d+)/);
      if (!checked || Number(checked[1]) !== files.length) {
        throw new Error(
          `cspell reported ${checked ? checked[1] : "no"} files checked, expected ${files.length}`
        );
      }
      console.log(`Spell check passed: ${pages.length} pages and ${CONTENT_DATA.length} content data files.`);
      return;
    }

    if (!/Unknown word/.test(output)) {
      console.error("Spell check could not run cspell. The spelling itself was not checked.");
      process.exitCode = result.status || 1;
      return;
    }

    console.error(
      "Spell check failed. Fix the words marked above, or add a real name or local word to .cspell.json."
    );
    process.exitCode = result.status || 1;
  } catch (error) {
    console.error(`Spell check failed: ${error.message}`);
    process.exitCode = 1;
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
}

main();
