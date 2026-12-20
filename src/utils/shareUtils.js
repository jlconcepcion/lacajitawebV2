import { isLiveItem } from "./mediaUtils.js";

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export function sanitizeShareId(raw) {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (!trimmed || !SAFE_ID_REGEX.test(trimmed)) return null;
  return trimmed;
}

/**
 * Generates a direct deep-link URL pointing straight to the shared content item
 * (channel, movie/VOD, series, or specific episode).
 * Uses query parameters anchored to origin + pathname so links work identically
 * on localhost, GitHub Pages subpaths, and root domains (Doteasy) without 404s.
 */
export function buildShareUrl(item, episode = null, baseLocation = null) {
  const loc =
    baseLocation ||
    (typeof window !== "undefined"
      ? window.location
      : { origin: "https://lacajitatv.com", pathname: "/" });

  const baseUrl = `${loc.origin}${loc.pathname}`;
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
export function getSocialShareLinks(shareUrl, shareText, displayTitle = "LaCajitaTV") {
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

/**
 * Updates the browser URL bar silently with the active content's direct share URL.
 */
export function syncUrlWithItem(item, episode = null) {
  try {
    if (typeof window === "undefined" || !window.history?.replaceState) return;
    const nextUrl = buildShareUrl(item, episode, window.location);
    window.history.replaceState(null, "", nextUrl);
  } catch {
    // Ignore history errors in restricted webviews
  }
}
