import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ShareModal from "./ShareModal.jsx";

describe("ShareModal", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("displays content thumbnail preview card, OG share URL, copies to clipboard, and opens social intents", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    const onClose = vi.fn();

    const sampleSeries = {
      id: "48146",
      title: "Hablemos",
      thumbnail: "https://cdn.test/logo-hablemos.jpg",
      is_series: true,
      selectedEpisode: { id: "105", episode_number: 4, title: "Liderazgo" },
    };

    render(<ShareModal item={sampleSeries} onClose={onClose} />);

    // Verify thumbnail preview image uses the content's logo/thumbnail
    const previewImg = screen.getByAltText("Hablemos — Cap. 4: Liderazgo");
    expect(previewImg).toHaveAttribute("src", "https://cdn.test/logo-hablemos.jpg");

    const input = screen.getByLabelText("URL directa para compartir");
    expect(input.value).toContain("/s/series-48146.html");
    expect(input.value).toContain("ep=105");

    fireEvent.click(screen.getByText("Copiar link"));
    await waitFor(() => {
      expect(screen.getByText("✓ ¡Copiado!")).toBeInTheDocument();
    });
    expect(writeText).toHaveBeenCalledWith(input.value);

    fireEvent.click(screen.getByLabelText("Compartir en WhatsApp"));
    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(openSpy.mock.calls[0][0]).toContain("api.whatsapp.com");
    expect(openSpy.mock.calls[0][2]).toContain("noopener,noreferrer");

    fireEvent.click(screen.getByLabelText("Cerrar ventana de compartir"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
