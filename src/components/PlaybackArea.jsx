import { useState, useEffect, useRef, useCallback } from "react";
import Hls from "hls.js";
import { sanitizeEmbed, isValidEmbedHtml } from "../utils/sanitize.js";
import { validateEmbedUrl } from "../utils/validation.js";
import { logger } from "../utils/logger.js";
import { trackEvent } from "../utils/analytics.js";
import { isLiveItem } from "../utils/mediaUtils.js";
import { fetchAndParseVast } from "../utils/vastParser.js";
import AdPlayer from "./AdPlayer.jsx";

export default function PlaybackArea({ item, onProgress, onEnded, getSyncedNow }) {
  const videoRef   = useRef(null);
  const wrapperRef = useRef(null);
  const hlsRef     = useRef(null);

  const [epSrc, setEpSrc]                     = useState(null);
  const [epEmbed, setEpEmbed]                 = useState(null);
  const [isFullscreen, setIsFullscreen]       = useState(false);
  const [embedFullscreen, setEmbedFullscreen] = useState(false);
  const [isTheatre, setIsTheatre]             = useState(false);
  const [isPlaying, setIsPlaying]             = useState(true);
  const [isMuted, setIsMuted]                 = useState(false);
  const [qualityLevels, setQualityLevels]     = useState([]);
  const [currentLevel, setCurrentLevel]       = useState(-1);
  const [showQualityMenu, setShowQualityMenu] = useState(false);

  // VAST Pre-roll Ad state
  const hasVast = !!(item?.vast_tag_url || item?.category_vast_tag_url || item?.categoryVastTagUrl);
  const [adData, setAdData]                   = useState(null);
  const [adCompleted, setAdCompleted]         = useState(!hasVast);
  const [adLoading, setAdLoading]             = useState(hasVast);

  useEffect(() => {
    setEpSrc(null);
    setEpEmbed(null);
    setEmbedFullscreen(false);
    if (item.is_series && item.selectedEpisode) {
      setEpSrc(item.selectedEpisode.stream_url || item.selectedEpisode.file_url);
      setEpEmbed(item.selectedEpisode.embed_url);
    }
  }, [item]);

  // VAST Ad lifecycle for current item
  useEffect(() => {
    let isCancelled = false;
    const vastUrl = item?.vast_tag_url || item?.category_vast_tag_url || item?.categoryVastTagUrl;

    setAdData(null);
    if (vastUrl) {
      setAdCompleted(false);
      setAdLoading(true);
      fetchAndParseVast(vastUrl)
        .then((parsed) => {
          if (isCancelled) return;
          if (parsed && parsed.mediaUrl) {
            setAdData(parsed);
          } else {
            setAdCompleted(true);
          }
        })
        .catch((err) => {
          logger.warn("VAST fetch error, skipping ad", err);
          if (!isCancelled) setAdCompleted(true);
        })
        .finally(() => {
          if (!isCancelled) setAdLoading(false);
        });
    } else {
      setAdCompleted(true);
      setAdLoading(false);
    }

    return () => {
      isCancelled = true;
    };
  }, [item]);

  const src   = item.is_series ? epSrc   : (item.stream_url || item.file_url);
  const embed = item.is_series ? epEmbed : item.embed_url;

  // Sync embedFullscreen / theatre state
  useEffect(() => {
    if (embedFullscreen) {
      document.body.classList.add("embed-fullscreen-active");
    } else {
      document.body.classList.remove("embed-fullscreen-active");
    }
    return () => document.body.classList.remove("embed-fullscreen-active");
  }, [embedFullscreen]);

  // HLS & Video setup (only when ad is completed)
  useEffect(() => {
    if (!adCompleted || !src) return;
    const video = videoRef.current;
    if (!video) return;

    setQualityLevels([]);
    setCurrentLevel(-1);

    const isDirectFile = /\.(mp4|webm|ogg)(\?|$)/i.test(src);
    const isHls =
      !isDirectFile &&
      (src.includes(".m3u8") ||
        src.includes("manifest") ||
        (!item.is_fast_linear &&
          (item.type === "live_feed" ||
            (item.category && String(item.category).toLowerCase().includes("live")))));
    let hls = null;

    const applyFastLiveSeek = () => {
      if (!item?.is_fast_linear || !item?.liveSeekStartUnix) return;
      const nowSec = getSyncedNow ? getSyncedNow() : Math.floor(Date.now() / 1000);
      let target = Math.max(0, nowSec - item.liveSeekStartUnix);
      if (Number.isFinite(video.duration) && video.duration > 0) {
        if (item.repeatIfShorter) {
          target = target % video.duration;
        }
        target = Math.min(target, Math.max(0, video.duration - 0.5));
      }
      try {
        video.currentTime = target;
      } catch {
        // Ignore seek errors before media is seekable
      }
    };

    const onLoadedMeta = () => applyFastLiveSeek();
    video.addEventListener("loadedmetadata", onLoadedMeta, { once: true });

    if (Hls.isSupported() && isHls) {
      hls = new Hls({
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        enableWorker: false,
        lowLatencyMode: true,
      });

      hlsRef.current = hls;
      hls.loadSource(src);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (event, data) => {
        if (data.levels && data.levels.length > 1) {
          const levels = data.levels.map((lvl, index) => ({
            id: index,
            height: lvl.height,
            bitrate: lvl.bitrate,
            label: lvl.height ? `${lvl.height}p` : `Nivel ${index + 1}`,
          }));
          setQualityLevels([{ id: -1, label: "Auto" }, ...levels]);
        }
        video.play().then(() => setIsPlaying(true)).catch(err => {
          logger.warn("Auto-play prevented by browser policy", err);
          setIsPlaying(false);
        });
      });

      hls.on(Hls.Events.ERROR, (event, data) => {
        if (data.fatal) {
          switch (data.type) {
            case Hls.ErrorTypes.NETWORK_ERROR:
              logger.warn("HLS network error, attempting recovery...");
              hls.startLoad();
              break;
            case Hls.ErrorTypes.MEDIA_ERROR:
              logger.warn("HLS media error, attempting recovery...");
              hls.recoverMediaError();
              break;
            default:
              logger.warn("HLS unrecoverable error, switching to native video player...");
              hls.destroy();
              hls = null;
              hlsRef.current = null;
              video.src = src;
              video.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
              break;
          }
        }
      });

      return () => {
        video.removeEventListener("loadedmetadata", onLoadedMeta);
        if (hls) {
          hls.destroy();
          hlsRef.current = null;
        }
      };
    } else {
      video.src = src;
      if (video.readyState >= 1) applyFastLiveSeek();
      video.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      return () => {
        video.removeEventListener("loadedmetadata", onLoadedMeta);
      };
    }
  }, [src, item, adCompleted, getSyncedNow]);

  // Track time update & play state
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handleTimeUpdate = () => {
      if (!video.duration) return;
      // Send both ratio (for progress bar) and raw times (for countdown logic)
      if (onProgress) {
        onProgress({
          ratio:       video.currentTime / video.duration,
          currentTime: video.currentTime,
          duration:    video.duration,
        });
      }
    };

    const handlePlay = () => {
      setIsPlaying(true);
      trackEvent("video_play", {
        item_name: item?.title || item?.name || "",
        item_id: String(item?.id ?? ""),
        content_type: isLiveItem(item) ? "live" : "vod",
      });
    };
    const handlePause = () => setIsPlaying(false);
    const handleVolume = () => setIsMuted(video.muted);

    video.addEventListener("timeupdate", handleTimeUpdate);
    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);
    video.addEventListener("volumechange", handleVolume);

    return () => {
      video.removeEventListener("timeupdate", handleTimeUpdate);
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("pause", handlePause);
      video.removeEventListener("volumechange", handleVolume);
    };
  }, [onProgress, item, src, adCompleted]);

  // Watch-time tracking for GA4 (video_watch / video_complete).
  // Counts only real playback: advances of currentTime while playing.
  // Seeks (jumps > 2 s) and paused time are ignored.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const meta = () => ({
      item_name: item?.title || item?.name || "",
      item_id: String(item?.id ?? ""),
      content_type: isLiveItem(item) ? "live" : "vod",
    });

    let watched = 0;
    let lastTime = null;

    const flush = (reason) => {
      if (watched >= 1) {
        trackEvent("video_watch", {
          ...meta(),
          seconds_watched: Math.round(watched),
          reason,
        });
      }
      watched = 0;
    };

    const onTimeUpdate = () => {
      const t = video.currentTime;
      if (!video.paused && lastTime !== null) {
        const delta = t - lastTime;
        if (delta > 0 && delta <= 2) watched += delta;
      }
      lastTime = t;
    };
    const onPlaying = () => { lastTime = video.currentTime; };
    const onSeeking = () => { lastTime = null; };
    const onPause = () => { flush("pause"); lastTime = null; };
    const onEnded = () => {
      flush("ended");
      if (!isLiveItem(item)) trackEvent("video_complete", meta());
      lastTime = null;
    };

    // Periodic flush so a long session is not lost if the tab closes.
    const interval = setInterval(() => flush("interval"), 60000);

    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("seeking", onSeeking);
    video.addEventListener("pause", onPause);
    video.addEventListener("ended", onEnded);

    return () => {
      flush("unmount");
      clearInterval(interval);
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("seeking", onSeeking);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ended", onEnded);
    };
  }, [item, src, adCompleted]);

  // Fullscreen API listener
  useEffect(() => {
    const onFSChange = () => {
      const inFS = !!(
        document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.mozFullScreenElement
      );
      setIsFullscreen(inFS);
    };
    document.addEventListener("fullscreenchange",       onFSChange);
    document.addEventListener("webkitfullscreenchange", onFSChange);
    document.addEventListener("mozfullscreenchange",    onFSChange);
    return () => {
      document.removeEventListener("fullscreenchange",       onFSChange);
      document.removeEventListener("webkitfullscreenchange", onFSChange);
      document.removeEventListener("mozfullscreenchange",    onFSChange);
    };
  }, []);

  // Keyboard Shortcuts listener (Space, K, F, M, ArrowLeft, ArrowRight)
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Don't trigger if user is typing in search input or text field
      if (["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;

      const video = videoRef.current;
      if (!video && !embed) return;

      if (e.key === " " || e.key === "k") {
        e.preventDefault();
        if (video) {
          if (video.paused) video.play();
          else video.pause();
        }
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        handleFullscreen();
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        if (video) {
          video.muted = !video.muted;
          setIsMuted(video.muted);
        }
      } else if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        setIsTheatre((prev) => !prev);
      } else if (e.key === "ArrowLeft") {
        if (video && !isLiveItem(item)) video.currentTime = Math.max(0, video.currentTime - 10);
      } else if (e.key === "ArrowRight") {
        if (video && video.duration && !isLiveItem(item)) video.currentTime = Math.min(video.duration, video.currentTime + 10);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [embed, item]);

  // Fullscreen handler
  const handleFullscreen = useCallback(() => {
    if (embed) {
      setEmbedFullscreen(!embedFullscreen);
      return;
    }
    if (isFullscreen) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen;
      if (exit) exit.call(document).catch(() => {});
    } else {
      const el = wrapperRef.current || videoRef.current;
      if (!el) return;
      const req = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen;
      if (req) req.call(el).catch(() => {});
    }
  }, [isFullscreen, embed, embedFullscreen]);

  // Picture in Picture
  const handlePiP = async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await video.requestPictureInPicture();
      }
    } catch (e) {
      logger.warn("PiP failed", e);
    }
  };

  // Change HLS quality level
  const handleQualityChange = (levelId) => {
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelId;
      setCurrentLevel(levelId);
      setShowQualityMenu(false);
    }
  };

  // Toggle play/pause
  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) video.play();
    else video.pause();
  };

  // Toggle mute
  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
  };

  // Handle video ended (loop FAST short programs until scheduled slot ends)
  const handleVideoEnded = () => {
    const video = videoRef.current;
    if (item?.is_fast_linear && item?.repeatIfShorter && video) {
      const nowSec = getSyncedNow ? getSyncedNow() : Math.floor(Date.now() / 1000);
      if (!item.liveProgramEndUnix || nowSec < item.liveProgramEndUnix - 2) {
        video.currentTime = 0;
        video.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
        return;
      }
    }
    if (onEnded) onEnded();
  };

  // Pre-roll Ad Render
  if (!adCompleted && adData) {
    return (
      <div ref={wrapperRef} className={`web-player-wrapper ${isTheatre ? "theatre-mode" : ""}`}>
        <AdPlayer
          adData={adData}
          onAdComplete={() => {
            setAdCompleted(true);
            setAdData(null);
          }}
        />
      </div>
    );
  }

  // Ad loading fallback
  if (!adCompleted && adLoading) {
    return (
      <div ref={wrapperRef} className={`web-player-wrapper ${isTheatre ? "theatre-mode" : ""}`}>
        <div className="web-player-fallback web-ad-loading-wrap">
          {item.thumbnail && <img src={item.thumbnail} alt={item.title} />}
          <div className="web-ad-loading-spinner-overlay">
            <div className="spinner" />
          </div>
        </div>
      </div>
    );
  }

  // Embed Player Render
  if (embed) {
    if (isValidEmbedHtml(embed)) {
      const cleanEmbed = sanitizeEmbed(embed);
      if (!cleanEmbed) {
        return (
          <div className="embed-error">
            <p>Contenido no disponible</p>
          </div>
        );
      }
      return (
        <div ref={wrapperRef} className="embed-wrapper">
          <div dangerouslySetInnerHTML={{ __html: cleanEmbed }} style={{ width: "100%", height: "100%" }} />
        </div>
      );
    }

    if (!validateEmbedUrl(embed)) {
      return (
        <div className="embed-error">
          <p>URL de contenido inválida</p>
        </div>
      );
    }

    const embedUrl = embed + (embed.includes("?") ? "&" : "?") + "autoplay=true";
    return (
      <div ref={wrapperRef} className="embed-wrapper">
        <iframe
          src={embedUrl}
          style={{ width: "100%", height: "100%", border: "none" }}
          allow="autoplay; fullscreen"
          title={item.title || "player"}
          sandbox="allow-scripts allow-popups allow-presentation"
        />
      </div>
    );
  }

  // Native / HLS Player Render
  if (src) {
    return (
      <div ref={wrapperRef} className={`web-player-wrapper ${isTheatre ? "theatre-mode" : ""}`}>
        <video
          ref={videoRef}
          playsInline
          autoPlay
          onEnded={handleVideoEnded}
          poster={item.thumbnail}
          onClick={togglePlay}
          className="web-video-element"
        />

        {/* YouTube-style Traditional Player Controls Overlay */}
        <div className={`web-player-overlay ${showQualityMenu ? "menu-open" : ""}`}>
          <div className="web-player-controls-bar">
            {/* Left Group: Play/Pause, Mute, Live Badge & Title */}
            <div className="web-player-left-actions">
              {/* Play/Pause Icon Button */}
              <button
                type="button"
                onClick={togglePlay}
                className="web-player-btn icon-btn play-btn"
                title={isPlaying ? "Pausar (k)" : "Reproducir (k)"}
                aria-label={isPlaying ? "Pausar" : "Reproducir"}
              >
                {isPlaying ? (
                  <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
                    <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                )}
              </button>

              {/* Volume / Mute Icon Button */}
              <button
                type="button"
                onClick={toggleMute}
                className="web-player-btn icon-btn volume-btn"
                title={isMuted ? "Activar sonido (m)" : "Silenciar (m)"}
                aria-label={isMuted ? "Activar sonido" : "Silenciar"}
              >
                {isMuted ? (
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                    <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                    <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" />
                  </svg>
                )}
              </button>

              {/* Title / Live Indicator */}
              <div className="web-player-title-wrap">
                {isLiveItem(item) && (
                  <span className="web-player-live-tag">
                    <span className="live-dot" /> EN VIVO
                  </span>
                )}
                <span className="web-player-title-display">
                  {item.channelNumber ? `#${item.channelNumber} ` : ""}
                  {item.title}
                  {item.currentProgramTitle ? ` — ${item.currentProgramTitle}` : ""}
                  {item.selectedEpisode ? ` - ${item.selectedEpisode.title}` : ""}
                </span>
              </div>
            </div>

            {/* Right Group: Settings (Quality), Miniplayer (PiP), Theatre, Fullscreen */}
            <div className="web-player-right-actions">
              {/* Quality Switcher Gear (HLS) */}
              {qualityLevels.length > 0 && (
                <div className="web-quality-dropdown">
                  <button
                    type="button"
                    className={`web-player-btn icon-btn quality-btn ${showQualityMenu ? "active" : ""}`}
                    onClick={() => setShowQualityMenu(!showQualityMenu)}
                    title={`Calidad: ${qualityLevels.find((q) => q.id === currentLevel)?.label || "Auto"}`}
                    aria-label="Configuración de calidad"
                    aria-expanded={showQualityMenu}
                  >
                    <svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor" aria-hidden="true">
                      <path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z" />
                    </svg>
                    {(qualityLevels.find((q) => q.id === currentLevel)?.height || 0) >= 720 && (
                      <span className="web-player-hd-badge">HD</span>
                    )}
                  </button>
                  {showQualityMenu && (
                    <div className="web-quality-menu" role="menu" aria-label="Calidad de video">
                      <div className="web-quality-menu-header">Calidad</div>
                      {qualityLevels.map((lvl) => (
                        <button
                          type="button"
                          key={lvl.id}
                          role="menuitemradio"
                          aria-checked={currentLevel === lvl.id}
                          className={`web-quality-option ${currentLevel === lvl.id ? "active" : ""}`}
                          onClick={() => handleQualityChange(lvl.id)}
                        >
                          <span className="web-quality-check">
                            {currentLevel === lvl.id ? "✓" : ""}
                          </span>
                          <span>{lvl.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Picture-in-Picture (Miniplayer) Icon Button */}
              {document.pictureInPictureEnabled && (
                <button
                  type="button"
                  onClick={handlePiP}
                  className="web-player-btn icon-btn pip-btn"
                  title="Reproductor en miniatura (PiP)"
                  aria-label="Reproductor en miniatura"
                >
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                    <path d="M19 11h-8v6h8v-6zm4 8V4.98C23 3.88 22.1 3 21 3H3c-1.1 0-2 .88-2 1.98V19c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 .02H3V4.97h18v14.05z" />
                  </svg>
                </button>
              )}

              {/* Theatre Mode Icon Button */}
              <button
                type="button"
                onClick={() => setIsTheatre(!isTheatre)}
                className={`web-player-btn icon-btn theatre-btn ${isTheatre ? "active" : ""}`}
                title={isTheatre ? "Vista predeterminada (t)" : "Modo cine (t)"}
                aria-label={isTheatre ? "Salir de modo cine" : "Modo cine"}
              >
                {isTheatre ? (
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                    <path d="M19 7H5c-1.1 0-2 .9-2 2v6c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V9c0-1.1-.9-2-2-2zm0 8H5V9h14v6z" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                    <path d="M19 5H5c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 12H5V7h14v10z" />
                  </svg>
                )}
              </button>

              {/* Fullscreen Icon Button */}
              <button
                type="button"
                onClick={handleFullscreen}
                className={`web-player-btn icon-btn fs-btn ${isFullscreen ? "active" : ""}`}
                title={isFullscreen ? "Salir de pantalla completa (f)" : "Pantalla completa (f)"}
                aria-label={isFullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
              >
                {isFullscreen ? (
                  <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
                    <path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
                    <path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="web-player-fallback">
      <img src={item.thumbnail} alt={item.title} />
    </div>
  );
}
