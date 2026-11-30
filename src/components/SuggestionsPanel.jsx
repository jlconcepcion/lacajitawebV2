/**
 * SuggestionsPanel
 *
 * Shown after all episodes of a series have finished playing.
 * Shows up to 8 items from the same category, excluding the current series.
 *
 * Props:
 *   finishedItem  – the series that just finished
 *   allItems      – flat list of all content items
 *   onSelect      – (item) => void  – select a new item to play
 *   onDismiss     – close the panel
 */
export default function SuggestionsPanel({ finishedItem, allItems = [], onSelect, onDismiss }) {
  if (!finishedItem) return null;

  const category = finishedItem.category || "";

  const suggestions = allItems
    .filter(
      (i) =>
        i.id !== finishedItem.id &&
        i.category &&
        i.category.trim().toLowerCase() === category.trim().toLowerCase()
    )
    .slice(0, 8);

  if (suggestions.length === 0) return null;

  return (
    <div className="suggestions-panel" role="complementary" aria-label="Contenido sugerido">
      <div className="suggestions-backdrop" onClick={onDismiss} />
      <div className="suggestions-card">
        {/* Header */}
        <div className="suggestions-header">
          <div className="suggestions-header-text">
            <span className="suggestions-icon">🎬</span>
            <div>
              <p className="suggestions-label">Serie completada</p>
              <h2 className="suggestions-title">
                Más de <em>{category}</em> que podrías disfrutar
              </h2>
            </div>
          </div>
          <button
            className="suggestions-close"
            onClick={onDismiss}
            aria-label="Cerrar sugerencias"
          >
            ✕
          </button>
        </div>

        {/* Grid of suggestions */}
        <div className="suggestions-grid">
          {suggestions.map((item) => (
            <button
              key={item.id}
              className="suggestion-item"
              onClick={() => { onSelect(item); onDismiss(); }}
              aria-label={`Ver ${item.title}`}
            >
              <div className="suggestion-thumb-wrap">
                {item.thumbnail ? (
                  <img
                    src={item.thumbnail}
                    alt={item.title}
                    className="suggestion-thumb"
                    loading="lazy"
                    onError={(e) => (e.target.style.display = "none")}
                  />
                ) : (
                  <div className="suggestion-thumb-fallback">📺</div>
                )}
                <div className="suggestion-play-overlay">▶</div>
              </div>
              <p className="suggestion-name">{item.title}</p>
              {item.is_series && (
                <span className="suggestion-badge">SERIE</span>
              )}
            </button>
          ))}
        </div>

        <button className="suggestions-dismiss-btn" onClick={onDismiss}>
          Continuar explorando
        </button>
      </div>
    </div>
  );
}
