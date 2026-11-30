import { useEffect, useRef } from "react";

/**
 * NextEpisodeToast
 *
 * Shown when ≤15 seconds remain on the current episode.
 * Props:
 *   nextEpisode   – object with .title, .episode_number
 *   countdown     – seconds remaining (15 → 0)
 *   onCancel      – user hits "Cancelar" to stop autoplay
 *   onPlayNow     – user hits "Ver ahora" to jump immediately
 */
export default function NextEpisodeToast({ nextItem, nextEpisode, countdown, onCancel, onPlayNow }) {
  const target = nextEpisode || nextItem;
  if (!target) return null;

  const pct = ((15 - countdown) / 15) * 100;
  const isSeriesEp = !!nextEpisode;

  return (
    <div className="next-ep-toast" role="alertdialog" aria-live="assertive">
      {/* Progress ring + countdown number */}
      <div className="next-ep-ring-wrap">
        <svg className="next-ep-ring" viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="24" cy="24" r="20" className="ring-track" />
          <circle
            cx="24" cy="24" r="20"
            className="ring-fill"
            style={{ strokeDashoffset: `${125.66 * (1 - pct / 100)}` }}
          />
        </svg>
        <span className="next-ep-countdown">{countdown}</span>
      </div>

      {/* Info */}
      <div className="next-ep-info">
        <p className="next-ep-label">El siguiente contenido iniciará en</p>
        <p className="next-ep-title">
          {isSeriesEp
            ? `Cap. ${nextEpisode.episode_number ?? "?"} — ${nextEpisode.title}`
            : nextItem?.title || target.title}
        </p>
      </div>

      {/* Actions */}
      <div className="next-ep-actions">
        <button className="next-ep-btn play-now" onClick={onPlayNow} aria-label="Ver ahora">
          ▶ Ver ahora
        </button>
        <button className="next-ep-btn cancel" onClick={onCancel} aria-label="Cancelar autoplay">
          ✕ Cancelar
        </button>
      </div>
    </div>
  );
}
