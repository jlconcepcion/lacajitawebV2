import { describe, it, expect, vi } from "vitest";
import "@testing-library/jest-dom";
import { render, screen, fireEvent } from "@testing-library/react";
import TvGuideGrid from "./TvGuideGrid.jsx";
import EpgModal from "./EpgModal.jsx";

const SAMPLE_NOW = 1796710000;

const SAMPLE_CHANNELS = [
  {
    id: 22,
    feedItemId: "533",
    channelNumber: 1,
    name: "OLM TV",
    logoUrl: "https://cdn.test/olm.jpg",
    isFastLinear: false,
    programs: [
      {
        id: "olm-1",
        title: "OLM TV",
        playStart: SAMPLE_NOW - 3600,
        playDuration: 86400,
        contentId: "533",
        content: {
          contentType: "live_feed",
          hlsUrl: "https://cdn.test/olm.m3u8",
        },
      },
    ],
  },
  {
    id: 23,
    channelNumber: 16,
    name: "Hablemos",
    logoUrl: "https://cdn.test/hablemos.jpg",
    isFastLinear: true,
    programs: [
      {
        id: "hab-now",
        title: "Caregiver Institute",
        description: "Episodio actual en emisión",
        rating: "TV-PG",
        playStart: SAMPLE_NOW - 300,
        playDuration: 1800,
        content: {
          contentType: "video",
          mp4Url: "https://cdn.test/hab1.mp4",
        },
      },
      {
        id: "hab-next",
        title: "Depresion Postparto",
        description: "Próximo programa especial",
        rating: "TV-14",
        playStart: SAMPLE_NOW + 1500,
        playDuration: 1800,
        content: {
          contentType: "video",
          mp4Url: "https://cdn.test/hab2.mp4",
        },
      },
    ],
  },
];

describe("TvGuideGrid & EpgModal", () => {
  it("renders channels, schedule blocks, and tunes immediately when clicking a station or current slot", () => {
    const onSelectItem = vi.fn();
    render(
      <TvGuideGrid
        channels={SAMPLE_CHANNELS}
        nowUnix={SAMPLE_NOW}
        onSelectItem={onSelectItem}
      />
    );

    expect(screen.getAllByText("OLM TV").length).toBeGreaterThan(0);
    expect(screen.getByText("Hablemos")).toBeInTheDocument();
    expect(screen.getByText("Caregiver Institute")).toBeInTheDocument();
    expect(screen.getByText("Depresion Postparto")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Caregiver Institute"));
    expect(onSelectItem).toHaveBeenCalledTimes(1);
    expect(onSelectItem.mock.calls[0][0].title).toBe("Hablemos");
    expect(onSelectItem.mock.calls[0][0].is_fast_linear).toBe(true);
  });

  it("opens program inspector when clicking an upcoming FAST slot and allows tuning the live channel", () => {
    const onSelectItem = vi.fn();
    render(
      <TvGuideGrid
        channels={SAMPLE_CHANNELS}
        nowUnix={SAMPLE_NOW}
        onSelectItem={onSelectItem}
      />
    );

    fireEvent.click(screen.getByText("Depresion Postparto"));
    expect(screen.getByText("Próximo programa especial")).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Sintonizar canal en vivo/i));
    expect(onSelectItem).toHaveBeenCalledTimes(1);
    expect(onSelectItem.mock.calls[0][0].title).toBe("Hablemos");
  });

  it("tunes channel and closes EpgModal when selecting a channel inside the modal", () => {
    const onSelectItem = vi.fn();
    const onClose = vi.fn();

    render(
      <EpgModal
        currentItem={{ id: "533", title: "OLM TV", channelNumber: 1 }}
        channels={SAMPLE_CHANNELS}
        nowUnix={SAMPLE_NOW}
        onSelectItem={onSelectItem}
        onClose={onClose}
      />
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Sintonizar Hablemos"));

    expect(onSelectItem).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
