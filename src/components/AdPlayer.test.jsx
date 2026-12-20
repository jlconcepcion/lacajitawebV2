import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import AdPlayer from "./AdPlayer";
import * as vastParser from "../utils/vastParser";

describe("AdPlayer Component", () => {
  const mockAdData = {
    title: "Test Ad Title",
    duration: 30,
    skipOffset: 5,
    mediaUrl: "https://example.com/ad-video.mp4",
    impressions: ["https://example.com/track?event=impression"],
    trackingEvents: {
      start: ["https://example.com/track?event=start"],
      firstQuartile: ["https://example.com/track?event=firstQuartile"],
      midpoint: ["https://example.com/track?event=midpoint"],
      thirdQuartile: ["https://example.com/track?event=thirdQuartile"],
      complete: ["https://example.com/track?event=complete"],
      skip: ["https://example.com/track?event=skip"],
    },
    clickThrough: "https://example.com/advertiser",
    clickTracking: ["https://example.com/track?event=click"],
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(vastParser, "sendTrackingPing").mockImplementation(() => {});
  });

  it("renders ad video and displays PUBLICIDAD badge", () => {
    const onAdComplete = vi.fn();
    render(<AdPlayer adData={mockAdData} onAdComplete={onAdComplete} />);

    expect(screen.getByText("PUBLICIDAD")).toBeDefined();
    expect(screen.getByText(/Saltar en 5s/i)).toBeDefined();
    expect(vastParser.sendTrackingPing).toHaveBeenCalledWith("https://example.com/track?event=impression");
  });

  it("handles skip button state after skipOffset elapsed", () => {
    const onAdComplete = vi.fn();
    const { container } = render(<AdPlayer adData={mockAdData} onAdComplete={onAdComplete} />);

    const videoEl = container.querySelector("video");
    expect(videoEl).toBeDefined();

    // Simulate timeupdate past skip offset
    Object.defineProperty(videoEl, "currentTime", { value: 6, writable: true });
    Object.defineProperty(videoEl, "duration", { value: 30, writable: true });
    fireEvent.timeUpdate(videoEl);

    // Skip button should now be available
    const skipBtn = screen.getByText(/Saltar anuncio/i);
    expect(skipBtn).toBeDefined();

    fireEvent.click(skipBtn);
    expect(vastParser.sendTrackingPing).toHaveBeenCalledWith("https://example.com/track?event=skip");
    expect(onAdComplete).toHaveBeenCalledTimes(1);
  });

  it("calls onAdComplete and pings complete event when video ends", () => {
    const onAdComplete = vi.fn();
    const { container } = render(<AdPlayer adData={mockAdData} onAdComplete={onAdComplete} />);

    const videoEl = container.querySelector("video");
    fireEvent.ended(videoEl);

    expect(vastParser.sendTrackingPing).toHaveBeenCalledWith("https://example.com/track?event=complete");
    expect(onAdComplete).toHaveBeenCalledTimes(1);
  });

  it("fail-safes to onAdComplete on video playback error", () => {
    const onAdComplete = vi.fn();
    const { container } = render(<AdPlayer adData={mockAdData} onAdComplete={onAdComplete} />);

    const videoEl = container.querySelector("video");
    fireEvent.error(videoEl);

    expect(onAdComplete).toHaveBeenCalledTimes(1);
  });

  it("handles sound mute/unmute toggle", () => {
    const onAdComplete = vi.fn();
    render(<AdPlayer adData={mockAdData} onAdComplete={onAdComplete} />);

    const soundBtn = screen.getByLabelText(/Silenciar anuncio/i);
    expect(soundBtn).toBeDefined();

    fireEvent.click(soundBtn);
    expect(screen.getByLabelText(/Activar sonido del anuncio/i)).toBeDefined();
  });
});

describe("AdPlayer autoplay fallback", () => {
  const adData = {
    duration: 30,
    skipOffset: null,
    mediaUrl: "https://example.com/ad-video.mp4",
    impressions: [],
    trackingEvents: {},
  };

  it("retries muted when unmuted autoplay is blocked", async () => {
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockImplementationOnce(() => Promise.reject(new DOMException("blocked", "NotAllowedError")))
      .mockImplementationOnce(() => Promise.resolve());
    const onAdComplete = vi.fn();
    const { container } = render(<AdPlayer adData={adData} onAdComplete={onAdComplete} />);
    const videoEl = container.querySelector("video");

    await vi.waitFor(() => expect(playSpy).toHaveBeenCalledTimes(2));
    expect(videoEl.muted).toBe(true);
    expect(onAdComplete).not.toHaveBeenCalled();
    playSpy.mockRestore();
  });
});
