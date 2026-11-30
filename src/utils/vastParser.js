import { logger } from "./logger.js";

/**
 * Parses time format HH:MM:SS or HH:MM:SS.mmm into seconds.
 * @param {string} timeStr 
 * @param {number} [totalDuration] - Optional duration for percentage calculation (e.g. "10%")
 * @returns {number|null} seconds
 */
export function parseTimeOffset(timeStr, totalDuration = 0) {
  if (!timeStr || typeof timeStr !== "string") return null;
  const trimmed = timeStr.trim();

  // Percentage format: "20%"
  if (trimmed.endsWith("%")) {
    const pct = parseFloat(trimmed.slice(0, -1));
    if (!isNaN(pct) && totalDuration > 0) {
      return (pct / 100) * totalDuration;
    }
  }

  // HH:MM:SS or HH:MM:SS.mmm
  const parts = trimmed.split(":");
  if (parts.length === 3) {
    const hours = parseFloat(parts[0]) || 0;
    const minutes = parseFloat(parts[1]) || 0;
    const seconds = parseFloat(parts[2]) || 0;
    return hours * 3600 + minutes * 60 + seconds;
  }
  if (parts.length === 2) {
    const minutes = parseFloat(parts[0]) || 0;
    const seconds = parseFloat(parts[1]) || 0;
    return minutes * 60 + seconds;
  }
  const numeric = parseFloat(trimmed);
  return isNaN(numeric) ? null : numeric;
}

/**
 * Sends a tracking URL ping safely.
 * @param {string} url 
 */
export function sendTrackingPing(url) {
  if (!url || typeof url !== "string") return;
  const cleanUrl = url.trim();
  if (!cleanUrl || !cleanUrl.startsWith("http")) return;

  try {
    if (typeof navigator !== "undefined" && navigator.sendBeacon) {
      const sent = navigator.sendBeacon(cleanUrl);
      if (sent) return;
    }
  } catch (e) {
    // Fallback to fetch
  }

  try {
    fetch(cleanUrl, {
      method: "GET",
      mode: "no-cors",
      cache: "no-cache",
      credentials: "omit",
      keepalive: true,
    }).catch((err) => {
      logger.warn("VAST tracking ping error:", cleanUrl, err);
    });
  } catch (err) {
    logger.warn("VAST tracking ping dispatch error:", cleanUrl, err);
  }
}

/**
 * Parses VAST XML string into structured Ad data.
 * @param {string} xmlString 
 * @returns {Object|null}
 */
export function parseVastXml(xmlString) {
  if (!xmlString || typeof xmlString !== "string") return null;

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlString, "application/xml");

    // Check for parse errors
    const parseError = doc.querySelector("parsererror");
    if (parseError) {
      logger.warn("VAST XML parsing error:", parseError.textContent);
      return null;
    }

    const inline = doc.querySelector("InLine");
    if (!inline) {
      // Wrapper or empty Ad
      const wrapper = doc.querySelector("Wrapper");
      if (wrapper) {
        logger.warn("VAST Wrapper format encountered; unsupported in direct player");
      }
      return null;
    }

    // Title & AdSystem
    const title = inline.querySelector("AdTitle")?.textContent?.trim() || "Publicidad";
    const adSystem = inline.querySelector("AdSystem")?.textContent?.trim() || "";

    // Impressions
    const impressionEls = inline.querySelectorAll("Impression");
    const impressions = Array.from(impressionEls)
      .map((el) => el.textContent?.trim())
      .filter((url) => !!url && url.startsWith("http"));

    // Linear Ad Creative
    const linear = inline.querySelector("Linear");
    if (!linear) {
      return null;
    }

    // Duration
    const durationStr = linear.querySelector("Duration")?.textContent?.trim();
    const duration = parseTimeOffset(durationStr) || 0;

    // Skip offset
    const skipOffsetAttr = linear.getAttribute("skipoffset");
    let skipOffset = parseTimeOffset(skipOffsetAttr, duration);
    if (skipOffset === null) {
      // Default fallback if no skip offset is specified: default 5s if ad is longer than 10s
      skipOffset = duration > 10 ? 5 : null;
    }

    // Tracking events
    const trackingNodes = linear.querySelectorAll("TrackingEvents Tracking");
    const trackingEvents = {};
    trackingNodes.forEach((node) => {
      const eventName = node.getAttribute("event");
      const url = node.textContent?.trim();
      if (eventName && url && url.startsWith("http")) {
        if (!trackingEvents[eventName]) {
          trackingEvents[eventName] = [];
        }
        trackingEvents[eventName].push(url);
      }
    });

    // VideoClicks
    const clickThrough = linear.querySelector("VideoClicks ClickThrough")?.textContent?.trim() || null;
    const clickTrackingNodes = linear.querySelectorAll("VideoClicks ClickTracking");
    const clickTracking = Array.from(clickTrackingNodes)
      .map((el) => el.textContent?.trim())
      .filter((url) => !!url && url.startsWith("http"));

    // MediaFiles
    const mediaFileNodes = linear.querySelectorAll("MediaFiles MediaFile");
    const mediaFiles = [];
    mediaFileNodes.forEach((node) => {
      const src = node.textContent?.trim();
      if (!src || !src.startsWith("http")) return;

      const type = (node.getAttribute("type") || "").toLowerCase();
      const bitrate = parseInt(node.getAttribute("bitrate") || "0", 10);
      const width = parseInt(node.getAttribute("width") || "0", 10);
      const height = parseInt(node.getAttribute("height") || "0", 10);

      mediaFiles.push({ src, type, bitrate, width, height });
    });

    if (mediaFiles.length === 0) {
      return null;
    }

    // Choose best media file (prefer mp4, then webm, then progressive)
    const preferredMedia =
      mediaFiles.find((m) => m.type.includes("mp4") || m.src.includes(".mp4")) ||
      mediaFiles.find((m) => m.type.includes("webm") || m.src.includes(".webm")) ||
      mediaFiles[0];

    return {
      title,
      adSystem,
      duration,
      skipOffset,
      mediaUrl: preferredMedia.src,
      mediaType: preferredMedia.type,
      impressions,
      trackingEvents,
      clickThrough: clickThrough && clickThrough.startsWith("http") ? clickThrough : null,
      clickTracking,
    };
  } catch (err) {
    logger.error("Failed to parse VAST XML", err);
    return null;
  }
}

/**
 * Fetches and parses VAST XML from a given URL with timeout.
 * @param {string} url 
 * @param {number} [timeoutMs=6000]
 * @returns {Promise<Object|null>}
 */
export async function fetchAndParseVast(url, timeoutMs = 6000) {
  if (!url || typeof url !== "string" || !url.startsWith("http")) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/xml, text/xml, */*",
      },
    });

    if (!res.ok) {
      logger.warn(`VAST fetch failed HTTP ${res.status} for ${url}`);
      return null;
    }

    const xml = await res.text();
    return parseVastXml(xml);
  } catch (err) {
    logger.warn(`VAST fetch error: ${err.message}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
