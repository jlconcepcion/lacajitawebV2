export default function InfoModal({ item, onClose, episodes = [], onPlayEpisode, onShare }) {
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
                  <div
                    key={ep.id || idx}
                    className={`modal-ep-row-wrap ${isActiveEp ? "active" : ""}`}
                  >
                    <button
                      type="button"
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
                    {onShare && (
                      <button
                        type="button"
                        className="modal-ep-share-btn"
                        onClick={() => onShare(item, ep)}
                        title={`Compartir Cap. ${epNum}`}
                        aria-label={`Compartir capítulo ${epNum}`}
                      >
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
                          <path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z" />
                        </svg>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Action Footer */}
        <div className="modal-footer-actions">
          {!isSeries && (
            <button type="button" className="modal-play-btn" onClick={onClose} aria-label="Reproducir">
              ▶ Reproducir
            </button>
          )}
          {onShare && (
            <button
              type="button"
              className="modal-share-action-btn"
              onClick={() => onShare(item, item.selectedEpisode || null)}
            >
              Compartir {isSeries ? "serie" : "contenido"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
