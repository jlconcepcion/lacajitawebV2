import MediaCard from "./MediaCard";
import EPGRow from "./EPGRow";

export default function ContentGrid({
  title,
  items = [],
  rowEpisodes = {},
  selectedId,
  selectedEpisodeId,
  favIds = new Set(),
  onSelect,
  onToggleFavorite,
  onShare,
  onLoadEpisodes,
  emptyMessage,
  // viewMode can be forced externally; defaults to "grid"
  viewMode = "grid",
}) {
  if (!items || items.length === 0) {
    return (
      <div className="content-grid-empty">
        <span className="empty-icon">🔍</span>
        <p>{emptyMessage || "No hay contenido disponible en esta sección."}</p>
      </div>
    );
  }

  return (
    <section className="content-section">
      {/* Section header — title + count badge only, no view-toggle icons */}
      <div className="content-section-header">
        <div className="content-section-title-wrap">
          <h2 className="content-section-title">{title}</h2>
          <span className="content-count-badge">
            {items.length} {items.length === 1 ? "elemento" : "elementos"}
          </span>
        </div>
      </div>

      {viewMode === "list" ? (
        <div className="epg-list">
          {items.map((item) => (
            <EPGRow
              key={item.id}
              item={item}
              episodes={rowEpisodes[item.id]}
              selectedId={selectedId}
              selectedEpisodeId={selectedEpisodeId}
              onSelect={onSelect}
            />
          ))}
        </div>
      ) : (
        <div className="media-grid">
          {items.map((item) => (
            <MediaCard
              key={item.id}
              item={item}
              episodes={rowEpisodes[item.id]}
              isSelected={selectedId === item.id}
              selectedEpisodeId={selectedEpisodeId}
              isFavorite={favIds.has(item.id)}
              onSelect={onSelect}
              onToggleFavorite={onToggleFavorite}
              onShare={onShare}
              onLoadEpisodes={onLoadEpisodes}
            />
          ))}
        </div>
      )}
    </section>
  );
}
