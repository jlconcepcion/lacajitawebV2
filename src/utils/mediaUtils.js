/**
 * Utility functions for handling media items and live TV channel extraction.
 */

/**
 * Determines if a media item is a live stream or channel.
 * @param {Object} item - Media item object
 * @returns {boolean} True if the item is a live stream or channel
 */
export function isLiveItem(item) {
  if (!item) return false;
  if (item.type === "live_feed" || item.type === "live" || item.is_live === true) {
    return true;
  }
  const cat = String(item.category || "").toLowerCase();
  if (
    cat.includes("live") ||
    cat.includes("en vivo") ||
    cat.includes("transmision") ||
    cat.includes("transmisión") ||
    cat.includes("canal")
  ) {
    return true;
  }
  if (
    !item.is_series &&
    (!item.duration || item.duration <= 0) &&
    (item.stream_url || item.embed_url || item.file_url)
  ) {
    return true;
  }
  return false;
}

/**
 * Extracts all live TV channels from the feed data.
 * @param {Object} data - Feed data object
 * @returns {Array} List of deduplicated live channel media items
 */
export function getLiveChannels(data) {
  if (!data) return [];
  const channels = [];

  // 1. Primary liveFeed object
  if (data.liveFeed) {
    channels.push({
      ...data.liveFeed,
      category: data.liveFeed.category || "Live TV",
    });
  }

  // 2. Explicit liveChannels array if present
  if (Array.isArray(data.liveChannels)) {
    for (const item of data.liveChannels) {
      if (item) {
        channels.push({
          ...item,
          category: item.category || "Live TV",
        });
      }
    }
  }

  // 3. Search categories for live categories or live items
  if (Array.isArray(data.categories)) {
    for (const category of data.categories) {
      const catNameLower = String(category.name || "").toLowerCase();
      const isLiveCategory =
        catNameLower.includes("live") ||
        catNameLower.includes("en vivo") ||
        catNameLower.includes("transmision") ||
        catNameLower.includes("transmisión") ||
        catNameLower.includes("canal");

      if (Array.isArray(category.content)) {
        for (const item of category.content) {
          if (item && (isLiveCategory || isLiveItem(item))) {
            const enhancedItem = item.category
              ? item
              : { ...item, category: category.name };
            channels.push(enhancedItem);
          }
        }
      }
    }
  }

  // Deduplicate items by item ID
  const seenIds = new Set();
  return channels.filter((item) => {
    if (!item || item.id === undefined || item.id === null) return false;
    const idKey = String(item.id);
    if (seenIds.has(idKey)) return false;
    seenIds.add(idKey);
    return true;
  });
}

/**
 * Resolves the next media item to play automatically (Series episode or Movie/VOD item).
 * Returns null for live feeds or when no further content is available.
 * @param {Object} currentItem 
 * @param {Object} data 
 * @param {Object} rowEpisodes 
 * @returns {Object|null}
 */
export function getNextItemToPlay(currentItem, data, rowEpisodes = {}) {
  if (!currentItem) return null;

  // Live items do not auto-advance
  if (isLiveItem(currentItem)) return null;

  // Case A: Series item with a selected episode
  if (currentItem.is_series && currentItem.selectedEpisode) {
    const eps = rowEpisodes[currentItem.id] || [];
    if (eps.length > 0) {
      const currentIdx = eps.findIndex(
        (ep) => String(ep.id) === String(currentItem.selectedEpisode.id)
      );
      if (currentIdx >= 0 && currentIdx < eps.length - 1) {
        return {
          ...currentItem,
          selectedEpisode: eps[currentIdx + 1],
        };
      }
    }
    return null;
  }

  // Case B: Movie or VOD item (non-series)
  if (!currentItem.is_series && data?.categories) {
    const allItems = data.categories.flatMap((cat) => cat.content || []);
    const currentIdx = allItems.findIndex(
      (item) => String(item.id) === String(currentItem.id)
    );
    if (currentIdx >= 0 && currentIdx < allItems.length - 1) {
      const nextMedia = allItems[currentIdx + 1];
      if (isLiveItem(nextMedia)) return null;

      if (nextMedia.is_series) {
        const eps = rowEpisodes[nextMedia.id] || [];
        return eps.length > 0
          ? { ...nextMedia, selectedEpisode: eps[0] }
          : nextMedia;
      }
      return nextMedia;
    }
  }

  return null;
}
