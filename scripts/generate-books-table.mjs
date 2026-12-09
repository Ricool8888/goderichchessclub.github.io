#!/usr/bin/env node
/**
 * Rebuilds the description column of the Books for sale table from
 * assets/books/descriptions.json, so each blurb lives in exactly one place,
 * and writes the Product structured data for the books on sale from the same
 * table, so a price cannot be changed on the page without reaching the
 * structured data.
 *
 * The page keeps working without JavaScript: the script writes plain <p>
 * elements into the table and a plain JSON-LD block into the <head>, it does
 * not render either in the browser.
 *
 * Run from the repository root:
 *
 *   node scripts/generate-books-table.mjs           rewrite the table
 *   node scripts/generate-books-table.mjs --check   fail if it is out of date
 *
 * The deploy workflow runs it, and the validate workflow runs --check, so a
 * description edited in only one place is caught before it reaches the site.
 */
import { readFileSync, writeFileSync } from "node:fs";

const PAGE = "books-for-sale.html";
const JSON_FILE = "assets/books/descriptions.json";
const SITE_URL = "https://goderichchessclub.com";
const SCHEMA_START = "<!-- book-schema:start";
const SCHEMA_END = "<!-- book-schema:end -->";
const checkOnly = process.argv.includes("--check");

const descriptions = JSON.parse(readFileSync(JSON_FILE, "utf8"));
const page = readFileSync(PAGE, "utf8");

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function paragraphs(text) {
  return String(text)
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join("");
}

// The title cell holds the title as a link to its cover, so strip the markup
// before matching it against a key in the JSON file.
function cellText(html) {
  return String(html)
    .replace(/<[^>]*>/g, "")
    .trim();
}

// The cover images are named after the title, the same rule assets/books.js
// follows when it builds the hover preview and the lightbox.
function coverUrl(title) {
  return `${SITE_URL}/assets/books/images/${encodeURIComponent(title)}.jpg`;
}

const rowPattern =
  /<tr><td>(.*?)<\/td><td>(.*?)<\/td><td class="desc-col"[^>]*>([\s\S]*?)<\/td><td class="price-col"[^>]*>(.*?)<\/td><\/tr>/g;

// The two labelled cells label themselves on a phone, where the column
// headers are hidden and each row is shown as a card.
const LABEL_DESC = ' data-label="Description"';
const LABEL_PRICE = ' data-label="Price"';

const used = new Set();
const problems = [];
const products = [];

const updated = page.replace(
  rowPattern,
  (row, titleCell, authorCell, oldDescription, price) => {
    const key = cellText(titleCell);

    if (!Object.prototype.hasOwnProperty.call(descriptions, key)) {
      problems.push(`no entry in ${JSON_FILE} for the book "${key}"`);
      return row;
    }

    used.add(key);

    const description = paragraphs(descriptions[key]);

    const amount = String(price).match(/(\d+(?:\.\d+)?)/);
    if (amount) {
      products.push({
        "@type": "Product",
        name: key,
        image: coverUrl(key),
        author: { "@type": "Person", name: cellText(authorCell) },
        offers: {
          "@type": "Offer",
          price: Number(amount[1]).toFixed(2),
          priceCurrency: "CAD",
          availability: "https://schema.org/InStock",
          itemCondition: "https://schema.org/NewCondition",
          url: `${SITE_URL}/books-for-sale`,
          seller: { "@type": "Organization", name: "Goderich Chess Club Inc." },
        },
      });
    } else {
      problems.push(`the price "${price}" for "${key}" is not a number`);
    }

    if (description === oldDescription && row.includes(LABEL_DESC)) {
      return row;
    }

    return `<tr><td>${titleCell}</td><td>${authorCell}</td><td class="desc-col"${LABEL_DESC}>${description}</td><td class="price-col"${LABEL_PRICE}>${price}</td></tr>`;
  }
);

for (const key of Object.keys(descriptions)) {
  if (!used.has(key)) {
    problems.push(`"${key}" is in ${JSON_FILE} but no row in ${PAGE} uses it`);
  }
}

if (problems.length) {
  for (const problem of problems) console.error(problem);
  process.exitCode = 1;
  process.exit();
}

const schemaBlock = [
  `${SCHEMA_START} - generated from the price table by scripts/generate-books-table.mjs. Do not edit by hand. -->`,
  '<script type="application/ld+json">',
  JSON.stringify({ "@context": "https://schema.org", "@graph": products }, null, 2),
  "</script>",
  SCHEMA_END,
].join("\n");

function replaceSchema(html) {
  const start = html.indexOf(SCHEMA_START);
  const end = html.indexOf(SCHEMA_END);
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`generate-books-table: ${SCHEMA_START} markers not found in ${PAGE}`);
  }
  const before = html.slice(0, start).replace(/[ \t]+$/, "");
  return before + schemaBlock + html.slice(end + SCHEMA_END.length);
}

const withSchema = replaceSchema(updated);

if (withSchema === page) {
  console.log(`${PAGE}: descriptions and book structured data match`);
  process.exit();
}

if (checkOnly) {
  console.error(
    `${PAGE} is out of date - run: node scripts/generate-books-table.mjs`
  );
  process.exitCode = 1;
  process.exit();
}

writeFileSync(PAGE, withSchema);
console.log(`${PAGE}: descriptions rebuilt and ${products.length} book(s) written as structured data`);
