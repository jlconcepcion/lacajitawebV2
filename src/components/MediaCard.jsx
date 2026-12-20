import { useState } from "react";
import { isLiveItem } from "../utils/mediaUtils";

export default function MediaCard({
  item,
  episodes = [],
  isSelected = false,
  isFavorite = false,
  onSelect,
  onToggleFavorite,
  onShare,
}) {
  const [imgError, setImgError] = useState(false);

  const isLive   = isLiveItem(item);
  const isSeries = !!item.is_series;
  const epCount  = episodes?.length || item.episodes_count || item.total_episodes || 0;

  const handleCardClick = () => {
    onSelect(item);
  };

  return (
    <div
      className={`media-card ${isSelected ? "selected" : ""}`}
      style={{ position: "relative" }}
    >
      {/* ── Poster + Overlay ── */}
      <div className="media-card-poster" onClick={handleCardClick}>
        {!imgError && item.thumbnail ? (
          <img
            src={item.thumbnail}
            alt={item.title}
            loading="lazy"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="media-card-fallback">
            <span className="media-fallback-icon">📺</span>
            <span className="media-fallback-title">{item.title}</span>
          </div>
        )}

        {/* Badges */}
        <div className="media-card-badges">
          {isLive   && <span className="media-badge live">● EN VIVO</span>}
          {isSeries && <span className="media-badge series">SERIE</span>}
          {!isLive && item.duration && (
            <span className="media-badge duration">
              {Math.floor(item.duration / 60)} min
            </span>
          )}
        </div>

        {/* Hover Overlay */}
        <div className="media-card-overlay">
          <button
            className="media-play-btn"
            onClick={(e) => { e.stopPropagation(); handleCardClick(); }}
            aria-label={`Reproducir ${item.title}`}
          >
            ▶
          </button>
          <div className="media-card-hover-actions">
            {onShare && (
              <button
                type="button"
                className="media-share-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onShare(item);
                }}
                title={`Compartir ${item.title}`}
                aria-label={`Compartir ${item.title}`}
              >
                <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
                  <path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z" />
                </svg>
              </button>
            )}
            <button
              type="button"
              className={`media-fav-btn ${isFavorite ? "active" : ""}`}
              onClick={(e) => { e.stopPropagation(); onToggleFavorite(item); }}
              title={isFavorite ? "Quitar de favoritos" : "Agregar a favoritos"}
            >
              {isFavorite ? "❤️" : "🤍"}
            </button>
          </div>
        </div>
      </div>

      {/* ── Info Footer ── */}
      <div className="media-card-info">
        <div className="media-card-title-row">
          <h3 className="media-card-title" title={item.title}>{item.title}</h3>
        </div>
        <div className="media-card-meta">
          <span className="media-card-category">{item.category || "General"}</span>
          {isSeries && epCount > 0 && (
            <span className="media-card-ep-count">
              {epCount} {epCount === 1 ? "episodio" : "episodios"}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
