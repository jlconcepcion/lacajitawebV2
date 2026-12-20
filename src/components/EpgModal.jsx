import { useEffect } from "react";
import TvGuideGrid from "./TvGuideGrid.jsx";
import { formatGuideClock } from "../utils/tvGuideUtils.js";

export default function EpgModal({
  currentItem,
  channels = [],
  nowUnix,
  favIds,
  onSelectItem,
  onToggleFavorite,
  onShareItem,
  onClose,
  loading = false,
}) {
  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const handleTuneAndClose = (playableItem) => {
    if (onSelectItem) {
      onSelectItem(playableItem);
    }
    onClose();
  };

  return (
    <div
      className="modal-overlay epg-modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Guía EPG de programación en vivo"
    >
      <div
        className="modal-card epg-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header with Currently Tuned Channel Summary */}
        <div className="epg-modal-header">
          <div className="epg-modal-current-info">
            {currentItem?.thumbnail && (
              <img
                src={currentItem.thumbnail}
                alt={currentItem.title}
                className="epg-modal-current-logo"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            )}
            <div className="epg-modal-current-text">
              <div className="epg-modal-badges">
                <span className="badge badge-live">● GUÍA EPG EN VIVO</span>
                {currentItem?.channelNumber && (
                  <span className="epg-modal-ch-tag">
                    Canal #{currentItem.channelNumber}
                  </span>
                )}
              </div>
              <h2 className="epg-modal-title">
                {currentItem?.title || "Guía de Canales En Vivo"}
              </h2>
              {currentItem?.currentProgramTitle && (
                <p className="epg-modal-now-line">
                  <strong>Ahora:</strong> {currentItem.currentProgramTitle}
                  {currentItem.programStartUnix && currentItem.programEndUnix
                    ? ` (${formatGuideClock(
                        currentItem.programStartUnix
                      )} – ${formatGuideClock(currentItem.programEndUnix)})`
                    : ""}
                  {currentItem.nextProgramTitle
                    ? `  •  Sigue: ${currentItem.nextProgramTitle}`
                    : ""}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            className="modal-close epg-modal-close"
            onClick={onClose}
            aria-label="Cerrar guía EPG"
          >
            ✕
          </button>
        </div>

        {/* Embedded Interactive EPG Grid */}
        <div className="epg-modal-body">
          <TvGuideGrid
            channels={channels}
            nowUnix={nowUnix}
            selectedChannelId={currentItem?.guideChannelId}
            selectedItemId={currentItem?.id}
            favIds={favIds}
            onSelectItem={handleTuneAndClose}
            onToggleFavorite={onToggleFavorite}
            onShareItem={onShareItem}
            compact
            loading={loading}
          />
        </div>
      </div>
    </div>
  );
}
