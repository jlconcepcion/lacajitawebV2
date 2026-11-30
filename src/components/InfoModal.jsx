export default function InfoModal({ item, onClose, episodes = [], onPlayEpisode }) {
  if (!item) return null;

  const isLive   = item.type === "live_feed" || (!item.is_series && !item.duration);
  const isSeries = item.is_series;

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Información del contenido"
    >
      <div className="modal-card web-modal-card" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Cerrar">✕</button>

        {/* Header: thumbnail + title + badge */}
        <div className="modal-header">
          {item.thumbnail && (
            <img
              src={item.thumbnail}
              alt={item.title}
              className="modal-thumb"
              onError={(e) => (e.target.style.display = "none")}
            />
          )}
          <div className="modal-meta">
            <div className="modal-badge-row">
              <span className={`badge ${isLive ? "badge-live" : isSeries ? "badge-series" : "badge-vod"}`}>
                {isLive ? "EN VIVO" : isSeries ? "SERIE" : "VOD"}
              </span>
              {isSeries && episodes.length > 0 && (
                <span className="modal-ep-total">
                  {episodes.length} {episodes.length === 1 ? "episodio" : "episodios"}
                </span>
              )}
            </div>
            <h2 className="modal-title">{item.title}</h2>
          </div>
        </div>

        {/* Description */}
        {item.description && (
          <p className="modal-description">{item.description}</p>
        )}

        {/* Details */}
        {item.category && (
          <div className="modal-detail">
            <span className="modal-detail-label">Categoría</span>
            <span className="modal-detail-value">{item.category}</span>
          </div>
        )}
        {item.duration && (
          <div className="modal-detail">
            <span className="modal-detail-label">Duración</span>
            <span className="modal-detail-value">{Math.floor(item.duration / 60)} min</span>
          </div>
        )}
        {item.selectedEpisode && (
          <div className="modal-detail">
            <span className="modal-detail-label">Reproduciendo</span>
            <span className="modal-detail-value" style={{ color: "#fde047" }}>
              Cap. {item.selectedEpisode.episode_number} — {item.selectedEpisode.title}
            </span>
          </div>
        )}

        {/* Episode List for Series */}
        {isSeries && episodes.length > 0 && (
          <div className="modal-episodes-section">
            <h3 className="modal-episodes-title">Lista de Capítulos</h3>
            <div className="modal-episodes-list">
              {episodes.map((ep, idx) => {
                const epNum = ep.episode_number || idx + 1;
                const isActiveEp = item.selectedEpisode?.id === ep.id;
                return (
                  <button
                    key={ep.id || idx}
                    className={`modal-ep-row ${isActiveEp ? "active" : ""}`}
                    onClick={() => {
                      if (onPlayEpisode) onPlayEpisode(item, ep);
                      onClose();
                    }}
                  >
                    <span className="modal-ep-num">Cap. {epNum}</span>
                    <span className="modal-ep-title">{ep.title || `Capítulo ${epNum}`}</span>
                    {isActiveEp && <span className="modal-ep-playing">▶ Reproduciendo</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Play Button */}
        {!isSeries && (
          <button className="modal-play-btn" onClick={onClose} aria-label="Reproducir">
            ▶ Reproducir
          </button>
        )}
      </div>
    </div>
  );
}
