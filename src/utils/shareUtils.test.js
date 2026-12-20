import { describe, it, expect, vi } from "vitest";
import {
  sanitizeShareId,
  buildShareUrl,
  buildDirectAppUrl,
  getShareImageUrl,
  parseShareParams,
  buildShareTitleAndText,
  getSocialShareLinks,
  copyTextToClipboard,
} from "./shareUtils.js";

const MOCK_LOC = {
  origin: "https://jlconcepcion.github.io",
  pathname: "/lacajitawebV2/",
};

describe("shareUtils", () => {
  it("builds Open Graph share URLs (/s/*.html) and direct SPA URLs", () => {
    const seriesItem = {
      id: "48146",
      title: "Hablemos",
      is_series: true,
      thumbnail: "https://cdn.test/hablemos-thumb.jpg",
      selectedEpisode: { id: "991", episode_number: 3, title: "Salud Mental" },
    };
    expect(buildShareUrl(seriesItem, null, MOCK_LOC)).toBe(
      "https://jlconcepcion.github.io/lacajitawebV2/s/series-48146.html?ep=991"
    );
    expect(buildDirectAppUrl(seriesItem, null, MOCK_LOC)).toBe(
      "https://jlconcepcion.github.io/lacajitawebV2/?series=48146&ep=991"
    );
    expect(getShareImageUrl(seriesItem, null, MOCK_LOC)).toBe(
      "https://cdn.test/hablemos-thumb.jpg"
    );

    const fastCh = {
      id: "guide-ch-23",
      guideChannelId: "23",
      title: "Hablemos TV",
      is_live: true,
    };
    expect(buildShareUrl(fastCh, null, MOCK_LOC)).toBe(
      "https://jlconcepcion.github.io/lacajitawebV2/s/ch-23.html"
    );
    expect(getShareImageUrl(fastCh, null, MOCK_LOC)).toBe(
      "https://jlconcepcion.github.io/lacajitawebV2/icon-192.png"
    );

    const guideLive = {
      id: "533",
      guideChannelId: "22",
      title: "OLM TV",
      is_live: true,
    };
    expect(buildShareUrl(guideLive, null, MOCK_LOC)).toBe(
      "https://jlconcepcion.github.io/lacajitawebV2/s/ch-22.html?content=533"
    );
  });

  it("parses valid deep-link query params and rejects unsafe inputs", () => {
    expect(parseShareParams("?series=48146&ep=991")).toEqual({
      hasDeepLink: true,
      seriesId: "48146",
      episodeId: "991",
      channelId: null,
      contentId: null,
    });

    expect(parseShareParams("?series=<script>alert(1)</script>")).toEqual({
      hasDeepLink: false,
      seriesId: null,
      episodeId: null,
      channelId: null,
      contentId: null,
    });

    expect(sanitizeShareId("guide-ch-23")).toBe("guide-ch-23");
    expect(sanitizeShareId("bad/../../id")).toBeNull();
  });

  it("formats share text and social intent links properly", () => {
    const item = {
      id: "48146",
      title: "Hablemos",
      is_series: true,
      selectedEpisode: { id: "991", episode_number: 2, title: "Entrevista" },
    };

    const { displayTitle, shareText } = buildShareTitleAndText(item);
    expect(displayTitle).toBe("Hablemos — Cap. 2: Entrevista");
    expect(shareText).toContain("LaCajitaTV");

    const url = "https://lacajitatv.com/s/series-48146.html?ep=991";
    const links = getSocialShareLinks(url, shareText, displayTitle);
    expect(links.whatsapp).toContain("api.whatsapp.com/send");
    expect(links.facebook).toContain("facebook.com/sharer");
    expect(links.x).toContain("twitter.com/intent/tweet");
    expect(links.telegram).toContain("t.me/share/url");
    expect(links.email).toContain("mailto:");
  });

  it("copies text via navigator.clipboard.writeText", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    const ok = await copyTextToClipboard("https://lacajitatv.com/s/ch-22.html");
    expect(ok).toBe(true);
    expect(writeText).toHaveBeenCalledWith("https://lacajitatv.com/s/ch-22.html");
  });
});
