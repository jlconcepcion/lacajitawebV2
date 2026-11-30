import { useState, useEffect, useRef, useCallback } from "react";
import { App as CapApp } from "@capacitor/app";
import { Haptics, ImpactStyle } from "@capacitor/haptics";

import WebHeader from "./components/WebHeader";
import PlaybackArea from "./components/PlaybackArea";
import ContentGrid from "./components/ContentGrid";
import InfoModal from "./components/InfoModal";
import SkeletonLoader from "./components/SkeletonLoader";
import OfflineBanner from "./components/OfflineBanner";
import NextEpisodeToast from "./components/NextEpisodeToast";
import SuggestionsPanel from "./components/SuggestionsPanel";
import StillWatchingModal from "./components/StillWatchingModal";

import { useFeed } from "./hooks/useFeed";
import { useFavorites } from "./hooks/useFavorites";
import { useEpisodes } from "./hooks/useEpisodes";
import { useTheme } from "./hooks/useTheme";
import { getLiveChannels, isLiveItem, getNextItemToPlay } from "./utils/mediaUtils";

import "./App.css";

export default function LaCajitaTV() {
  const { data, loading, error, retryFetch } = useFeed();
  const { favIds, favItems, toggleFavorite } = useFavorites();
  const { rowEpisodes, loadAndStore } = useEpisodes();
  const { theme, toggleTheme } = useTheme();

  const [activeTab, setActiveTab] = useState("Inicio");
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selected, setSelected] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  // ── Autoplay / Countdown state ────────────────────────────────────────
  const [nextEpInfo, setNextEpInfo]                 = useState(null);
  const [countdown, setCountdown]                   = useState(15);
  const [autoplayCancelled, setAutoplayCancelled]   = useState(false);
  const [consecutiveAutoplayCount, setConsecutiveAutoplayCount] = useState(0);
  const [stillWatchingItem, setStillWatchingItem]   = useState(null);

  const countdownRef                = useRef(null);
  const autoplayCancelledRef        = useRef(false);   // mirrors autoplayCancelled
  const isCountingDownRef           = useRef(false);   // true while interval is live
  const rowEpisodesRef              = useRef({});      // mirrors rowEpisodes
  const consecutiveAutoplayRef      = useRef(0);       // mirrors consecutiveAutoplayCount
  const dataRef                     = useRef(null);    // mirrors data

  // Keep refs in sync
  useEffect(() => { autoplayCancelledRef.current = autoplayCancelled; }, [autoplayCancelled]);
  useEffect(() => { rowEpisodesRef.current = rowEpisodes; }, [rowEpisodes]);
  useEffect(() => { consecutiveAutoplayRef.current = consecutiveAutoplayCount; }, [consecutiveAutoplayCount]);
  useEffect(() => { dataRef.current = data; }, [data]);

  // ── Series-finished suggestions state ────────────────────────────────
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [finishedSeries, setFinishedSeries]   = useState(null);

  // ── Online/offline detection ────────────────────────────────────────────
  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  // ── Android back button fallback ────────────────────────────────────────
  const showModalRef = useRef(showModal);
  const searchQueryRef = useRef(searchQuery);
  const selectedRef = useRef(selected);
  useEffect(() => { showModalRef.current = showModal; }, [showModal]);
  useEffect(() => { searchQueryRef.current = searchQuery; }, [searchQuery]);
  useEffect(() => { selectedRef.current = selected; }, [selected]);

  useEffect(() => {
    let handle = null;
    CapApp.addListener("backButton", () => {
      if (showModalRef.current) { setShowModal(false); return; }
      if (searchQueryRef.current) { setSearchQuery(""); return; }
      CapApp.minimizeApp();
    })
      .then((h) => { handle = h; })
      .catch(() => {});
    return () => { handle?.remove(); };
  }, []);

  // ── Sync initial hero selection ────────────────────────────────────────
  useEffect(() => {
    if (!data) return;
    const categories = data.categories || [];
    const liveChannels = getLiveChannels(data);
    setSelected(liveChannels[0] || data.heroContent || data.liveFeed || categories[0]?.content?.[0] || null);
  }, [data]);

  // ── Reset progress on selection change ────────────────────────────────
  useEffect(() => { setVideoProgress(0); }, [selected]);

  // ── Handle item selection ──────────────────────────────────────────────
  const handleSelect = useCallback(async (item, ep) => {
    try { await Haptics.impact({ style: ImpactStyle.Light }); } catch {}
    // Clear any active countdown and reset consecutive count on explicit click
    setNextEpInfo(null);
    setAutoplayCancelled(false);
    autoplayCancelledRef.current = false;
    isCountingDownRef.current    = false;
    setShowSuggestions(false);
    setFinishedSeries(null);
    setStillWatchingItem(null);
    setConsecutiveAutoplayCount(0);
    consecutiveAutoplayRef.current = 0;
    if (countdownRef.current) { clearInterval(countdownRef.current); countdownRef.current = null; }

    if (item.is_series && !ep) {
      const eps = await loadAndStore(item.id);
      const firstEp = eps[0] || null;
      setSelected(firstEp ? { ...item, selectedEpisode: firstEp } : item);
    } else if (ep) {
      setSelected({ ...item, selectedEpisode: ep });
    } else {
      setSelected(item);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [loadAndStore]);

  // ── Advance to next video (or trigger Still Watching modal if count >= 4) ──
  const advanceNextVideo = useCallback((nextMedia) => {
    const nextCount = consecutiveAutoplayRef.current + 1;
    if (nextCount >= 4) {
      setStillWatchingItem(nextMedia);
      setConsecutiveAutoplayCount(nextCount);
      consecutiveAutoplayRef.current = nextCount;
      return;
    }
    setConsecutiveAutoplayCount(nextCount);
    consecutiveAutoplayRef.current = nextCount;
    setSelected(nextMedia);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  // ── Start the 15-second countdown to next video/episode ─────────────────────
  const startCountdown = useCallback((currentSnap, nextMedia) => {
    if (isCountingDownRef.current) return; // guard double-trigger
    isCountingDownRef.current = true;
    const nextEp = nextMedia.selectedEpisode || null;
    setNextEpInfo({ episode: nextEp, seriesItem: nextMedia });
    setCountdown(15);
    if (countdownRef.current) clearInterval(countdownRef.current);

    let secs = 15;
    countdownRef.current = setInterval(() => {
      secs -= 1;
      setCountdown(secs);
      if (secs <= 0) {
        clearInterval(countdownRef.current);
        countdownRef.current = null;
        isCountingDownRef.current = false;
        setNextEpInfo(null);
        // Auto-advance only if not cancelled in the meantime
        if (!autoplayCancelledRef.current) {
          advanceNextVideo(nextMedia);
        }
      }
    }, 1000);
  }, [advanceNextVideo]);

  // ── Cancel autoplay (user pressed cancel) ─────────────────────────────
  const handleCancelAutoplay = useCallback(() => {
    if (countdownRef.current) { clearInterval(countdownRef.current); countdownRef.current = null; }
    isCountingDownRef.current = false;
    setNextEpInfo(null);
    setAutoplayCancelled(true);
    autoplayCancelledRef.current = true;
  }, []);

  // ── Play next now (user pressed "Ver ahora") ──────────────────────────
  const handlePlayNow = useCallback(() => {
    if (!nextEpInfo) return;
    if (countdownRef.current) { clearInterval(countdownRef.current); countdownRef.current = null; }
    isCountingDownRef.current = false;
    const { seriesItem } = nextEpInfo;
    setNextEpInfo(null);
    advanceNextVideo(seriesItem);
  }, [nextEpInfo, advanceNextVideo]);

  // ── Handle progress – triggers the 15-sec warning ──
  const handleProgress = useCallback((prog) => {
    const ratio = typeof prog === "number" ? prog : prog.ratio;
    setVideoProgress(ratio);

    if (typeof prog === "number" || !prog.duration) return;
    const remaining = prog.duration - prog.currentTime;

    // Use refs to avoid stale closure issues
    if (autoplayCancelledRef.current) return;
    if (isCountingDownRef.current)    return; // already running

    const snap = selectedRef.current;
    if (!snap || isLiveItem(snap)) return;

    if (remaining > 0 && remaining <= 15) {
      const nextMedia = getNextItemToPlay(snap, dataRef.current, rowEpisodesRef.current);
      if (!nextMedia) return;
      startCountdown(snap, nextMedia);
    }
  }, [startCountdown]);

  // ── Auto-play / ended event handler ──────────────────────
  const handleEpisodeEnded = useCallback(() => {
    const snap = selectedRef.current;
    if (!snap || isLiveItem(snap)) return;

    // Stop any countdown
    if (countdownRef.current) { clearInterval(countdownRef.current); countdownRef.current = null; }
    isCountingDownRef.current = false;
    setNextEpInfo(null);

    const nextMedia = getNextItemToPlay(snap, dataRef.current, rowEpisodesRef.current);

    if (!nextMedia || autoplayCancelledRef.current) {
      if (snap.is_series) {
        setFinishedSeries(snap);
        setShowSuggestions(true);
      }
      return;
    }

    advanceNextVideo(nextMedia);
  }, [advanceNextVideo]);

  // ── Handlers for Still Watching Modal ("¿Sigues viendo?") ─────────────
  const handleContinueStillWatching = useCallback(() => {
    if (stillWatchingItem) {
      const nextMedia = stillWatchingItem;
      setStillWatchingItem(null);
      setConsecutiveAutoplayCount(0);
      consecutiveAutoplayRef.current = 0;
      setSelected(nextMedia);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [stillWatchingItem]);

  const handleCancelStillWatching = useCallback(() => {
    setStillWatchingItem(null);
  }, []);

  // ── Handle tab navigation ─────────────────────────────────────────────
  const handleTabChange = useCallback(async (tab) => {
    try { await Haptics.impact({ style: ImpactStyle.Light }); } catch {}
    setActiveTab(tab);
    setSearchQuery("");

    // When user clicks Live TV, automatically select the first live channel for immediate playback
    if (tab === "Live TV") {
      const liveChannels = getLiveChannels(data);
      if (liveChannels.length > 0) {
        setSelected(liveChannels[0]);
      }
    }
  }, [data]);

  // ── Handle category selection ─────────────────────────────────────────
  const handleCategorySelect = useCallback((categoryName) => {
    setSelectedCategory(categoryName);
    setActiveTab("Series");
    setSearchQuery("");
  }, []);

  // ── Handle favorite toggle ────────────────────────────────────────────
  const handleToggleFav = useCallback(async (item) => {
    try { await Haptics.impact({ style: ImpactStyle.Medium }); } catch {}
    toggleFavorite(item);
  }, [toggleFavorite]);

  // ── Derived categories ────────────────────────────────────────────────
  const categoryNames = (data?.categories || []).map((c) => c.name);

  // ── Hero content resolution ───────────────────────────────────────────
  const heroItem = selected || getLiveChannels(data)[0] || data?.heroContent || data?.liveFeed;
  const isLiveHero = isLiveItem(heroItem);

  // ── Loading state ─────────────────────────────────────────────────────
  if (loading) return <SkeletonLoader />;

  // ── Error state ───────────────────────────────────────────────────────
  if (error) {
    return (
      <div className="error-container">
        <span className="error-icon">⚠️</span>
        <h2>Error al cargar el portal</h2>
        <p>{error}</p>
        <button className="retry-btn" onClick={retryFetch}>Reintentar</button>
      </div>
    );
  }

  return (
    <div className="web-portal-app">
      <OfflineBanner isOnline={isOnline} />

      {/* ── Web Portal Glassmorphic Header ── */}
      <WebHeader
        activeTab={activeTab}
        selectedCategory={selectedCategory}
        categories={categoryNames}
        onTabChange={handleTabChange}
        onCategorySelect={handleCategorySelect}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        favCount={favIds.size}
        isOnline={isOnline}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      {/* ── Main Web Content Container ── */}
      <main className="web-portal-main">
        {/* ── Cinematic Hero Banner ── */}
        {heroItem && (
          <section className="web-hero-banner">
            <div className="web-hero-player-wrap">
              <PlaybackArea
                item={heroItem}
                onProgress={handleProgress}
                onEnded={handleEpisodeEnded}
              />

              {/* ── Next Episode Toast (15-sec countdown) ── */}
              {nextEpInfo && (
                <NextEpisodeToast
                  nextItem={nextEpInfo.seriesItem}
                  nextEpisode={nextEpInfo.episode}
                  countdown={countdown}
                  onCancel={handleCancelAutoplay}
                  onPlayNow={handlePlayNow}
                />
              )}

              <div className="web-hero-progress-bar">
                <div
                  className="web-hero-progress-fill"
                  style={{ width: isLiveHero ? "100%" : `${videoProgress * 100}%` }}
                />
              </div>
            </div>

            {/* Hero Detail Overlay / Info Meta */}
            <div className="web-hero-meta-bar">
              <div className="web-hero-meta-info">
                {heroItem.thumbnail && (
                  <img
                    src={heroItem.thumbnail}
                    alt={heroItem.title}
                    className="web-hero-thumb-badge"
                    onError={(e) => (e.target.style.display = "none")}
                  />
                )}
                <div className="web-hero-text">
                  <div className="web-hero-badges-row">
                    {isLiveHero && <span className="hero-badge live">● EN VIVO</span>}
                    {heroItem.category && <span className="hero-badge cat">{heroItem.category}</span>}
                    {heroItem.duration && (
                      <span className="hero-badge duration">
                        {Math.floor(heroItem.duration / 60)} min
                      </span>
                    )}
                    {heroItem.selectedEpisode && (
                      <span className="hero-badge series">
                        Cap. {heroItem.selectedEpisode.episode_number || heroItem.selectedEpisode.title}
                      </span>
                    )}
                  </div>
                  <h1 className="web-hero-title">{heroItem.title}</h1>
                  {heroItem.selectedEpisode && (
                    <p className="web-hero-subtitle" style={{ color: "#fde047", margin: "2px 0 0", fontSize: "15px", fontWeight: "600" }}>
                      ▶ Reproduciendo: {heroItem.selectedEpisode.title}
                    </p>
                  )}
                  {heroItem.description && (
                    <p className="web-hero-desc">{heroItem.description}</p>
                  )}
                </div>
              </div>

              <div className="web-hero-actions">
                <button
                  className={`web-action-btn fav ${favIds.has(heroItem.id) ? "active" : ""}`}
                  onClick={() => handleToggleFav(heroItem)}
                  aria-label={favIds.has(heroItem.id) ? "Quitar de favoritos" : "Agregar a favoritos"}
                >
                  {favIds.has(heroItem.id) ? "❤️ Guardado" : "🤍 Favorito"}
                </button>

                <button
                  className="web-action-btn info"
                  onClick={() => setShowModal(true)}
                  aria-label={
                    heroItem.is_series
                      ? "Ver lista de episodios"
                      : isLiveHero
                      ? "Guía EPG de programación"
                      : "Más información"
                  }
                >
                  {heroItem.is_series
                    ? "📋 Lista de Episodios"
                    : isLiveHero
                    ? "📺 EPG"
                    : "ⓘ Detalle"}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ── Content Body Section ── */}
        <div className="web-content-body">
          {searchQuery ? (
            /* Search View */
            <ContentGrid
              title={`Resultados de búsqueda: "${searchQuery}"`}
              items={[
                ...(data?.liveFeed ? [data.liveFeed] : []),
                ...(data?.categories?.flatMap((c) => c.content || []) || []),
              ].filter((i) => i.title?.toLowerCase().includes(searchQuery.toLowerCase()))}
              rowEpisodes={rowEpisodes}
              selectedId={selected?.id}
              selectedEpisodeId={selected?.selectedEpisode?.id}
              favIds={favIds}
              onSelect={handleSelect}
              onToggleFavorite={handleToggleFav}
              onLoadEpisodes={loadAndStore}
              emptyMessage={`No se encontraron títulos que coincidan con "${searchQuery}".`}
            />
          ) : activeTab === "Live TV" ? (
            /* Live TV View */
            <ContentGrid
              title="🔴 Transmisión En Vivo (Live TV)"
              items={getLiveChannels(data)}
              rowEpisodes={rowEpisodes}
              selectedId={selected?.id}
              selectedEpisodeId={selected?.selectedEpisode?.id}
              favIds={favIds}
              onSelect={handleSelect}
              onToggleFavorite={handleToggleFav}
              onLoadEpisodes={loadAndStore}
              emptyMessage="No hay transmisiones en vivo disponibles en este momento."
            />
          ) : activeTab === "Series" ? (
            /* Series View (Filter by selectedCategory if specified) */
            selectedCategory ? (
              <ContentGrid
                title={`Categoría: ${selectedCategory}`}
                items={
                  data?.categories?.find(
                    (c) => c.name.trim().toLowerCase() === selectedCategory.trim().toLowerCase()
                  )?.content || []
                }
                rowEpisodes={rowEpisodes}
                selectedId={selected?.id}
                selectedEpisodeId={selected?.selectedEpisode?.id}
                favIds={favIds}
                onSelect={handleSelect}
                onToggleFavorite={handleToggleFav}
                onLoadEpisodes={loadAndStore}
                emptyMessage={`No hay contenidos disponibles en la categoría "${selectedCategory}".`}
              />
            ) : (
              /* All Series Categories */
              (data?.categories || [])
                .filter(
                  (c) =>
                    !c.name.toLowerCase().includes("live") &&
                    !c.name.toLowerCase().includes("en vivo")
                )
                .map((cat) => (
                  <ContentGrid
                    key={cat.name}
                    title={cat.name}
                    items={cat.content || []}
                    rowEpisodes={rowEpisodes}
                    selectedId={selected?.id}
                    selectedEpisodeId={selected?.selectedEpisode?.id}
                    favIds={favIds}
                    onSelect={handleSelect}
                    onToggleFavorite={handleToggleFav}
                    onLoadEpisodes={loadAndStore}
                  />
                ))
            )
          ) : activeTab === "Favoritos" ? (
            /* Favoritos View */
            <ContentGrid
              title="Mis Contenidos Favoritos"
              items={favItems}
              rowEpisodes={rowEpisodes}
              selectedId={selected?.id}
              selectedEpisodeId={selected?.selectedEpisode?.id}
              favIds={favIds}
              onSelect={handleSelect}
              onToggleFavorite={handleToggleFav}
              onLoadEpisodes={loadAndStore}
              emptyMessage="Aún no tienes favoritos guardados. Toca el corazón en cualquier serie o canal para conservarlo aquí."
            />
          ) : (
            /* Inicio View — All Series Categories (Live TV accessible via menu) */
            <>
              {(data?.categories || [])
                .filter(
                  (c) =>
                    !c.name.toLowerCase().includes("live") &&
                    !c.name.toLowerCase().includes("en vivo")
                )
                .map((cat) => (
                  <ContentGrid
                    key={cat.name}
                    title={cat.name}
                    items={cat.content || []}
                    rowEpisodes={rowEpisodes}
                    selectedId={selected?.id}
                    selectedEpisodeId={selected?.selectedEpisode?.id}
                    favIds={favIds}
                    onSelect={handleSelect}
                    onToggleFavorite={handleToggleFav}
                    onLoadEpisodes={loadAndStore}
                  />
                ))}
            </>
          )}
        </div>
      </main>

      {/* ── Footer ── */}
      <footer className="web-portal-footer">
        <p>© {new Date().getFullYear()} LaCajitaTV — Portal Web OTT/IPTV. Todos los derechos reservados.</p>
      </footer>

      {/* ── Detail Info Modal ── */}
      {showModal && heroItem && (
        <InfoModal
          item={heroItem}
          episodes={heroItem?.id ? (rowEpisodes[heroItem.id] || []) : []}
          onPlayEpisode={handleSelect}
          onClose={() => setShowModal(false)}
        />
      )}

      {/* ── Series-finished Suggestions Panel ── */}
      {showSuggestions && finishedSeries && (
        <SuggestionsPanel
          finishedItem={finishedSeries}
          allItems={[
            ...(data?.liveFeed ? [data.liveFeed] : []),
            ...(data?.categories?.flatMap((c) => c.content || []) || []),
          ]}
          onSelect={handleSelect}
          onDismiss={() => { setShowSuggestions(false); setFinishedSeries(null); }}
        />
      )}

      {/* ── Still Watching Modal ("¿Sigues viendo?" after 4 autoplays) ── */}
      {stillWatchingItem && (
        <StillWatchingModal
          nextItem={stillWatchingItem}
          onContinue={handleContinueStillWatching}
          onCancel={handleCancelStillWatching}
        />
      )}
    </div>
  );
}
