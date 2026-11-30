import { describe, it, expect, vi, beforeEach } from "vitest";
import { parseTimeOffset, parseVastXml, sendTrackingPing } from "./vastParser.js";

const SAMPLE_VAST_XML = `<?xml version="1.0" encoding="UTF-8"?>
<VAST version="3.0">
    <Ad id="ad-test-1">
        <InLine>
            <AdSystem version="1.0">TVAppBuilder VAST</AdSystem>
            <AdTitle>Test Pre-roll</AdTitle>
            <Impression><![CDATA[https://example.com/track?event=impression]]></Impression>
            <Creatives>
                <Creative id="creative-1">
                    <Linear skipoffset="00:00:05">
                        <Duration>00:00:30</Duration>
                        <TrackingEvents>
                            <Tracking event="start"><![CDATA[https://example.com/track?event=start]]></Tracking>
                            <Tracking event="firstQuartile"><![CDATA[https://example.com/track?event=firstQuartile]]></Tracking>
                            <Tracking event="midpoint"><![CDATA[https://example.com/track?event=midpoint]]></Tracking>
                            <Tracking event="thirdQuartile"><![CDATA[https://example.com/track?event=thirdQuartile]]></Tracking>
                            <Tracking event="complete"><![CDATA[https://example.com/track?event=complete]]></Tracking>
                        </TrackingEvents>
                        <VideoClicks>
                            <ClickThrough><![CDATA[https://example.com/advertiser]]></ClickThrough>
                            <ClickTracking><![CDATA[https://example.com/track?event=click]]></ClickTracking>
                        </VideoClicks>
                        <MediaFiles>
                            <MediaFile id="media-1" delivery="progressive" type="video/mp4" bitrate="2500" width="1920" height="1080">
                                <![CDATA[https://example.com/ad-video.mp4]]>
                            </MediaFile>
                        </MediaFiles>
                    </Linear>
                </Creative>
            </Creatives>
        </InLine>
    </Ad>
</VAST>`;

describe("vastParser", () => {
  describe("parseTimeOffset", () => {
    it("parses HH:MM:SS format", () => {
      expect(parseTimeOffset("00:00:05")).toBe(5);
      expect(parseTimeOffset("00:01:30")).toBe(90);
      expect(parseTimeOffset("01:00:00")).toBe(3600);
    });

    it("parses MM:SS format", () => {
      expect(parseTimeOffset("00:15")).toBe(15);
      expect(parseTimeOffset("02:00")).toBe(120);
    });

    it("parses percentage format with duration", () => {
      expect(parseTimeOffset("20%", 50)).toBe(10);
      expect(parseTimeOffset("50%", 30)).toBe(15);
    });

    it("handles invalid or empty inputs", () => {
      expect(parseTimeOffset(null)).toBeNull();
      expect(parseTimeOffset("")).toBeNull();
      expect(parseTimeOffset("abc")).toBeNull();
    });
  });

  describe("parseVastXml", () => {
    it("correctly parses valid VAST 3.0 Linear ad", () => {
      const parsed = parseVastXml(SAMPLE_VAST_XML);
      expect(parsed).not.toBeNull();
      expect(parsed.title).toBe("Test Pre-roll");
      expect(parsed.duration).toBe(30);
      expect(parsed.skipOffset).toBe(5);
      expect(parsed.mediaUrl).toBe("https://example.com/ad-video.mp4");
      expect(parsed.impressions).toEqual(["https://example.com/track?event=impression"]);
      expect(parsed.clickThrough).toBe("https://example.com/advertiser");
      expect(parsed.clickTracking).toEqual(["https://example.com/track?event=click"]);
      expect(parsed.trackingEvents.start).toEqual(["https://example.com/track?event=start"]);
      expect(parsed.trackingEvents.complete).toEqual(["https://example.com/track?event=complete"]);
    });

    it("returns null for invalid or empty XML", () => {
      expect(parseVastXml("")).toBeNull();
      expect(parseVastXml("<VAST></VAST>")).toBeNull();
      expect(parseVastXml("not xml content")).toBeNull();
    });
  });

  describe("sendTrackingPing", () => {
    beforeEach(() => {
      vi.restoreAllMocks();
    });

    it("sends ping via navigator.sendBeacon when available", () => {
      const sendBeaconMock = vi.fn().mockReturnValue(true);
      global.navigator.sendBeacon = sendBeaconMock;

      sendTrackingPing("https://example.com/track?event=impression");
      expect(sendBeaconMock).toHaveBeenCalledWith("https://example.com/track?event=impression");
    });

    it("falls back to fetch if sendBeacon is unavailable or returns false", () => {
      global.navigator.sendBeacon = vi.fn().mockReturnValue(false);
      const fetchMock = vi.fn().mockResolvedValue({ ok: true });
      global.fetch = fetchMock;

      sendTrackingPing("https://example.com/track?event=complete");
      expect(fetchMock).toHaveBeenCalledWith(
        "https://example.com/track?event=complete",
        expect.objectContaining({ mode: "no-cors" })
      );
    });
  });
});
