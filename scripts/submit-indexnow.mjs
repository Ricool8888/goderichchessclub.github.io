#!/usr/bin/env node
/**
 * Notifies IndexNow (Bing and the other search engines that share URLs with
 * it) when pages on goderichchessclub.com are added, changed or deleted, so
 * they can recrawl the pages before their next sitemap visit.
 *
 * Two files make this work, and neither needs a plugin or a server:
 *
 *   5eec76804b114ae59a17cb3ec1e8dbb8.txt
 *       the key file at the site root, served at
 *       https://goderichchessclub.com/5eec76804b114ae59a17cb3ec1e8dbb8.txt
 *   this script
 *       POSTs the host, key, key location and URL list to
 *       https://api.indexnow.org/indexnow
 *
 * Run from the repository root:
 *
 *   node scripts/submit-indexnow.mjs --all
 *       submit every page in sitemap.xml
 *   node scripts/submit-indexnow.mjs --push <before>
 *       what the deploy workflow runs: submit every page if the key file
 *       changed since <before> (or <before> is empty or all zeros), otherwise
 *       submit page URLs added, changed or deleted since <before>
 *   node scripts/submit-indexnow.mjs --changed <ref>
 *       submit page URLs added, changed or deleted since <ref> (up to HEAD)
 *   node scripts/submit-indexnow.mjs <url> [<url> ...]
 *       submit specific page URLs on https://goderichchessclub.com
 *   node scripts/submit-indexnow.mjs --check
 *       check the key file, sitemap and build list without using the network
 *
 * Add --dry-run to print the JSON request instead of sending it. Add
 * --skip-wait to send without waiting for the key URL to answer first.
 *
 * The deploy workflow runs --push on a push, and --all when started by hand.
 * A temporary network error, HTTP 429 or HTTP 5xx reply is retried twice
 * before the script fails. An HTTP 200 or 202 reply means IndexNow received
 * the URLs; it does not guarantee indexing.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const SITE_ORIGIN = "https://goderichchessclub.com";
const SITE_HOST = "goderichchessclub.com";
const ENDPOINT = "https://api.indexnow.org/indexnow";
const KEY_FILE = "5eec76804b114ae59a17cb3ec1e8dbb8.txt";
const KEY_LOCATION = `${SITE_ORIGIN}/${KEY_FILE}`;
const SITEMAP = "sitemap.xml";
const BUILD_SCRIPT = "scripts/build-site.mjs";
const MAX_URLS_PER_REQUEST = 10000;
const KEY_WAIT_ATTEMPTS = 12;
const KEY_WAIT_DELAY_MS = 10000;
const SUBMIT_ATTEMPTS = 3;
const SUBMIT_RETRY_DELAY_MS = 3000;
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

// Error pages answer bad addresses. They are not in the sitemap and have no
// canonical address, so --changed leaves them out.
const NOT_A_PAGE = new Set(["400.html", "403.html", "404.html", "500.html", "503.html"]);

function die(message) {
  console.error(`IndexNow: ${message}`);
  process.exit(1);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readKey() {
  let key;
  try {
    key = readFileSync(KEY_FILE, "utf8").trim();
  } catch (error) {
    die(`cannot read the key file ${KEY_FILE} (${error.message})`);
  }
  if (!/^[A-Za-z0-9-]{8,128}$/.test(key)) {
    die(`${KEY_FILE} does not contain a valid IndexNow key (8 to 128 letters, numbers or dashes)`);
  }
  if (`${key}.txt` !== KEY_FILE) {
    die(`${KEY_FILE} must be named ${key}.txt to match the key inside it`);
  }
  return key;
}

function sitemapUrls() {
  let xml;
  try {
    xml = readFileSync(SITEMAP, "utf8");
  } catch (error) {
    die(`cannot read ${SITEMAP} (${error.message})`);
  }

  const urls = [];
  for (const match of xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)) {
    const loc = match[1].replace(/&amp;/g, "&").trim();
    let url;
    try {
      url = new URL(loc);
    } catch (error) {
      die(`${SITEMAP} has an invalid URL: ${loc}`);
    }
    if (url.origin !== SITE_ORIGIN) {
      die(`${SITEMAP} has a URL outside ${SITE_ORIGIN}: ${loc}`);
    }
    urls.push(url.href);
  }

  const unique = [...new Set(urls)];
  if (!unique.length) die(`${SITEMAP} lists no page URLs`);
  return unique;
}

// The clean URL for a page file, matching the canonical addresses in the
// pages and sitemap. Only files in the repository root are public pages.
function pageUrl(file) {
  const name = file.replace(/^\.\//, "");
  if (!/^[A-Za-z0-9._-]+\.html$/.test(name)) return null;
  if (NOT_A_PAGE.has(name)) return null;
  if (name === "index.html") return `${SITE_ORIGIN}/`;
  return `${SITE_ORIGIN}/${name.slice(0, -5)}`;
}

function gitOutput(args, description) {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    const detail = String(error.stderr || error.message || "").trim().split("\n")[0];
    die(`${description} (${detail || "git failed"})`);
  }
}

function changedUrls(baseRef) {
  const output = gitOutput(
    ["diff", "--name-status", "--no-renames", baseRef, "HEAD", "--", "*.html"],
    `cannot compare ${baseRef} with HEAD`
  );

  const urls = [];
  for (const line of output.split("\n")) {
    if (!line.trim()) continue;
    const file = line.split("\t")[1];
    if (!file) continue;
    const url = pageUrl(file.trim());
    if (url) urls.push(url);
  }
  return [...new Set(urls)];
}

// The push that first adds the key file (or replaces it) sends every page, so
// search engines can verify the new key and learn the whole site at once.
function keyChangedSince(baseRef) {
  if (!baseRef || /^0+$/.test(baseRef)) return true;
  const output = gitOutput(
    ["diff", "--name-only", baseRef, "HEAD", "--", KEY_FILE],
    `cannot compare ${baseRef} with HEAD`
  );
  return output.trim().length > 0;
}

function submittedUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch (error) {
    die(`not a valid URL: ${value}`);
  }
  if (url.origin !== SITE_ORIGIN) {
    die(`URL is not on ${SITE_ORIGIN}: ${value}`);
  }
  return url.href;
}

function usage() {
  return [
    "Usage: node scripts/submit-indexnow.mjs [--all | --push <before> | --changed <ref> | --check | <url> ...]",
    "                                         [--dry-run] [--skip-wait] [--endpoint <url>]",
    "",
    "  --all             submit every page in sitemap.xml (the default)",
    "  --push <before>   all pages if the key file changed since <before>, else changed pages",
    "  --changed <ref>   submit pages added, changed or deleted since <ref> (up to HEAD)",
    "  --check           check the key file, sitemap and build list; no network",
    "  --dry-run         print the JSON request instead of sending it",
    "  --skip-wait       send without waiting for the live key URL to answer",
    "  --endpoint <url>  send to a different IndexNow endpoint (for local tests)",
  ].join("\n");
}

function parseArgs(argv) {
  const options = {
    mode: null,
    pushBase: null,
    changedBase: null,
    endpoint: ENDPOINT,
    dryRun: false,
    skipWait: false,
    urls: [],
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--all") {
      if (options.mode) die("choose only one of --all, --push, --changed, --check or a URL list");
      options.mode = "all";
    } else if (arg === "--push") {
      if (options.mode) die("choose only one of --all, --push, --changed, --check or a URL list");
      const ref = argv[index + 1];
      if (ref === undefined || ref.startsWith("--")) {
        die("--push needs the previous commit SHA (empty or all zeros for a first push)");
      }
      options.mode = "push";
      options.pushBase = ref;
      index += 1;
    } else if (arg === "--changed") {
      if (options.mode) die("choose only one of --all, --push, --changed, --check or a URL list");
      const ref = argv[index + 1];
      if (!ref || ref.startsWith("--")) die("--changed needs a git ref, for example --changed HEAD~1");
      options.mode = "changed";
      options.changedBase = ref;
      index += 1;
    } else if (arg === "--check") {
      if (options.mode) die("choose only one of --all, --push, --changed, --check or a URL list");
      options.mode = "check";
    } else if (arg === "--dry-run") {
      options.dryRun = true;
    } else if (arg === "--skip-wait") {
      options.skipWait = true;
    } else if (arg === "--endpoint") {
      const endpoint = argv[index + 1];
      if (!endpoint || endpoint.startsWith("--")) die("--endpoint needs a URL");
      options.endpoint = endpoint;
      index += 1;
    } else if (arg === "--help" || arg === "-h") {
      console.log(usage());
      process.exit(0);
    } else if (arg.startsWith("-")) {
      die(`unknown option: ${arg}. Run with --help for the choices.`);
    } else {
      if (options.mode) die("choose only one of --all, --push, --changed, --check or a URL list");
      options.urls.push(submittedUrl(arg));
    }
  }

  try {
    const endpoint = new URL(options.endpoint);
    if (endpoint.protocol !== "https:" && endpoint.protocol !== "http:") throw new Error("bad protocol");
  } catch (error) {
    die(`not a valid endpoint URL: ${options.endpoint}`);
  }

  if (options.urls.length) {
    if (options.mode) die("choose only one of --all, --push, --changed, --check or a URL list");
    options.mode = "urls";
    options.urls = [...new Set(options.urls)];
  }
  if (!options.mode) options.mode = "all";
  return options;
}

function checkPublishList() {
  let source;
  try {
    source = readFileSync(BUILD_SCRIPT, "utf8");
  } catch (error) {
    die(`cannot read ${BUILD_SCRIPT} (${error.message})`);
  }
  if (!source.includes(`"${KEY_FILE}"`)) {
    die(`${BUILD_SCRIPT} must list "${KEY_FILE}" in ROOT_FILES so the key file is published`);
  }
}

async function waitForLiveKey(key) {
  let problem = "";
  for (let attempt = 1; attempt <= KEY_WAIT_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(KEY_LOCATION, { cache: "no-store" });
      const body = (await response.text()).trim();
      if (response.ok && body === key) return;
      problem = response.ok ? "the file does not contain the key" : `HTTP ${response.status}`;
    } catch (error) {
      problem = error.message;
    }
    if (attempt === KEY_WAIT_ATTEMPTS) break;
    console.log(
      `IndexNow: key file not live yet at ${KEY_LOCATION} (${problem}); ` +
        `waiting ${KEY_WAIT_DELAY_MS / 1000}s (${attempt} of ${KEY_WAIT_ATTEMPTS - 1})`
    );
    await wait(KEY_WAIT_DELAY_MS);
  }
  throw new Error(
    `the key file is not live at ${KEY_LOCATION} (${problem}). ` +
      "Deploy the site first, or pass --skip-wait."
  );
}

async function postRequest(endpoint, request) {
  let lastError;
  for (let attempt = 1; attempt <= SUBMIT_ATTEMPTS; attempt += 1) {
    let response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(request),
      });
    } catch (error) {
      lastError = new Error(`could not reach ${endpoint}: ${error.message}`);
      if (attempt < SUBMIT_ATTEMPTS) {
        const delay = SUBMIT_RETRY_DELAY_MS * attempt;
        console.log(`IndexNow: ${lastError.message}; retrying in ${delay / 1000}s`);
        await wait(delay);
        continue;
      }
      throw lastError;
    }

    const text = (await response.text()).trim();
    if (response.status === 200 || response.status === 202) {
      return { status: response.status, text };
    }

    lastError = new Error(
      `IndexNow returned HTTP ${response.status} for ${request.urlList.length} URL(s)` +
        (text ? `: ${text.slice(0, 500)}` : "")
    );
    if (RETRYABLE_STATUS.has(response.status) && attempt < SUBMIT_ATTEMPTS) {
      const delay = SUBMIT_RETRY_DELAY_MS * attempt;
      console.log(`IndexNow: ${lastError.message}; retrying in ${delay / 1000}s`);
      await wait(delay);
      continue;
    }
    throw lastError;
  }
  throw lastError || new Error("IndexNow request failed");
}

async function submitUrls(urls, key, endpoint, dryRun) {
  const requests = [];
  for (let start = 0; start < urls.length; start += MAX_URLS_PER_REQUEST) {
    requests.push({
      host: SITE_HOST,
      key,
      keyLocation: KEY_LOCATION,
      urlList: urls.slice(start, start + MAX_URLS_PER_REQUEST),
    });
  }

  if (dryRun) {
    for (const request of requests) console.log(JSON.stringify(request, null, 2));
    console.log(`IndexNow: dry run - ${urls.length} URL(s) not sent to ${endpoint}`);
    return;
  }

  for (const request of requests) {
    const result = await postRequest(endpoint, request);
    console.log(
      `IndexNow: sent ${request.urlList.length} URL(s) to ${endpoint} - HTTP ${result.status}` +
        (result.text ? ` ${result.text}` : "")
    );
    for (const url of request.urlList) console.log(`  ${url}`);
  }
  console.log("IndexNow: URLs received. Participating search engines share the list.");
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const key = readKey();

  if (options.mode === "check") {
    checkPublishList();
    const urls = sitemapUrls();
    console.log(`IndexNow: key file and ${urls.length} sitemap URLs are valid (${KEY_FILE})`);
    return;
  }

  let urls;
  if (options.mode === "all") {
    urls = sitemapUrls();
  } else if (options.mode === "push") {
    urls = keyChangedSince(options.pushBase) ? sitemapUrls() : changedUrls(options.pushBase);
    if (!urls.length) {
      console.log(`IndexNow: no public pages changed since ${options.pushBase}; nothing to send.`);
      return;
    }
  } else if (options.mode === "changed") {
    urls = changedUrls(options.changedBase);
    if (!urls.length) {
      console.log(`IndexNow: no public pages changed since ${options.changedBase}; nothing to send.`);
      return;
    }
  } else {
    urls = options.urls;
  }

  if (!options.dryRun && !options.skipWait) await waitForLiveKey(key);
  await submitUrls(urls, key, options.endpoint, options.dryRun);
}

main().catch((error) => {
  console.error(`IndexNow: ${error.message}`);
  process.exit(1);
});
