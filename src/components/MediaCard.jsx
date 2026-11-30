import { useState } from "react";
import { isLiveItem } from "../utils/mediaUtils";

export default function MediaCard({
  item,
  episodes = [],
  isSelected = false,
  isFavorite = false,
  onSelect,
  onToggleFavorite,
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
            <button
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
