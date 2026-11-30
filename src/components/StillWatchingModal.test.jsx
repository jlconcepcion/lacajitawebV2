import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import StillWatchingModal from "./StillWatchingModal";

describe("StillWatchingModal", () => {
  const mockNextItem = {
    id: 101,
    title: "El Hacker solitario",
    thumbnail: "https://example.com/thumb.jpg",
    is_series: true,
    selectedEpisode: { id: 1, episode_number: 2, title: "Capítulo 2" }
  };

  it("renders correctly with title and next item info", () => {
    render(
      <StillWatchingModal
        nextItem={mockNextItem}
        onContinue={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByText("¿Sigues viendo?")).toBeDefined();
    expect(screen.getByText(/El Hacker solitario - Capítulo 2/)).toBeDefined();
  });

  it("calls onContinue when clicking continue button", () => {
    const handleContinue = vi.fn();
    render(
      <StillWatchingModal
        nextItem={mockNextItem}
        onContinue={handleContinue}
        onCancel={vi.fn()}
      />
    );

    fireEvent.click(screen.getByText(/Continuar reproduciendo/));
    expect(handleContinue).toHaveBeenCalledTimes(1);
  });

  it("calls onCancel when clicking cancel button", () => {
    const handleCancel = vi.fn();
    render(
      <StillWatchingModal
        nextItem={mockNextItem}
        onContinue={vi.fn()}
        onCancel={handleCancel}
      />
    );

    fireEvent.click(screen.getByText("Pausar reproducción"));
    expect(handleCancel).toHaveBeenCalledTimes(1);
  });
});
