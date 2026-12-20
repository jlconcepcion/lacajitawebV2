import { useState, useMemo } from "react";
import {
  getProgramStart,
  getProgramEnd,
  getChannelNowAndNext,
  formatGuideClock,
  channelToPlayableItem,
} from "../utils/tvGuideUtils.js";

const WINDOW_SECONDS = 3 * 3600; // 3-hour visible timeline window
const STEP_SECONDS = 2 * 3600;   // 2-hour navigation step
const MIN_OFFSET = -12 * 3600;
const MAX_OFFSET = 24 * 3600;

export default function TvGuideGrid({
  title = "Transmisión En Vivo — Guía EPG",
  channels = [],
  nowUnix = Math.floor(Date.now() / 1000),
  selectedChannelId = null,
  selectedItemId = null,
  favIds = new Set(),
  onSelectItem,
  onToggleFavorite,
  onShareItem,
  compact = false,
  loading = false,
}) {
  const [windowOffset, setWindowOffset] = useState(0);
  const [filterMode, setFilterMode] = useState("all"); // "all" | "scheduled" | "live247"
  const [inspectedSlot, setInspectedSlot] = useState(null);

  const windowStart = useMemo(() => {
    return Math.floor(nowUnix / 1800) * 1800 + windowOffset;
  }, [nowUnix, windowOffset]);

  const windowEnd = windowStart + WINDOW_SECONDS;

  const timeTicks = useMemo(() => {
    const ticks = [];
    for (let t = windowStart; t < windowEnd; t += 1800) {
      ticks.push(t);
    }
    return ticks;
  }, [windowStart, windowEnd]);

  const windowDateLabel = useMemo(() => {
    return new Date(windowStart * 1000).toLocaleDateString("es-ES", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  }, [windowStart]);

  const scheduledCount = useMemo(
    () => channels.filter((c) => c.isFastLinear).length,
    [channels]
  );
  const live247Count = channels.length - scheduledCount;

  const filteredChannels = useMemo(() => {
    if (filterMode === "scheduled") {
      return channels.filter((c) => c.isFastLinear);
    }
    if (filterMode === "live247") {
      return channels.filter((c) => !c.isFastLinear);
    }
    return channels;
  }, [channels, filterMode]);

  const nowLinePct =
    nowUnix >= windowStart && nowUnix <= windowEnd
      ? ((nowUnix - windowStart) / WINDOW_SECONDS) * 100
      : null;

  const handleTuneChannel = (channel, explicitProgram = null) => {
    const playable = channelToPlayableItem(channel, explicitProgram, nowUnix);
    if (playable && onSelectItem) {
      setInspectedSlot(null);
      onSelectItem(playable);
    }
  };

  const handleProgramClick = (channel, program, isCurrent) => {
    if (isCurrent || !channel.isFastLinear) {
      handleTuneChannel(channel, isCurrent ? program : null);
    } else {
      setInspectedSlot({ channel, program });
    }
  };

  if (loading && channels.length === 0) {
    return (
      <section className={`epg-guide-section ${compact ? "is-compact" : ""}`}>
        <div className="epg-guide-loading">
          <div className="spinner" />
          <p>Cargando parrilla de programación en vivo...</p>
        </div>
      </section>
    );
  }

  if (!channels || channels.length === 0) {
    return (
      <div className="content-grid-empty">
        <span className="empty-icon">📺</span>
        <p>No hay canales en vivo disponibles en este momento.</p>
      </div>
    );
  }

  return (
    <section
      className={`epg-guide-section ${compact ? "is-compact" : ""}`}
      aria-label="Guía electrónica de programación"
    >
      {/* ── Top Bar: Title, Filter Pills & Time Window Controls ── */}
      <div className="epg-guide-toolbar">
        <div className="epg-guide-title-group">
          {!compact && <h2 className="content-section-title">{title}</h2>}
          <span className="epg-date-pill">{windowDateLabel}</span>
          <span className="content-count-badge">
            {filteredChannels.length}{" "}
            {filteredChannels.length === 1 ? "canal" : "canales"}
          </span>
        </div>

        <div className="epg-guide-controls-row">
          {scheduledCount > 0 && (
            <div className="epg-filter-pills" role="tablist" aria-label="Filtro de canales">
              <button
                type="button"
                className={`epg-filter-pill ${filterMode === "all" ? "active" : ""}`}
                onClick={() => setFilterMode("all")}
              >
                Todos ({channels.length})
              </button>
              <button
                type="button"
                className={`epg-filter-pill ${filterMode === "scheduled" ? "active" : ""}`}
                onClick={() => setFilterMode("scheduled")}
              >
                Con Horario ({scheduledCount})
              </button>
              <button
                type="button"
                className={`epg-filter-pill ${filterMode === "live247" ? "active" : ""}`}
                onClick={() => setFilterMode("live247")}
              >
                24/7 ({live247Count})
              </button>
            </div>
          )}

          <div className="epg-time-nav" aria-label="Navegación de horario">
            <button
              type="button"
              className="epg-time-btn"
              disabled={windowOffset <= MIN_OFFSET}
              onClick={() =>
                setWindowOffset((prev) => Math.max(MIN_OFFSET, prev - STEP_SECONDS))
              }
              aria-label="Horario anterior"
            >
              ◀ -2h
            </button>
            <button
              type="button"
              className={`epg-time-btn now ${windowOffset === 0 ? "active" : ""}`}
              onClick={() => setWindowOffset(0)}
            >
              ● Ahora
            </button>
            <button
              type="button"
              className="epg-time-btn"
              disabled={windowOffset >= MAX_OFFSET}
              onClick={() =>
                setWindowOffset((prev) => Math.min(MAX_OFFSET, prev + STEP_SECONDS))
              }
              aria-label="Horario siguiente"
            >
              +2h ▶
            </button>
          </div>
        </div>
      </div>

      {/* ── Selected Upcoming/Earlier Program Preview Card ── */}
      {inspectedSlot && (
        <div className="epg-slot-inspector" role="region" aria-label="Detalle del programa">
          <div className="epg-slot-inspector-info">
            <div className="epg-slot-inspector-badges">
              <span className="epg-inspector-ch">
                #{inspectedSlot.channel.channelNumber} {inspectedSlot.channel.name}
              </span>
              <span className="epg-inspector-time">
                {formatGuideClock(getProgramStart(inspectedSlot.program))} –{" "}
                {formatGuideClock(getProgramEnd(inspectedSlot.program))}
              </span>
              {inspectedSlot.program.rating && (
                <span className="epg-inspector-rating">
                  {inspectedSlot.program.rating}
                </span>
              )}
            </div>
            <h3 className="epg-inspector-title">{inspectedSlot.program.title}</h3>
            {inspectedSlot.program.description && (
              <p className="epg-inspector-desc">
                {inspectedSlot.program.description}
              </p>
            )}
          </div>
          <div className="epg-slot-inspector-actions">
            <button
              type="button"
              className="epg-inspector-tune-btn"
              onClick={() => handleTuneChannel(inspectedSlot.channel)}
            >
              ▶ Sintonizar canal en vivo
            </button>
            <button
              type="button"
              className="epg-inspector-close-btn"
              onClick={() => setInspectedSlot(null)}
              aria-label="Cerrar detalle"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* ── Main EPG Matrix (Sticky Channels Column + Timeline Grid) ── */}
      <div className="epg-matrix-scroll">
        <div className="epg-matrix-inner">
          {/* Header Row */}
          <div className="epg-matrix-header">
            <div className="epg-station-header-cell">Canales</div>
            <div className="epg-timeline-header-track">
              {timeTicks.map((tick) => (
                <div key={tick} className="epg-time-tick">
                  {formatGuideClock(tick)}
                </div>
              ))}
              {nowLinePct !== null && (
                <div
                  className="epg-now-head-badge"
                  style={{ left: `${nowLinePct}%` }}
                >
                  AHORA
                </div>
              )}
            </div>
          </div>

          {/* Channel Rows */}
          <div className="epg-matrix-body">
            {filteredChannels.map((channel) => {
              const { current } = getChannelNowAndNext(channel, nowUnix);
              const playable = channelToPlayableItem(channel, current, nowUnix);
              const isSelected =
                (selectedChannelId &&
                  String(selectedChannelId) === String(channel.id)) ||
                (selectedItemId &&
                  playable &&
                  String(selectedItemId) === String(playable.id));
              const isFav = playable ? favIds.has(playable.id) : false;

              const visiblePrograms = (channel.programs || []).filter((prog) => {
                if (!prog || prog.isGap) return false;
                const pStart = getProgramStart(prog);
                const pEnd = getProgramEnd(prog);
                return pEnd > windowStart && pStart < windowEnd;
              });

              return (
                <div
                  key={channel.id}
                  className={`epg-matrix-row ${isSelected ? "is-playing" : ""}`}
                >
                  {/* Sticky Channel Cell */}
                  <div
                    className="epg-station-cell"
                    onClick={() => handleTuneChannel(channel, current)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleTuneChannel(channel, current);
                      }
                    }}
                    aria-label={`Sintonizar ${channel.name}`}
                  >
                    <span className="epg-ch-num">
                      {channel.channelNumber ? `#${channel.channelNumber}` : "TV"}
                    </span>

                    <div className="epg-ch-logo-wrap">
                      {channel.logoUrl ? (
                        <img
                          src={channel.logoUrl}
                          alt={channel.name}
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                        />
                      ) : (
                        <span className="epg-ch-logo-fallback">
                          {String(channel.name || "TV").slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>

                    <div className="epg-ch-meta">
                      <span className="epg-ch-name" title={channel.name}>
                        {channel.name}
                      </span>
                      <span className="epg-ch-status">
                        {isSelected ? (
                          <span className="epg-status-playing">▶ En pantalla</span>
                        ) : channel.isFastLinear ? (
                          <span className="epg-status-fast">Guía TV</span>
                        ) : (
                          <span className="epg-status-live">● En Vivo</span>
                        )}
                      </span>
                    </div>

                    {onShareItem && playable && (
                      <button
                        type="button"
                        className="epg-ch-share-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onShareItem(playable);
                        }}
                        title={`Compartir ${channel.name}`}
                        aria-label={`Compartir ${channel.name}`}
                      >
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
                          <path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z" />
                        </svg>
                      </button>
                    )}

                    {onToggleFavorite && playable && (
                      <button
                        type="button"
                        className={`epg-ch-fav-btn ${isFav ? "active" : ""}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(playable);
                        }}
                        title={
                          isFav ? "Quitar de favoritos" : "Agregar a favoritos"
                        }
                        aria-label={
                          isFav
                            ? `Quitar ${channel.name} de favoritos`
                            : `Agregar ${channel.name} a favoritos`
                        }
                      >
                        {isFav ? "❤️" : "🤍"}
                      </button>
                    )}
                  </div>

                  {/* Timeline Program Cells */}
                  <div className="epg-timeline-track">
                    {nowLinePct !== null && (
                      <span
                        className="epg-now-line"
                        style={{ left: `${nowLinePct}%` }}
                        aria-hidden="true"
                      />
                    )}

                    {visiblePrograms.length > 0 ? (
                      visiblePrograms.map((prog, idx) => {
                        const pStart = getProgramStart(prog);
                        const pEnd = getProgramEnd(prog);
                        const clampedStart = Math.max(windowStart, pStart);
                        const clampedEnd = Math.min(windowEnd, pEnd);
                        const leftPct =
                          ((clampedStart - windowStart) / WINDOW_SECONDS) * 100;
                        const widthPct = Math.max(
                          1.5,
                          ((clampedEnd - clampedStart) / WINDOW_SECONDS) * 100
                        );

                        const isCurrent = pStart <= nowUnix && pEnd > nowUnix;
                        const totalDur = Math.max(1, pEnd - pStart);
                        const elapsedPct = isCurrent
                          ? Math.min(
                              100,
                              Math.max(0, ((nowUnix - pStart) / totalDur) * 100)
                            )
                          : 0;

                        const isFullDayLive = !channel.isFastLinear && totalDur >= 43200;

                        return (
                          <button
                            key={prog.id || `${channel.id}-${pStart}-${idx}`}
                            type="button"
                            className={`epg-program-cell ${
                              isCurrent ? "is-current" : ""
                            } ${isSelected && isCurrent ? "is-active-playing" : ""}`}
                            style={{
                              left: `${leftPct}%`,
                              width: `${widthPct}%`,
                            }}
                            onClick={() =>
                              handleProgramClick(channel, prog, isCurrent)
                            }
                            title={`${prog.title}${
                              isFullDayLive
                                ? " (En Vivo 24/7)"
                                : ` (${formatGuideClock(pStart)} – ${formatGuideClock(
                                    pEnd
                                  )})`
                            }`}
                          >
                            <div className="epg-program-cell-top">
                              {isCurrent && (
                                <span className="epg-on-now-dot" aria-hidden="true" />
                              )}
                              <span className="epg-program-cell-time">
                                {isFullDayLive
                                  ? "Transmisión Continua 24/7"
                                  : `${formatGuideClock(pStart)} – ${formatGuideClock(
                                      pEnd
                                    )}`}
                              </span>
                            </div>
                            <strong className="epg-program-cell-title">
                              {prog.title || channel.name}
                            </strong>
                            {isCurrent && channel.isFastLinear && (
                              <span className="epg-program-progress">
                                <span
                                  className="epg-program-progress-fill"
                                  style={{ width: `${elapsedPct}%` }}
                                />
                              </span>
                            )}
                          </button>
                        );
                      })
                    ) : (
                      <div
                        className="epg-program-empty-slot"
                        onClick={() => handleTuneChannel(channel, current)}
                        role="button"
                        tabIndex={0}
                      >
                        <span>Señal en vivo — clic para sintonizar</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
