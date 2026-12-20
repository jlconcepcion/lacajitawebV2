/**
 * Post-build static Open Graph share page generator (`dist/s/*.html` & `dist/404.html`).
 *
 * Fetches the active catalog (`feed.php` + `tv-guide`) at build time and writes
 * lightweight static HTML preview files with each channel/series/VOD item's own
 * logo/thumbnail (`og:image`, `twitter:image`), title, and description so social
 * networks (WhatsApp, Facebook, X, Telegram, iMessage) render the content's real
 * thumbnail even on static hosts like GitHub Pages, while immediately redirecting
 * human visitors into the exact shared item in the SPA.
 *
 * Fails open gracefully (exit 0) if run in an offline test environment.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const SHARE_DIR = path.join(DIST_DIR, "s");

const API_BASE =
  process.env.VITE_API_BASE || "https://tvappbuilder.com/API/V1/embed";
const API_ROOT = API_BASE.replace(/\/embed\/?$/, "");
const APP_ID = process.env.VITE_APP_ID || "141";
const GUIDE_CHANNEL = process.env.VITE_TV_GUIDE_CHANNEL || "186";

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function cleanText(str, fallback = "") {
  const cleaned = String(str || "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || fallback;
}

function cleanImageUrl(url) {
  if (!url) return "";
  return String(url).trim().replace(/\\/g, "/");
}

function buildShareHtml({ param, id, title, description, imageUrl }) {
  const fullTitle = `${cleanText(title, "LaCajitaTV")} | LaCajitaTV`;
  const fullDesc = cleanText(
    description,
    `Mira "${cleanText(title, "LaCajitaTV")}" en LaCajitaTV`
  );
  const safeImg = cleanImageUrl(imageUrl) || "../icon-192.png";

  const eTitle = escapeHtml(fullTitle);
  const eDesc = escapeHtml(fullDesc);
  const eImg = escapeHtml(safeImg);
  const eParam = escapeHtml(param);
  const eId = escapeHtml(id);

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: http: data:;" />
    <title>${eTitle}</title>
    <meta name="description" content="${eDesc}" />
    <meta property="og:type" content="video.other" />
    <meta property="og:site_name" content="LaCajitaTV" />
    <meta property="og:title" content="${eTitle}" />
    <meta property="og:description" content="${eDesc}" />
    <meta property="og:image" content="${eImg}" />
    <meta property="og:image:secure_url" content="${eImg}" />
    <meta property="og:image:alt" content="${eTitle}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${eTitle}" />
    <meta name="twitter:description" content="${eDesc}" />
    <meta name="twitter:image" content="${eImg}" />
    <script src="./redirect.js" data-param="${eParam}" data-id="${eId}"></script>
  </head>
  <body style="background:#120a1c;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
    <noscript>
      <a href="../?${eParam}=${eId}" style="color:#d8b4fe;">Abrir ${eTitle}</a>
    </noscript>
  </body>
</html>
`;
}

function writeGitHubPages404Fallback() {
  const redirect404Js = `(function () {
  var path = window.location.pathname || "";
  var m = path.match(/\\/s\\/(series|ch|content)-([a-zA-Z0-9_-]+)\\.html$/i);
  if (m) {
    var kind = m[1].toLowerCase();
    var id = m[2];
    var q = new URLSearchParams(window.location.search || "");
    q.set(kind, id);
    var rootPath = path.replace(/\\/s\\/[^/]+$/, "/");
    window.location.replace(rootPath + "?" + q.toString());
  }
})();
`;

  const html404 = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';" />
    <title>LaCajitaTV</title>
    <script src="./404-redirect.js"></script>
  </head>
  <body style="background:#120a1c;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
    <p><a href="./" style="color:#d8b4fe;">Ir a LaCajitaTV</a></p>
  </body>
</html>
`;

  fs.writeFileSync(path.join(DIST_DIR, "404-redirect.js"), redirect404Js, "utf8");
  fs.writeFileSync(path.join(DIST_DIR, "404.html"), html404, "utf8");
}

async function fetchJsonWithTimeout(url, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  if (!fs.existsSync(DIST_DIR)) {
    return;
  }

  fs.mkdirSync(SHARE_DIR, { recursive: true });
  writeGitHubPages404Fallback();

  const [feed, guide] = await Promise.all([
    fetchJsonWithTimeout(
      `${API_BASE}/feed.php?include_live=true&church=${encodeURIComponent(APP_ID)}`
    ),
    fetchJsonWithTimeout(
      `${API_ROOT}/tv-guide/${encodeURIComponent(GUIDE_CHANNEL)}?days=2`
    ),
  ]);

  let count = 0;
  const safeIdRe = /^[a-zA-Z0-9_-]{1,64}$/;

  if (feed) {
    const items = [
      ...(feed.liveFeed ? [feed.liveFeed] : []),
      ...((feed.categories || []).flatMap((c) => c.content || [])),
    ];

    const seenFeed = new Set();
    for (const item of items) {
      if (!item || item.id === undefined || item.id === null) continue;
      const id = String(item.id).trim();
      if (!safeIdRe.test(id) || seenFeed.has(id)) continue;
      seenFeed.add(id);

      const isSeries = Boolean(item.is_series);
      const param = isSeries ? "series" : "content";
      const fileName = `${param}-${id}.html`;
      const html = buildShareHtml({
        param,
        id,
        title: item.title,
        description:
          item.description ||
          (isSeries
            ? `Disfruta la serie "${item.title}" en LaCajitaTV`
            : `Mira "${item.title}" en LaCajitaTV`),
        imageUrl: item.thumbnail,
      });

      fs.writeFileSync(path.join(SHARE_DIR, fileName), html, "utf8");
      count += 1;

      // Also write synthetic feed-<id> channel page for extra live channels merged into TV Guide
      if (!isSeries) {
        const feedChId = `feed-${id}`;
        const chHtml = buildShareHtml({
          param: "ch",
          id: feedChId,
          title: `En Vivo: ${item.title}`,
          description:
            item.description || `Mira en vivo "${item.title}" en LaCajitaTV`,
          imageUrl: item.thumbnail,
        });
        fs.writeFileSync(path.join(SHARE_DIR, `ch-${feedChId}.html`), chHtml, "utf8");
        count += 1;
      }
    }
  }

  if (guide && Array.isArray(guide.channels)) {
    for (const ch of guide.channels) {
      if (!ch || ch.id === undefined || ch.id === null) continue;
      const id = String(ch.id).trim();
      if (!safeIdRe.test(id)) continue;

      const progThumb =
        ch.programs?.[0]?.graphicUrl ||
        ch.programs?.[0]?.content?.thumbnailUrl ||
        "";
      const imageUrl = ch.logoUrl || ch.bannerUrl || progThumb;
      const html = buildShareHtml({
        param: "ch",
        id,
        title: `En Vivo: ${ch.name || `Canal ${ch.channelNumber || id}`}`,
        description:
          ch.description ||
          `Sintoniza en vivo "${ch.name || "LaCajitaTV"}" en LaCajitaTV`,
        imageUrl,
      });

      fs.writeFileSync(path.join(SHARE_DIR, `ch-${id}.html`), html, "utf8");
      count += 1;
    }
  }

  console.log(
    count > 0
      ? `✓ Generated ${count} Open Graph content share pages in dist/s/`
      : "ℹ Skipped remote Open Graph share pre-generation (offline environment); 404/PHP fallbacks active."
  );
}

main();
