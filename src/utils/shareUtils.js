import { isLiveItem } from "./mediaUtils.js";

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export function sanitizeShareId(raw) {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (!trimmed || !SAFE_ID_REGEX.test(trimmed)) return null;
  return trimmed;
}

function getRootBaseUrl(baseLocation = null) {
  const loc =
    baseLocation ||
    (typeof window !== "undefined"
      ? window.location
      : { origin: "https://lacajitatv.com", pathname: "/" });

  const cleanPath = String(loc.pathname || "/")
    .replace(/\/index\.html$/i, "/")
    .replace(/\/s\/[^/]*$/i, "/")
    .replace(/\/?$/, "/");

  return `${loc.origin}${cleanPath}`;
}

/**
 * Resolves the best thumbnail / logo URL for a shared item or episode.
 */
export function getShareImageUrl(item, episode = null, baseLocation = null) {
  const rootBase = getRootBaseUrl(baseLocation);
  const targetEp = episode || item?.selectedEpisode || null;

  const rawImg =
    targetEp?.thumbnail ||
    item?.thumbnail ||
    item?.logoUrl ||
    item?.bannerUrl ||
    "";

  if (!rawImg) {
    return `${rootBase}icon-192.png`;
  }

  if (/^https?:\/\//i.test(rawImg)) {
    return rawImg;
  }

  const cleanRel = rawImg.replace(/^\.?\//, "");
  return `${rootBase}${cleanRel}`;
}

/**
 * Builds the direct SPA query-parameter URL (used for internal history sync
 * and as the redirect target of static/PHP Open Graph share pages).
 */
export function buildDirectAppUrl(item, episode = null, baseLocation = null) {
  const baseUrl = getRootBaseUrl(baseLocation);
  if (!item) return baseUrl;

  const params = new URLSearchParams();
  const targetEp = episode || item.selectedEpisode || null;

  if (item.is_series) {
    if (item.id !== undefined && item.id !== null) {
      params.set("series", String(item.id));
    }
    if (targetEp?.id !== undefined && targetEp?.id !== null) {
      params.set("ep", String(targetEp.id));
    }
  } else if (item.guideChannelId) {
    params.set("ch", String(item.guideChannelId));
    if (
      item.id !== undefined &&
      item.id !== null &&
      !String(item.id).startsWith("guide-ch-")
    ) {
      params.set("content", String(item.id));
    }
  } else if (item.id !== undefined && item.id !== null) {
    params.set("content", String(item.id));
  }

  const qs = params.toString();
  return qs ? `${baseUrl}?${qs}` : baseUrl;
}

/**
 * Generates the public shareable link pointing to the item's dedicated Open Graph
 * preview page (/s/<kind>-<id>.html) so social media platforms (WhatsApp, Facebook,
 * X, Telegram, iMessage) display the content's own logo/thumbnail card, and clicking
 * redirects immediately into the exact content inside the app.
 */
export function buildShareUrl(item, episode = null, baseLocation = null) {
  const baseUrl = getRootBaseUrl(baseLocation);
  if (!item) return baseUrl;

  const targetEp = episode || item.selectedEpisode || null;

  if (item.is_series && item.id !== undefined && item.id !== null) {
    const safeSeries = sanitizeShareId(item.id);
    if (!safeSeries) return buildDirectAppUrl(item, episode, baseLocation);
    const params = new URLSearchParams();
    if (targetEp?.id !== undefined && targetEp?.id !== null) {
      const safeEp = sanitizeShareId(targetEp.id);
      if (safeEp) params.set("ep", safeEp);
    }
    const qs = params.toString();
    return `${baseUrl}s/series-${encodeURIComponent(safeSeries)}.html${
      qs ? `?${qs}` : ""
    }`;
  }

  if (item.guideChannelId) {
    const safeCh = sanitizeShareId(item.guideChannelId);
    if (!safeCh) return buildDirectAppUrl(item, episode, baseLocation);
    const params = new URLSearchParams();
    if (
      item.id !== undefined &&
      item.id !== null &&
      !String(item.id).startsWith("guide-ch-")
    ) {
      const safeContent = sanitizeShareId(item.id);
      if (safeContent) params.set("content", safeContent);
    }
    const qs = params.toString();
    return `${baseUrl}s/ch-${encodeURIComponent(safeCh)}.html${
      qs ? `?${qs}` : ""
    }`;
  }

  if (item.id !== undefined && item.id !== null) {
    const safeId = sanitizeShareId(item.id);
    if (!safeId) return buildDirectAppUrl(item, episode, baseLocation);
    return `${baseUrl}s/content-${encodeURIComponent(safeId)}.html`;
  }

  return baseUrl;
}

/**
 * Parses incoming URL query parameters to check if the visitor opened a shared content link.
 */
export function parseShareParams(
  searchString = typeof window !== "undefined" ? window.location.search : ""
) {
  const params = new URLSearchParams(searchString || "");
  const seriesId = sanitizeShareId(params.get("series"));
  const episodeId = sanitizeShareId(params.get("ep"));
  const channelId = sanitizeShareId(params.get("ch"));
  const contentId = sanitizeShareId(params.get("content"));

  const hasDeepLink = Boolean(seriesId || channelId || contentId);

  return {
    hasDeepLink,
    seriesId,
    episodeId,
    channelId,
    contentId,
  };
}

/**
 * Builds human-readable title and share message for social networks.
 */
export function buildShareTitleAndText(item, episode = null) {
  if (!item) {
    return {
      displayTitle: "LaCajitaTV",
      shareText: "Disfruta televisión en vivo y series en LaCajitaTV",
    };
  }

  const targetEp = episode || item.selectedEpisode || null;

  if (item.is_series && targetEp) {
    const epPrefix = targetEp.episode_number
      ? `Cap. ${targetEp.episode_number}${targetEp.title ? ": " : ""}`
      : "";
    const epLabel = `${epPrefix}${targetEp.title || ""}`.trim();
    const displayTitle = epLabel ? `${item.title} — ${epLabel}` : item.title;
    return {
      displayTitle,
      shareText: `Mira "${displayTitle}" en LaCajitaTV`,
    };
  }

  if (item.currentProgramTitle) {
    const displayTitle = `${item.title} (${item.currentProgramTitle})`;
    return {
      displayTitle,
      shareText: `Mira en vivo "${displayTitle}" en LaCajitaTV`,
    };
  }

  const displayTitle = item.title || "LaCajitaTV";
  if (isLiveItem(item)) {
    return {
      displayTitle,
      shareText: `Mira en vivo "${displayTitle}" en LaCajitaTV`,
    };
  }

  return {
    displayTitle,
    shareText: `Mira "${displayTitle}" en LaCajitaTV`,
  };
}

/**
 * Generates direct share intent URLs for major social platforms.
 */
export function getSocialShareLinks(
  shareUrl,
  shareText,
  displayTitle = "LaCajitaTV"
) {
  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedText = encodeURIComponent(shareText);
  const encodedCombined = encodeURIComponent(`${shareText}\n${shareUrl}`);

  return {
    whatsapp: `https://api.whatsapp.com/send?text=${encodedCombined}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}`,
    x: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
    telegram: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
    email: `mailto:?subject=${encodeURIComponent(
      `${displayTitle} | LaCajitaTV`
    )}&body=${encodeURIComponent(`${shareText}\n\nVer ahora:\n${shareUrl}`)}`,
  };
}

/**
 * Copies text to clipboard using Clipboard API with a DOM fallback for HTTP/LAN contexts.
 */
export async function copyTextToClipboard(text) {
  if (!text) return false;

  try {
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }

  try {
    if (typeof document === "undefined") return false;
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return Boolean(ok);
  } catch {
    return false;
  }
}

function setMetaContent(selector, content) {
  if (typeof document === "undefined" || !content) return;
  const el = document.querySelector(selector);
  if (el) {
    el.setAttribute("content", content);
  }
}

/**
 * Updates browser address bar and live document Open Graph / Twitter meta tags
 * for the currently active content item.
 */
export function syncUrlWithItem(item, episode = null) {
  try {
    if (typeof window === "undefined") return;
    if (window.history?.replaceState) {
      const nextUrl = buildDirectAppUrl(item, episode, window.location);
      window.history.replaceState(null, "", nextUrl);
    }
    if (item && typeof document !== "undefined") {
      const { displayTitle, shareText } = buildShareTitleAndText(item, episode);
      const imageUrl = getShareImageUrl(item, episode, window.location);
      const description = item.description?.trim() || shareText;
      document.title = `${displayTitle} | LaCajitaTV`;
      setMetaContent('meta[property="og:title"]', `${displayTitle} | LaCajitaTV`);
      setMetaContent('meta[name="twitter:title"]', `${displayTitle} | LaCajitaTV`);
      setMetaContent('meta[property="og:description"]', description);
      setMetaContent('meta[name="twitter:description"]', description);
      setMetaContent('meta[property="og:image"]', imageUrl);
      setMetaContent('meta[name="twitter:image"]', imageUrl);
    }
  } catch {
    // Ignore history/DOM errors in restricted webviews
  }
}
