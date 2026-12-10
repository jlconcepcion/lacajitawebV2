import { useState, useEffect, useRef, useCallback } from "react";
import Hls from "hls.js";
import { sanitizeEmbed, isValidEmbedHtml } from "../utils/sanitize.js";
import { validateEmbedUrl } from "../utils/validation.js";
import { logger } from "../utils/logger.js";
import { isLiveItem } from "../utils/mediaUtils.js";
import { fetchAndParseVast } from "../utils/vastParser.js";
import AdPlayer from "./AdPlayer.jsx";

export default function PlaybackArea({ item, onProgress, onEnded, onOpenEpg, getSyncedNow }) {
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

    const handlePlay = () => setIsPlaying(true);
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
  }, [onProgress]);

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
      } else if ((e.key === "g" || e.key === "G") && isLiveItem(item) && onOpenEpg) {
        e.preventDefault();
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
        onOpenEpg();
      } else if (e.key === "ArrowLeft") {
        if (video && !isLiveItem(item)) video.currentTime = Math.max(0, video.currentTime - 10);
      } else if (e.key === "ArrowRight") {
        if (video && video.duration && !isLiveItem(item)) video.currentTime = Math.min(video.duration, video.currentTime + 10);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [embed, item, onOpenEpg]);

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

  // Open EPG Guide (exiting fullscreen if active so modal is visible)
  const handleOpenEpgClick = () => {
    if (!onOpenEpg) return;
    const exit =
      document.exitFullscreen ||
      document.webkitExitFullscreen ||
      document.mozCancelFullScreen;
    if (
      (document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.mozFullScreenElement) &&
      exit
    ) {
      exit.call(document).catch(() => {});
    }
    if (embedFullscreen) setEmbedFullscreen(false);
    onOpenEpg();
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

        {/* Custom Web OTT Player Controls Overlay */}
        <div className="web-player-overlay">
          <div className="web-player-controls-bar">
            {/* Play/Pause Button */}
            <button onClick={togglePlay} className="web-player-btn play-btn" aria-label={isPlaying ? "Pausar" : "Reproducir"}>
              {isPlaying ? "❚❚" : "►"}
            </button>

            {/* Mute Button */}
            <button onClick={toggleMute} className="web-player-btn volume-btn" aria-label={isMuted ? "Activar sonido" : "Silenciar"}>
              {isMuted ? "🔇" : "🔊"}
            </button>

            {/* Title / Status */}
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

            <div className="web-player-right-actions">
              {/* EPG Guide Button for Live TV */}
              {isLiveItem(item) && onOpenEpg && (
                <button
                  type="button"
                  onClick={handleOpenEpgClick}
                  className="web-player-btn epg-btn"
                  title="Guía EPG de programación (G)"
                  aria-label="Abrir guía EPG de programación"
                >
                  📺 EPG
                </button>
              )}

              {/* Quality Switcher (HLS) */}
              {qualityLevels.length > 0 && (
                <div className="web-quality-dropdown">
                  <button
                    className="web-player-btn quality-btn"
                    onClick={() => setShowQualityMenu(!showQualityMenu)}
                    title="Calidad de video"
                  >
                    ⚙️ {qualityLevels.find((q) => q.id === currentLevel)?.label || "Auto"}
                  </button>
                  {showQualityMenu && (
                    <div className="web-quality-menu">
                      {qualityLevels.map((lvl) => (
                        <button
                          key={lvl.id}
                          className={`web-quality-option ${currentLevel === lvl.id ? "active" : ""}`}
                          onClick={() => handleQualityChange(lvl.id)}
                        >
                          {lvl.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* PiP Button */}
              {document.pictureInPictureEnabled && (
                <button onClick={handlePiP} className="web-player-btn pip-btn" title="Modo PiP (Ventana Flotante)">
                  🗔 PiP
                </button>
              )}

              {/* Theatre Mode Button */}
              <button
                onClick={() => setIsTheatre(!isTheatre)}
                className={`web-player-btn theatre-btn ${isTheatre ? "active" : ""}`}
                title="Modo Teatro (Ampliar pantalla)"
              >
                🎭 {isTheatre ? "Normal" : "Teatro"}
              </button>

              {/* Fullscreen Button */}
              <button
                onClick={handleFullscreen}
                className={`web-player-btn fs-btn ${isFullscreen ? "active" : ""}`}
                title="Pantalla Completa (F)"
              >
                {isFullscreen ? "🗗 Salir" : "⛶ Fullscreen"}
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
