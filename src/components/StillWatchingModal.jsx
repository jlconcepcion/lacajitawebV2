import React from "react";

export default function StillWatchingModal({
  nextItem,
  onContinue,
  onCancel,
}) {
  const isSeries = nextItem?.is_series;
  const displayTitle = isSeries && nextItem.selectedEpisode
    ? `${nextItem.title} - ${nextItem.selectedEpisode.title}`
    : nextItem?.title;

  return (
    <div
      className="modal-overlay still-watching-overlay"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-label="Confirmación de reproducción continua"
    >
      <div
        className="modal-card still-watching-card"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className="modal-close"
          onClick={onCancel}
          aria-label="Cerrar"
        >
          ✕
        </button>

        <div className="still-watching-header">
          <span className="still-watching-icon">🍿</span>
          <h2 className="still-watching-title">¿Sigues viendo?</h2>
          <p className="still-watching-desc">
            Se han reproducido 4 contenidos automáticamente. La reproducción se ha pausado para confirmar si deseas continuar.
          </p>
        </div>

        {nextItem && (
          <div className="still-watching-preview">
            {nextItem.thumbnail && (
              <img
                src={nextItem.thumbnail}
                alt={nextItem.title}
                className="still-watching-thumb"
                onError={(e) => (e.target.style.display = "none")}
              />
            )}
            <div className="still-watching-meta">
              <span className="still-watching-badge">A CONTINUACIÓN</span>
              <h3 className="still-watching-next-title">{displayTitle}</h3>
            </div>
          </div>
        )}

        <div className="still-watching-actions">
          <button
            className="still-watching-btn continue"
            onClick={onContinue}
            autoFocus
          >
            ▶ Continuar reproduciendo
          </button>
          <button
            className="still-watching-btn cancel"
            onClick={onCancel}
          >
            Pausar reproducción
          </button>
        </div>
      </div>
    </div>
  );
}
