import { describe, it, expect } from "vitest";
import { isLiveItem, getLiveChannels, getNextItemToPlay } from "./mediaUtils";

describe("mediaUtils", () => {
  describe("isLiveItem", () => {
    it("should return false for null or undefined", () => {
      expect(isLiveItem(null)).toBe(false);
      expect(isLiveItem(undefined)).toBe(false);
    });

    it("should identify item with type 'live_feed' as live", () => {
      expect(isLiveItem({ id: 1, type: "live_feed" })).toBe(true);
    });

    it("should identify item with is_live property as live", () => {
      expect(isLiveItem({ id: 2, is_live: true })).toBe(true);
    });

    it("should identify item with category containing 'Live' or 'En Vivo' as live", () => {
      expect(isLiveItem({ id: 3, category: "Canales en Vivo" })).toBe(true);
      expect(isLiveItem({ id: 4, category: "Live TV" })).toBe(true);
    });

    it("should return false for standard series or movie", () => {
      expect(isLiveItem({ id: 5, category: "Películas", is_series: false, duration: 3600 })).toBe(false);
      expect(isLiveItem({ id: 6, category: "Series", is_series: true })).toBe(false);
    });
  });

  describe("getLiveChannels", () => {
    it("should return empty array for null/undefined data", () => {
      expect(getLiveChannels(null)).toEqual([]);
      expect(getLiveChannels({})).toEqual([]);
    });

    it("should include data.liveFeed", () => {
      const data = {
        liveFeed: { id: 999, title: "Canal Principal" }
      };
      const result = getLiveChannels(data);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe(999);
    });

    it("should gather channels from live categories in data.categories", () => {
      const data = {
        liveFeed: { id: 999, title: "Canal Principal" },
        categories: [
          {
            name: "Canales en Vivo",
            content: [
              { id: 1001, title: "Canal Deportes" },
              { id: 1002, title: "Canal Noticias" }
            ]
          },
          {
            name: "Películas",
            content: [
              { id: 2001, title: "Película 1", duration: 7200 }
            ]
          }
        ]
      };
      const result = getLiveChannels(data);
      expect(result).toHaveLength(3);
      expect(result.map(c => c.id)).toEqual([999, 1001, 1002]);
    });

    it("should deduplicate channels with duplicate IDs", () => {
      const data = {
        liveFeed: { id: 999, title: "Canal Principal" },
        categories: [
          {
            name: "Live TV",
            content: [
              { id: 999, title: "Canal Principal Duplicado" },
              { id: 1001, title: "Canal 2" }
            ]
          }
        ]
      };
      const result = getLiveChannels(data);
      expect(result).toHaveLength(2);
      expect(result.map(c => c.id)).toEqual([999, 1001]);
    });
  });

  describe("getNextItemToPlay", () => {
    it("should return next episode for a series", () => {
      const currentItem = {
        id: 201,
        title: "Serie A",
        is_series: true,
        selectedEpisode: { id: 10, title: "Capítulo 1" }
      };
      const rowEpisodes = {
        201: [
          { id: 10, title: "Capítulo 1" },
          { id: 11, title: "Capítulo 2" }
        ]
      };

      const next = getNextItemToPlay(currentItem, {}, rowEpisodes);
      expect(next).not.toBeNull();
      expect(next.selectedEpisode.id).toBe(11);
    });

    it("should return next movie for a movie VOD item", () => {
      const currentItem = { id: 101, title: "Película 1", is_series: false };
      const data = {
        categories: [
          {
            name: "Películas",
            content: [
              { id: 101, title: "Película 1", is_series: false },
              { id: 102, title: "Película 2", is_series: false }
            ]
          }
        ]
      };

      const next = getNextItemToPlay(currentItem, data, {});
      expect(next).not.toBeNull();
      expect(next.id).toBe(102);
    });

    it("should return null for live streams", () => {
      const currentItem = { id: 999, title: "Canal Live", type: "live_feed" };
      expect(getNextItemToPlay(currentItem, {}, {})).toBeNull();
    });
  });
});
