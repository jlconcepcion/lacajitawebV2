import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { App as CapApp } from "@capacitor/app";
import { Haptics, ImpactStyle } from "@capacitor/haptics";

import WebHeader from "./components/WebHeader";
import PlaybackArea from "./components/PlaybackArea";
import ContentGrid from "./components/ContentGrid";
import TvGuideGrid from "./components/TvGuideGrid";
import EpgModal from "./components/EpgModal";
import InfoModal from "./components/InfoModal";
import ShareModal from "./components/ShareModal";
import SkeletonLoader from "./components/SkeletonLoader";
import OfflineBanner from "./components/OfflineBanner";
import ConsentBanner, { openConsentSettings } from "./components/ConsentBanner";
import NextEpisodeToast from "./components/NextEpisodeToast";
import SuggestionsPanel from "./components/SuggestionsPanel";
import StillWatchingModal from "./components/StillWatchingModal";

import { useFeed } from "./hooks/useFeed";
import { useTvGuide } from "./hooks/useTvGuide";
import { useFavorites } from "./hooks/useFavorites";
import { useEpisodes } from "./hooks/useEpisodes";
import { useTheme } from "./hooks/useTheme";
import { trackPageView, trackEvent } from "./utils/analytics.js";
import { getLiveChannels, isLiveItem, getNextItemToPlay } from "./utils/mediaUtils";
import {
  buildUnifiedGuideChannels,
  channelToPlayableItem,
  formatGuideClock,
} from "./utils/tvGuideUtils";
import { parseShareParams, syncUrlWithItem } from "./utils/shareUtils";

import "./App.css";

export default function LaCajitaTV() {
  const { data, loading, error, retryFetch } = useFeed();
  const { guideData, guideLoading, nowUnix, getSyncedNow } = useTvGuide();
  const { favIds, favItems, toggleFavorite } = useFavorites();
  const { rowEpisodes, loadAndStore } = useEpisodes();
  const { theme, toggleTheme } = useTheme();

  const [activeTab, setActiveTab] = useState("Inicio");
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selected, setSelected] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [showEpgModal, setShowEpgModal] = useState(false);
  const [shareTarget, setShareTarget] = useState(null);
  const initialShareRef = useRef(parseShareParams());
  const [resolvingDeepLink, setResolvingDeepLink] = useState(
    () => initialShareRef.current.hasDeepLink
  );
  const deepLinkAttemptedRef = useRef(false);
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
  const showEpgModalRef = useRef(showEpgModal);
  const shareTargetRef = useRef(shareTarget);
  const searchQueryRef = useRef(searchQuery);
  const selectedRef = useRef(selected);
  useEffect(() => { showModalRef.current = showModal; }, [showModal]);
  useEffect(() => { showEpgModalRef.current = showEpgModal; }, [showEpgModal]);
  useEffect(() => { shareTargetRef.current = shareTarget; }, [shareTarget]);
  useEffect(() => { searchQueryRef.current = searchQuery; }, [searchQuery]);

  // ── Analytics: page view per tab, and debounced search terms ──────────
  useEffect(() => {
    trackPageView(activeTab, `/${activeTab.toLowerCase().replace(/\s+/g, "-")}`);
  }, [activeTab]);

  useEffect(() => {
    const term = searchQuery.trim();
    if (term.length < 3) return;
    const t = setTimeout(() => {
      trackEvent("search", { search_term: term.slice(0, 100) });
    }, 800);
    return () => clearTimeout(t);
  }, [searchQuery]);
  useEffect(() => { selectedRef.current = selected; }, [selected]);

  useEffect(() => {
    let handle = null;
    CapApp.addListener("backButton", () => {
      if (shareTargetRef.current) { setShareTarget(null); return; }
      if (showEpgModalRef.current) { setShowEpgModal(false); return; }
      if (showModalRef.current) { setShowModal(false); return; }
      if (searchQueryRef.current) { setSearchQuery(""); return; }
      CapApp.minimizeApp();
    })
      .then((h) => { handle = h; })
      .catch(() => {});
    return () => { handle?.remove(); };
  }, []);

  // ── Unified Live TV + TV Guide channels ────────────────────────────────
  const unifiedGuideChannels = useMemo(() => {
    return buildUnifiedGuideChannels(guideData, getLiveChannels(data), nowUnix);
  }, [guideData, data, nowUnix]);

  const unifiedGuideRef = useRef(unifiedGuideChannels);
  useEffect(() => { unifiedGuideRef.current = unifiedGuideChannels; }, [unifiedGuideChannels]);

  // ── Resolve incoming shared deep-link URL (?series=, ?ep=, ?ch=, ?content=) ──
  useEffect(() => {
    if (!resolvingDeepLink || deepLinkAttemptedRef.current) return;
    if (!data) return;

    const { seriesId, episodeId, channelId, contentId } = initialShareRef.current;
    const allCategoryItems = (data.categories || []).flatMap((c) => c.content || []);
    const allFeedItems = [
      ...(data.liveFeed ? [data.liveFeed] : []),
      ...allCategoryItems,
    ];

    if (seriesId) {
      deepLinkAttemptedRef.current = true;
      const matchedSeries = allFeedItems.find(
        (i) => i && String(i.id) === String(seriesId)
      );
      if (matchedSeries) {
        (async () => {
          try {
            const eps = await loadAndStore(matchedSeries.id);
            const chosenEp = episodeId
              ? eps.find((e) => String(e.id) === String(episodeId)) || eps[0] || null
              : eps[0] || null;
            setActiveTab("Series");
            setSelected(
              chosenEp ? { ...matchedSeries, selectedEpisode: chosenEp } : matchedSeries
            );
          } finally {
            setResolvingDeepLink(false);
          }
        })();
        return;
      }
      setResolvingDeepLink(false);
      return;
    }

    if (channelId) {
      const matchedGuideCh = unifiedGuideChannels.find(
        (c) =>
          String(c.id) === String(channelId) ||
          (contentId && c.feedItemId && String(c.feedItemId) === String(contentId))
      );
      if (matchedGuideCh) {
        deepLinkAttemptedRef.current = true;
        const playable = channelToPlayableItem(matchedGuideCh, null, getSyncedNow());
        setActiveTab("Live TV");
        if (playable) setSelected(playable);
        setResolvingDeepLink(false);
        return;
      }
      if (guideLoading) return;

      deepLinkAttemptedRef.current = true;
      if (contentId) {
        const fallbackLive = allFeedItems.find(
          (i) => i && String(i.id) === String(contentId)
        );
        if (fallbackLive) {
          if (isLiveItem(fallbackLive)) setActiveTab("Live TV");
          setSelected(fallbackLive);
        }
      }
      setResolvingDeepLink(false);
      return;
    }

    if (contentId) {
      const matchedGuideCh = unifiedGuideChannels.find(
        (c) =>
          (c.feedItemId && String(c.feedItemId) === String(contentId)) ||
          `guide-ch-${c.id}` === String(contentId)
      );
      if (matchedGuideCh) {
        deepLinkAttemptedRef.current = true;
        const playable = channelToPlayableItem(matchedGuideCh, null, getSyncedNow());
        setActiveTab("Live TV");
        if (playable) setSelected(playable);
        setResolvingDeepLink(false);
        return;
      }

      const matchedFeed = allFeedItems.find(
        (i) => i && String(i.id) === String(contentId)
      );
      if (matchedFeed) {
        deepLinkAttemptedRef.current = true;
        if (matchedFeed.is_series) {
          (async () => {
            try {
              const eps = await loadAndStore(matchedFeed.id);
              const chosenEp = episodeId
                ? eps.find((e) => String(e.id) === String(episodeId)) || eps[0] || null
                : eps[0] || null;
              setActiveTab("Series");
              setSelected(
                chosenEp ? { ...matchedFeed, selectedEpisode: chosenEp } : matchedFeed
              );
            } finally {
              setResolvingDeepLink(false);
            }
          })();
          return;
        }
        if (isLiveItem(matchedFeed)) setActiveTab("Live TV");
        setSelected(matchedFeed);
        setResolvingDeepLink(false);
        return;
      }

      if (guideLoading) return;
      deepLinkAttemptedRef.current = true;
      setResolvingDeepLink(false);
    }
  }, [
    resolvingDeepLink,
    data,
    unifiedGuideChannels,
    guideLoading,
    loadAndStore,
    getSyncedNow,
  ]);

  // ── Sync initial hero selection ────────────────────────────────────────
  useEffect(() => {
    if (!data || resolvingDeepLink || selectedRef.current) return;
    if (unifiedGuideChannels.length > 0) {
      const firstGuideItem = channelToPlayableItem(
        unifiedGuideChannels[0],
        null,
        getSyncedNow()
      );
      if (firstGuideItem) {
        setSelected(firstGuideItem);
        return;
      }
    }
    const categories = data.categories || [];
    const liveChannels = getLiveChannels(data);
    setSelected(liveChannels[0] || data.heroContent || data.liveFeed || categories[0]?.content?.[0] || null);
  }, [data, unifiedGuideChannels, getSyncedNow]);

  // ── Auto-rollover FAST linear channel when its scheduled slot finishes ──
  useEffect(() => {
    if (
      !selected?.is_fast_linear ||
      !selected?.guideChannelId ||
      !selected?.liveProgramEndUnix
    ) {
      return;
    }
    if (nowUnix >= selected.liveProgramEndUnix) {
      const ch = unifiedGuideChannels.find(
        (c) => String(c.id) === String(selected.guideChannelId)
      );
      if (ch) {
        const nextSlotItem = channelToPlayableItem(ch, null, nowUnix);
        if (nextSlotItem) setSelected(nextSlotItem);
      }
    }
  }, [nowUnix, selected, unifiedGuideChannels]);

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

    let nextSelected;
    if (item.is_series && !ep) {
      const eps = await loadAndStore(item.id);
      const firstEp = eps[0] || null;
      nextSelected = firstEp ? { ...item, selectedEpisode: firstEp } : item;
    } else if (ep) {
      nextSelected = { ...item, selectedEpisode: ep };
    } else {
      nextSelected = item;
    }
    setSelected(nextSelected);
    syncUrlWithItem(nextSelected);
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
    if (!snap) return;

    // If a FAST scheduled linear program ended, roll into the channel's active scheduled slot
    if (snap.is_fast_linear && snap.guideChannelId) {
      const ch = (unifiedGuideRef.current || []).find(
        (c) => String(c.id) === String(snap.guideChannelId)
      );
      if (ch) {
        const nextSlotItem = channelToPlayableItem(ch, null, getSyncedNow());
        if (nextSlotItem) setSelected(nextSlotItem);
      }
      return;
    }

    if (isLiveItem(snap)) return;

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
  }, [advanceNextVideo, getSyncedNow]);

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

    // When user clicks Live TV, ensure a live channel is playing (preferring unified TV Guide)
    if (tab === "Live TV") {
      if (!selectedRef.current || !isLiveItem(selectedRef.current)) {
        if (unifiedGuideChannels.length > 0) {
          const firstGuide = channelToPlayableItem(
            unifiedGuideChannels[0],
            null,
            getSyncedNow()
          );
          if (firstGuide) {
            setSelected(firstGuide);
            return;
          }
        }
        const liveChannels = getLiveChannels(data);
        if (liveChannels.length > 0) {
          setSelected(liveChannels[0]);
        }
      }
    }
  }, [data, unifiedGuideChannels, getSyncedNow]);

  // ── Handle category selection ─────────────────────────────────────────
  const handleCategorySelect = useCallback((categoryName) => {
    trackEvent("select_category", { item_category: categoryName });
    setSelectedCategory(categoryName);
    setActiveTab("Series");
    setSearchQuery("");
  }, []);

  // ── Handle favorite toggle ────────────────────────────────────────────
  const handleToggleFav = useCallback(async (item) => {
    try { await Haptics.impact({ style: ImpactStyle.Medium }); } catch {}
    toggleFavorite(item);
  }, [toggleFavorite]);

  // ── Handle opening Share Modal ────────────────────────────────────────
  const handleOpenShare = useCallback(async (item, ep = null) => {
    if (!item) return;
    try { await Haptics.impact({ style: ImpactStyle.Light }); } catch {}
    trackEvent("share_open", { item_name: item.title || item.name || "", item_id: String(item.id ?? "") });
    setShareTarget({ item, episode: ep || item.selectedEpisode || null });
  }, []);

  // ── Derived categories ────────────────────────────────────────────────
  const categoryNames = (data?.categories || []).map((c) => c.name);

  // ── Searchable catalog combining unified TV Guide channels + VOD/Series ──
  const searchableItems = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const ch of unifiedGuideChannels) {
      const playable = channelToPlayableItem(ch, null, nowUnix);
      if (playable && !seen.has(String(playable.id))) {
        seen.add(String(playable.id));
        list.push(playable);
      }
    }
    const rest = [
      ...(data?.liveFeed ? [data.liveFeed] : []),
      ...(data?.categories?.flatMap((c) => c.content || []) || []),
    ];
    for (const item of rest) {
      if (item && item.id !== undefined && !seen.has(String(item.id))) {
        seen.add(String(item.id));
        list.push(item);
      }
    }
    return list;
  }, [unifiedGuideChannels, data, nowUnix]);

  // ── Hero content resolution ───────────────────────────────────────────
  const firstUnifiedPlayable =
    unifiedGuideChannels.length > 0
      ? channelToPlayableItem(unifiedGuideChannels[0], null, nowUnix)
      : null;
  const heroItem =
    selected ||
    firstUnifiedPlayable ||
    getLiveChannels(data)[0] ||
    data?.heroContent ||
    data?.liveFeed;
  const isLiveHero = isLiveItem(heroItem);

  // ── Loading state ─────────────────────────────────────────────────────
  if (loading || (resolvingDeepLink && !error)) return <SkeletonLoader />;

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
      <ConsentBanner />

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
                getSyncedNow={getSyncedNow}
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
                    {heroItem.channelNumber && (
                      <span className="hero-badge cat">Canal #{heroItem.channelNumber}</span>
                    )}
                    {heroItem.category && <span className="hero-badge cat">{heroItem.category}</span>}
                    {heroItem.programRating && (
                      <span className="hero-badge duration">{heroItem.programRating}</span>
                    )}
                    {heroItem.duration > 0 && (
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
                  {heroItem.currentProgramTitle && (
                    <p
                      className="web-hero-subtitle"
                      style={{
                        color: "#fde047",
                        margin: "2px 0 0",
                        fontSize: "15px",
                        fontWeight: "600",
                      }}
                    >
                      ▶ En emisión: {heroItem.currentProgramTitle}
                      {heroItem.programStartUnix && heroItem.programEndUnix
                        ? ` (${formatGuideClock(
                            heroItem.programStartUnix
                          )} – ${formatGuideClock(heroItem.programEndUnix)})`
                        : ""}
                      {heroItem.nextProgramTitle
                        ? `  •  Sigue: ${heroItem.nextProgramTitle}`
                        : ""}
                    </p>
                  )}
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
                  type="button"
                  className={`web-action-btn fav ${favIds.has(heroItem.id) ? "active" : ""}`}
                  onClick={() => handleToggleFav(heroItem)}
                  aria-label={favIds.has(heroItem.id) ? "Quitar de favoritos" : "Agregar a favoritos"}
                >
                  {favIds.has(heroItem.id) ? "❤️ Guardado" : "🤍 Favorito"}
                </button>

                <button
                  type="button"
                  className="web-action-btn share"
                  onClick={() => handleOpenShare(heroItem)}
                  aria-label="Compartir este contenido"
                >
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                    <path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z" />
                  </svg>
                  <span>Compartir</span>
                </button>

                <button
                  type="button"
                  className="web-action-btn info"
                  onClick={() => (isLiveHero ? setShowEpgModal(true) : setShowModal(true))}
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
              items={searchableItems.filter((i) => {
                const q = searchQuery.toLowerCase();
                return (
                  i.title?.toLowerCase().includes(q) ||
                  i.currentProgramTitle?.toLowerCase().includes(q)
                );
              })}
              rowEpisodes={rowEpisodes}
              selectedId={selected?.id}
              selectedEpisodeId={selected?.selectedEpisode?.id}
              favIds={favIds}
              onSelect={handleSelect}
              onToggleFavorite={handleToggleFav}
              onShare={handleOpenShare}
              onLoadEpisodes={loadAndStore}
              emptyMessage={`No se encontraron títulos que coincidan con "${searchQuery}".`}
            />
          ) : activeTab === "Live TV" ? (
            /* Live TV Interactive TV Guide EPG Grid View */
            <TvGuideGrid
              title="Transmisión En Vivo — Guía de Canales"
              channels={unifiedGuideChannels}
              nowUnix={nowUnix}
              selectedChannelId={selected?.guideChannelId}
              selectedItemId={selected?.id}
              favIds={favIds}
              onSelectItem={handleSelect}
              onToggleFavorite={handleToggleFav}
              onShareItem={handleOpenShare}
              loading={guideLoading}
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
              onShare={handleOpenShare}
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
        <p>
          <button type="button" className="consent-link" onClick={openConsentSettings}>
            Configurar cookies
          </button>
        </p>
      </footer>

      {/* ── Live TV EPG Guide Modal (from Hero & Player EPG button) ── */}
      {showEpgModal && (
        <EpgModal
          currentItem={heroItem}
          channels={unifiedGuideChannels}
          nowUnix={nowUnix}
          favIds={favIds}
          onSelectItem={handleSelect}
          onToggleFavorite={handleToggleFav}
          onShareItem={handleOpenShare}
          onClose={() => setShowEpgModal(false)}
          loading={guideLoading}
        />
      )}

      {/* ── Detail Info Modal ── */}
      {showModal && heroItem && (
        <InfoModal
          item={heroItem}
          episodes={heroItem?.id ? (rowEpisodes[heroItem.id] || []) : []}
          onPlayEpisode={handleSelect}
          onShare={handleOpenShare}
          onClose={() => setShowModal(false)}
        />
      )}

      {/* ── Social Share & Direct Link Modal ── */}
      {shareTarget && (
        <ShareModal
          item={shareTarget.item}
          episode={shareTarget.episode}
          onClose={() => setShareTarget(null)}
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
