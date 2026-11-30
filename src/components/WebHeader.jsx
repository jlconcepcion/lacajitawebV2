import { useState, useEffect, useRef } from "react";
import appLogo from "../images/logo-wordmark.png";

// Category icon mapper helper
function getCategoryIcon(name) {
  if (!name) return "📺";
  const lower = name.toLowerCase();
  if (lower.includes("noticia") || lower.includes("news")) return "📰";
  if (lower.includes("show") || lower.includes("serie") || lower.includes("variedad")) return "🎬";
  if (lower.includes("deporte") || lower.includes("sport")) return "⚽";
  if (lower.includes("cocina") || lower.includes("food") || lower.includes("chef")) return "🍳";
  if (lower.includes("fashion") || lower.includes("moda")) return "✨";
  if (lower.includes("opin") || lower.includes("talk") || lower.includes("entrevista")) return "🎙️";
  if (lower.includes("life") || lower.includes("salud") || lower.includes("estilo")) return "🌿";
  if (lower.includes("músi") || lower.includes("music")) return "🎵";
  if (lower.includes("infan") || lower.includes("kid") || lower.includes("niño")) return "🎨";
  if (lower.includes("cine") || lower.includes("pelí") || lower.includes("movie")) return "🍿";
  if (lower.includes("relig") || lower.includes("fe") || lower.includes("iglesia")) return "🕊️";
  return "📺";
}

export default function WebHeader({
  activeTab,
  selectedCategory,
  categories = [],
  onTabChange,
  onCategorySelect,
  searchQuery,
  onSearchChange,
  favCount = 0,
  isOnline = true,
  theme = "dark",
  onToggleTheme,
}) {
  const [isScrolled, setIsScrolled] = useState(false);
  const [seriesDropdownOpen, setSeriesDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const searchInputRef = useRef(null);
  const dropdownRef = useRef(null);

  // Track window scroll
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setSeriesDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Filter out any "Live" or "Live TV" category from Series dropdown
  const seriesCategories = categories.filter(
    (cat) =>
      !cat.toLowerCase().includes("live") &&
      !cat.toLowerCase().includes("en vivo") &&
      !cat.toLowerCase().includes("transmision")
  );

  // Keyboard shortcut Ctrl+K or '/' to focus search input
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (
        e.key === "/" &&
        document.activeElement !== searchInputRef.current &&
        document.activeElement.tagName !== "INPUT"
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleSeriesClick = () => {
    onTabChange("Series");
    setSeriesDropdownOpen(!seriesDropdownOpen);
  };

  const handleSubCategoryClick = (catName) => {
    onCategorySelect(catName);
    onTabChange("Series");
    setSeriesDropdownOpen(false);
    setMobileMenuOpen(false);
  };

  const isSeriesActive = activeTab === "Series";

  return (
    <header className={`web-header ${isScrolled ? "scrolled" : ""}`}>
      <div className="web-header-container">
        {/* Brand Logo */}
        <div
          className="web-brand"
          onClick={() => {
            onTabChange("Inicio");
            onCategorySelect(null);
          }}
          role="button"
          tabIndex={0}
        >
          <img src={appLogo} alt="LaCajitaTV" className="web-logo" />
        </div>

        {/* Desktop Navigation Links */}
        <nav className="web-nav-links" aria-label="Navegación principal">
          {/* 1. Inicio */}
          <button
            className={`web-nav-item ${activeTab === "Inicio" ? "active" : ""}`}
            onClick={() => {
              onTabChange("Inicio");
              onCategorySelect(null);
            }}
          >
            Inicio
          </button>

          {/* 2. Live TV */}
          <button
            className={`web-nav-item ${activeTab === "Live TV" ? "active" : ""}`}
            onClick={() => {
              onTabChange("Live TV");
              onCategorySelect(null);
            }}
          >
            🔴 Live TV
          </button>

          {/* 3. Series (With Custom Category Icons Dropdown) */}
          <div className="web-nav-dropdown-wrap" ref={dropdownRef}>
            <button
              className={`web-nav-item ${isSeriesActive ? "active" : ""}`}
              onClick={handleSeriesClick}
              onMouseEnter={() => setSeriesDropdownOpen(true)}
            >
              Series {selectedCategory ? `: ${selectedCategory}` : ""}{" "}
              <span className="dropdown-arrow">▾</span>
            </button>

            {seriesDropdownOpen && seriesCategories.length > 0 && (
              <div
                className="web-dropdown-menu"
                onMouseLeave={() => setSeriesDropdownOpen(false)}
              >
                <button
                  className={`web-dropdown-item ${!selectedCategory ? "active" : ""}`}
                  onClick={() => handleSubCategoryClick(null)}
                >
                  📺 Todas las Series
                </button>
                <div className="dropdown-divider" />
                {seriesCategories.map((cat) => (
                  <button
                    key={cat}
                    className={`web-dropdown-item ${selectedCategory === cat ? "active" : ""}`}
                    onClick={() => handleSubCategoryClick(cat)}
                  >
                    <span className="cat-icon">{getCategoryIcon(cat)}</span> {cat}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 4. Favoritos */}
          <button
            className={`web-nav-item ${activeTab === "Favoritos" ? "active" : ""}`}
            onClick={() => {
              onTabChange("Favoritos");
              onCategorySelect(null);
            }}
          >
            <span className="fav-tab-label">
              ❤️ Favoritos
              {favCount > 0 && <span className="web-fav-badge">{favCount}</span>}
            </span>
          </button>
        </nav>

        {/* Right Section: Search & Status */}
        <div className="web-header-right">
          {/* Search Box */}
          <div className="web-search-box">
            <span className="web-search-icon">🔍</span>
            <input
              ref={searchInputRef}
              type="text"
              className="web-search-input"
              placeholder="Buscar canales, películas, series..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              aria-label="Buscar contenido"
            />
            {searchQuery ? (
              <button
                className="web-search-clear"
                onClick={() => onSearchChange("")}
                aria-label="Limpiar búsqueda"
              >
                ✕
              </button>
            ) : (
              <span className="web-search-shortcut" title="Atajo de teclado">
                /
              </span>
            )}
          </div>

          {/* Connection Indicator */}
          <div
            className={`web-status-dot ${isOnline ? "online" : "offline"}`}
            title={isOnline ? "Conectado" : "Sin conexión"}
          />

          {/* Theme Toggle Button */}
          <button
            className="web-theme-toggle-btn"
            onClick={onToggleTheme}
            title={theme === "dark" ? "Cambiar a Modo Claro" : "Cambiar a Modo Oscuro"}
            aria-label="Cambiar tema de la aplicación"
          >
            {theme === "dark" ? "☀️ Claro" : "🌙 Oscuro"}
          </button>

          {/* Mobile Hamburger Toggle */}
          <button
            className="web-mobile-toggle"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Menú de navegación"
          >
            {mobileMenuOpen ? "✕" : "☰"}
          </button>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="web-mobile-menu">
          <button
            className={`web-mobile-nav-item ${activeTab === "Inicio" ? "active" : ""}`}
            onClick={() => {
              onTabChange("Inicio");
              onCategorySelect(null);
              setMobileMenuOpen(false);
            }}
          >
            Inicio
          </button>

          <button
            className={`web-mobile-nav-item ${activeTab === "Live TV" ? "active" : ""}`}
            onClick={() => {
              onTabChange("Live TV");
              onCategorySelect(null);
              setMobileMenuOpen(false);
            }}
          >
            🔴 Live TV
          </button>

          <div className="mobile-series-section">
            <button
              className={`web-mobile-nav-item ${activeTab === "Series" ? "active" : ""}`}
              onClick={() => {
                onTabChange("Series");
                onCategorySelect(null);
                setMobileMenuOpen(false);
              }}
            >
              Series (Todas)
            </button>
            <div className="mobile-subcategories">
              {seriesCategories.map((cat) => (
                <button
                  key={cat}
                  className={`web-mobile-subnav-item ${selectedCategory === cat ? "active" : ""}`}
                  onClick={() => handleSubCategoryClick(cat)}
                >
                  {getCategoryIcon(cat)} {cat}
                </button>
              ))}
            </div>
          </div>

          <button
            className={`web-mobile-nav-item ${activeTab === "Favoritos" ? "active" : ""}`}
            onClick={() => {
              onTabChange("Favoritos");
              onCategorySelect(null);
              setMobileMenuOpen(false);
            }}
          >
            ❤️ Favoritos {favCount > 0 ? `(${favCount})` : ""}
          </button>

          <button
            className="web-mobile-nav-item web-mobile-theme-btn"
            onClick={() => {
              onToggleTheme?.();
              setMobileMenuOpen(false);
            }}
          >
            {theme === "dark" ? "☀️ Modo Claro" : "🌙 Modo Oscuro"}
          </button>
        </div>
      )}
    </header>
  );
}
