export default function SkeletonLoader() {
  return (
    <div
      className="skeleton-web-wrapper"
      aria-busy="true"
      aria-label="Cargando contenido"
    >
      {/* Fake Header */}
      <div className="skeleton-web-header">
        <div className="skeleton-logo-bar" />
        <div className="skeleton-nav-items">
          {[80, 70, 90, 80].map((w, i) => (
            <div key={i} className="skeleton-nav-item" style={{ width: w }} />
          ))}
        </div>
        <div className="skeleton-search-bar" />
      </div>

      {/* Fake Hero Player */}
      <div className="skeleton-web-hero" />

      {/* Fake Hero Meta */}
      <div className="skeleton-meta-bar">
        <div className="skeleton-thumb" />
        <div className="skeleton-meta-lines">
          <div className="skeleton-line short" />
          <div className="skeleton-line long" />
          <div className="skeleton-line medium" />
        </div>
        <div className="skeleton-action-btns">
          <div className="skeleton-btn" style={{ width: 110 }} />
          <div className="skeleton-btn" style={{ width: 90 }} />
        </div>
      </div>

      {/* Fake Content Grid Section */}
      <div className="skeleton-web-grid-section">
        <div className="skeleton-section-title" />
        <div className="skeleton-web-grid">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="skeleton-media-card">
              <div className="skeleton-card-poster" />
              <div className="skeleton-card-body">
                <div className="skeleton-line long" />
                <div className="skeleton-line short" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
