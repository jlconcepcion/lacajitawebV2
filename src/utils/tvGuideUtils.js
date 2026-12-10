/**
 * Utilities for normalizing, scheduling, and playing TVAppBuilder TV Guide (EPG) channels.
 */

export function normalizeMediaUrl(url) {
  if (!url || typeof url !== "string") return "";
  return url.trim().replace(/\\/g, "/");
}

function normalizeNameKey(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function getProgramStart(program) {
  if (!program) return 0;
  const playStart = Number(program.playStart || 0);
  if (playStart > 0) return Math.floor(playStart);

  if (program.date && program.startTime) {
    const combined = Date.parse(`${program.date}T${program.startTime}`);
    if (!Number.isNaN(combined)) return Math.floor(combined / 1000);
  }

  const parsed = Date.parse(program.startTime || "");
  return Number.isNaN(parsed) ? 0 : Math.floor(parsed / 1000);
}

export function getProgramEnd(program) {
  if (!program) return 0;
  const start = getProgramStart(program);
  const duration = Number(program.playDuration || 0);
  if (start > 0 && duration > 0) {
    return start + Math.floor(duration);
  }

  if (program.date && program.endTime) {
    const combined = Date.parse(`${program.date}T${program.endTime}`);
    if (!Number.isNaN(combined)) return Math.floor(combined / 1000);
  }

  const parsed = Date.parse(program.endTime || "");
  return Number.isNaN(parsed) ? 0 : Math.floor(parsed / 1000);
}

export function getChannelNowAndNext(channel, nowUnix = Math.floor(Date.now() / 1000)) {
  const programs = Array.isArray(channel?.programs)
    ? channel.programs
        .filter((p) => p && !p.isGap)
        .slice()
        .sort((a, b) => getProgramStart(a) - getProgramStart(b))
    : [];

  let current = null;
  let next = null;

  for (const program of programs) {
    const start = getProgramStart(program);
    const end = getProgramEnd(program);
    if (!current && start <= nowUnix && end > nowUnix) {
      current = program;
    } else if (!next && start > nowUnix) {
      next = program;
    }
    if (current && next) break;
  }

  return { current, next };
}

export function formatGuideClock(unixSeconds) {
  if (!unixSeconds || unixSeconds <= 0) return "";
  return new Date(unixSeconds * 1000).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function resolveProgramMedia(program) {
  const content = program?.content || {};
  const contentType = String(content.contentType || program?.type || "");
  const hlsUrl = normalizeMediaUrl(content.hlsUrl || program?.stream_url || "");
  const mp4Url = normalizeMediaUrl(content.mp4Url || "");
  const fileUrl = normalizeMediaUrl(content.fileUrl || program?.file_url || "");

  const isFastLinear =
    contentType === "video" || (!hlsUrl && Boolean(mp4Url || fileUrl));

  const src = isFastLinear
    ? mp4Url || fileUrl || hlsUrl
    : hlsUrl || fileUrl || mp4Url;

  return {
    src,
    hlsUrl,
    mp4Url,
    fileUrl,
    isFastLinear,
    contentType: contentType || (isFastLinear ? "video" : "live_feed"),
  };
}

export function isChannelFastLinear(channel) {
  const programs = Array.isArray(channel?.programs) ? channel.programs : [];
  return programs.some((p) => p && !p.isGap && resolveProgramMedia(p).isFastLinear);
}

export function channelToPlayableItem(
  channel,
  targetProgram = null,
  nowUnix = Math.floor(Date.now() / 1000)
) {
  if (!channel) return null;

  const { current, next } = getChannelNowAndNext(channel, nowUnix);
  const validPrograms = (channel.programs || []).filter((p) => p && !p.isGap);
  const program = targetProgram || current || validPrograms[0] || null;
  const media = resolveProgramMedia(program);

  const startUnix = getProgramStart(program);
  const endUnix = getProgramEnd(program);

  const itemId = channel.feedItemId
    ? String(channel.feedItemId)
    : !media.isFastLinear && program?.contentId
    ? String(program.contentId)
    : `guide-ch-${channel.id}`;

  const channelName = channel.name || program?.title || "Canal En Vivo";
  const progTitle = program?.title || "";
  const hasDistinctProgramTitle =
    Boolean(progTitle) &&
    normalizeNameKey(progTitle) !== normalizeNameKey(channelName);

  const nextTitle = next?.title || "";
  const hasDistinctNextTitle =
    Boolean(nextTitle) &&
    normalizeNameKey(nextTitle) !== normalizeNameKey(channelName);

  return {
    id: itemId,
    guideChannelId: String(channel.id),
    channelNumber: channel.channelNumber ?? null,
    channelName,
    title: channelName,
    currentProgramTitle: hasDistinctProgramTitle ? progTitle : null,
    nextProgramTitle: hasDistinctNextTitle ? nextTitle : null,
    nextProgramStartUnix: next ? getProgramStart(next) : null,
    programStartUnix: startUnix || null,
    programEndUnix: endUnix || null,
    programRating: program?.rating || null,
    description:
      program?.description ||
      program?.content?.description ||
      channel.description ||
      "",
    thumbnail:
      channel.logoUrl ||
      program?.graphicUrl ||
      program?.content?.thumbnailUrl ||
      channel.bannerUrl ||
      channel.thumbnail ||
      "",
    bannerUrl: channel.bannerUrl || program?.graphicUrl || "",
    category: media.isFastLinear ? "Canal Lineal • Live TV" : "Live TV",
    type: "live_feed",
    is_live: true,
    is_series: false,
    is_fast_linear: media.isFastLinear,
    liveSeekStartUnix: media.isFastLinear && startUnix > 0 ? startUnix : null,
    liveProgramEndUnix: media.isFastLinear && endUnix > 0 ? endUnix : null,
    repeatIfShorter: Boolean(program?.repeatIfShorter),
    stream_url: media.isFastLinear ? "" : media.src,
    file_url: media.isFastLinear ? media.src : "",
    embed_url: channel.embed_url || program?.embed_url || "",
    vast_tag_url: program?.vastTagUrl || channel.vast_tag_url || "",
  };
}

/**
 * Merges TV Guide channels with any additional Live TV channels from feed.php
 * so every live channel is represented in the EPG Grid without duplicates.
 */
export function buildUnifiedGuideChannels(
  guideData,
  feedLiveChannels = [],
  nowUnix = Math.floor(Date.now() / 1000)
) {
  const rawGuideChannels = Array.isArray(guideData?.channels)
    ? guideData.channels
    : [];

  const feedById = new Map();
  const feedByStream = new Map();
  const feedByName = new Map();

  for (const item of feedLiveChannels || []) {
    if (!item) continue;
    if (item.id !== undefined && item.id !== null) {
      feedById.set(String(item.id), item);
    }
    const normStream = normalizeMediaUrl(item.stream_url || item.file_url || "");
    if (normStream) {
      feedByStream.set(normStream.toLowerCase(), item);
    }
    const normTitle = normalizeNameKey(item.title);
    if (normTitle) {
      feedByName.set(normTitle, item);
    }
  }

  const matchedFeedIds = new Set();
  let maxChannelNumber = 0;

  const unified = rawGuideChannels
    .slice()
    .sort((a, b) => (Number(a.channelNumber) || 9999) - (Number(b.channelNumber) || 9999))
    .map((ch) => {
      const chNum = Number(ch.channelNumber) || 0;
      if (chNum > maxChannelNumber) maxChannelNumber = chNum;

      let matchedFeed = feedByName.get(normalizeNameKey(ch.name)) || null;

      const normalizedPrograms = (ch.programs || []).map((p) => {
        if (!p) return p;
        if (!matchedFeed && p.contentId && feedById.has(String(p.contentId))) {
          matchedFeed = feedById.get(String(p.contentId));
        }
        const pHls = normalizeMediaUrl(p.content?.hlsUrl || "");
        if (!matchedFeed && pHls && feedByStream.has(pHls.toLowerCase())) {
          matchedFeed = feedByStream.get(pHls.toLowerCase());
        }
        return {
          ...p,
          content: p.content
            ? {
                ...p.content,
                hlsUrl: pHls,
                mp4Url: normalizeMediaUrl(p.content.mp4Url || ""),
                fileUrl: normalizeMediaUrl(p.content.fileUrl || ""),
              }
            : p.content,
        };
      });

      if (matchedFeed && matchedFeed.id !== undefined && matchedFeed.id !== null) {
        matchedFeedIds.add(String(matchedFeed.id));
      }

      const fast = isChannelFastLinear({ ...ch, programs: normalizedPrograms });

      return {
        ...ch,
        programs: normalizedPrograms,
        isFastLinear: fast,
        feedItemId:
          !fast && matchedFeed?.id !== undefined ? String(matchedFeed.id) : null,
        description: ch.description || matchedFeed?.description || "",
        vast_tag_url: ch.vast_tag_url || matchedFeed?.vast_tag_url || "",
      };
    });

  // Synthetic 48-hour continuous window around nowUnix for extra feed-only live channels
  const windowAnchor = Math.floor(nowUnix / 86400) * 86400 - 43200;
  const syntheticDuration = 86400 * 3;

  for (const item of feedLiveChannels || []) {
    if (!item || item.id === undefined || item.id === null) continue;
    const idStr = String(item.id);
    if (matchedFeedIds.has(idStr)) continue;

    const normStream = normalizeMediaUrl(item.stream_url || item.file_url || "");
    const alreadyByStream = unified.some((ch) =>
      (ch.programs || []).some(
        (p) =>
          normStream &&
          normalizeMediaUrl(p.content?.hlsUrl || "").toLowerCase() ===
            normStream.toLowerCase()
      )
    );
    if (alreadyByStream) continue;

    maxChannelNumber += 1;
    unified.push({
      id: `feed-${idStr}`,
      feedItemId: idStr,
      channelNumber: maxChannelNumber,
      name: item.title || `Canal ${maxChannelNumber}`,
      logoUrl: item.thumbnail || "",
      bannerUrl: item.thumbnail || "",
      description: item.description || "",
      embed_url: item.embed_url || "",
      vast_tag_url: item.vast_tag_url || "",
      isFastLinear: false,
      programs: [
        {
          id: `live-247-${idStr}`,
          title: item.title || "Transmisión En Vivo",
          description: item.description || "Señal continua 24/7 en vivo",
          graphicUrl: item.thumbnail || "",
          playStart: windowAnchor,
          playDuration: syntheticDuration,
          contentId: idStr,
          vastTagUrl: item.vast_tag_url || "",
          isLocked: false,
          content: {
            id: idStr,
            title: item.title || "Transmisión En Vivo",
            description: item.description || "",
            thumbnailUrl: item.thumbnail || "",
            contentType: "live_feed",
            hlsUrl: normStream,
            mp4Url: "",
            fileUrl: "",
            duration: 0,
          },
        },
      ],
    });
  }

  return unified;
}
