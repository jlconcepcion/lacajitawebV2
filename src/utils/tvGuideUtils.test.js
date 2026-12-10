import { describe, it, expect } from "vitest";
import {
  normalizeMediaUrl,
  getProgramStart,
  getProgramEnd,
  getChannelNowAndNext,
  channelToPlayableItem,
  buildUnifiedGuideChannels,
} from "./tvGuideUtils.js";

describe("tvGuideUtils", () => {
  it("normalizes escaped backslashes in media URLs", () => {
    expect(
      normalizeMediaUrl(
        "https:\\\\vod2live.univtec.com\\manifest\\4c41c0d8.m3u8"
      )
    ).toBe("https://vod2live.univtec.com/manifest/4c41c0d8.m3u8");
  });

  it("computes program start, end, current and next slots accurately", () => {
    const channel = {
      id: 23,
      channelNumber: 16,
      name: "Hablemos",
      programs: [
        {
          id: "p1",
          title: "Caregiver Institute",
          playStart: 1000,
          playDuration: 600,
          content: { contentType: "video", mp4Url: "https://cdn.test/1.mp4" },
        },
        {
          id: "p2",
          title: "Depresion Postparto",
          playStart: 1600,
          playDuration: 1200,
          content: { contentType: "video", mp4Url: "https://cdn.test/2.mp4" },
        },
      ],
    };

    expect(getProgramStart(channel.programs[0])).toBe(1000);
    expect(getProgramEnd(channel.programs[0])).toBe(1600);

    const { current, next } = getChannelNowAndNext(channel, 1300);
    expect(current?.id).toBe("p1");
    expect(next?.id).toBe("p2");
  });

  it("maps FAST linear channels with liveSeekStartUnix and distinct program title", () => {
    const fastChannel = {
      id: 23,
      channelNumber: 16,
      name: "Hablemos",
      logoUrl: "https://cdn.test/logo.jpg",
      programs: [
        {
          id: "p1",
          title: "Caregiver Institute",
          description: "Program info",
          playStart: 2000,
          playDuration: 600,
          repeatIfShorter: true,
          content: {
            contentType: "video",
            mp4Url: "https://cdn.test/ep1.mp4",
          },
        },
        {
          id: "p2",
          title: "Siguiente Show",
          playStart: 2600,
          playDuration: 600,
          content: {
            contentType: "video",
            mp4Url: "https://cdn.test/ep2.mp4",
          },
        },
      ],
    };

    const item = channelToPlayableItem(fastChannel, null, 2250);
    expect(item.id).toBe("guide-ch-23");
    expect(item.title).toBe("Hablemos");
    expect(item.currentProgramTitle).toBe("Caregiver Institute");
    expect(item.nextProgramTitle).toBe("Siguiente Show");
    expect(item.is_live).toBe(true);
    expect(item.is_fast_linear).toBe(true);
    expect(item.liveSeekStartUnix).toBe(2000);
    expect(item.liveProgramEndUnix).toBe(2600);
    expect(item.file_url).toBe("https://cdn.test/ep1.mp4");
    expect(item.stream_url).toBe("");
  });

  it("merges TV Guide channels with extra feed.php Live TV channels without duplicating overlapping ones", () => {
    const guideData = {
      channels: [
        {
          id: 22,
          channelNumber: 1,
          name: "OLM TV",
          logoUrl: "https://cdn.test/olm.jpg",
          programs: [
            {
              id: "olm-slot",
              title: "OLM TV",
              playStart: 1000,
              playDuration: 86400,
              contentId: "533",
              content: {
                contentType: "live_feed",
                hlsUrl: "https://cdn.test/olm.m3u8",
              },
            },
          ],
        },
      ],
    };

    const feedChannels = [
      {
        id: "533",
        title: "OLM TV",
        stream_url: "https://cdn.test/olm.m3u8",
        vast_tag_url: "https://ads.test/vast.xml",
      },
      {
        id: "26288",
        title: "La Descarga TV",
        stream_url: "https://cdn.test/descarga.m3u8",
        thumbnail: "https://cdn.test/descarga.jpg",
      },
    ];

    const unified = buildUnifiedGuideChannels(guideData, feedChannels, 2000);
    expect(unified).toHaveLength(2);
    expect(unified[0].name).toBe("OLM TV");
    expect(unified[0].feedItemId).toBe("533");
    expect(unified[0].vast_tag_url).toBe("https://ads.test/vast.xml");

    expect(unified[1].name).toBe("La Descarga TV");
    expect(unified[1].channelNumber).toBe(2);

    const playableOlm = channelToPlayableItem(unified[0], null, 2000);
    expect(playableOlm.id).toBe("533");
    expect(playableOlm.stream_url).toBe("https://cdn.test/olm.m3u8");
    expect(playableOlm.is_fast_linear).toBe(false);
  });
});
