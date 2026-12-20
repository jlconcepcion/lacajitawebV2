import { useState, useEffect, useRef } from "react";
import { sendTrackingPing } from "../utils/vastParser.js";
import { logger } from "../utils/logger.js";

/**
 * AdPlayer renders a VAST Pre-roll Ad video with countdown, skip functionality,
 * quartile tracking pings, and click-through link.
 *
 * @param {Object} props
 * @param {Object} props.adData - Parsed VAST ad data object
 * @param {Function} props.onAdComplete - Callback when ad finishes, is skipped, or errors
 */
export default function AdPlayer({ adData, onAdComplete }) {
  const videoRef = useRef(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(adData.duration || 0);
  const [isMuted, setIsMuted] = useState(false);
  const [canSkip, setCanSkip] = useState(false);
  const [skipCountdown, setSkipCountdown] = useState(
    adData.skipOffset !== null ? Math.ceil(adData.skipOffset) : null
  );

  // Tracked milestones flags
  const trackedRef = useRef({
    impression: false,
    start: false,
    firstQuartile: false,
    midpoint: false,
    thirdQuartile: false,
    complete: false,
    skip: false,
  });

  // Autoplay fallback: browsers block unmuted autoplay when the page was opened
  // without a user gesture (e.g. a shared deep link). The ad would then stay on
  // its first frame with no controls. Retry muted (always allowed); the ad still
  // plays in full and the user can unmute with the sound button.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const first = video.play();
    if (first && typeof first.catch === "function") {
      first.catch(() => {
        video.muted = true;
        setIsMuted(true);
        const second = video.play();
        if (second && typeof second.catch === "function") {
          second.catch(() => {
            logger.warn("Ad autoplay blocked even when muted");
            onAdComplete();
          });
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adData]);

  // Track impressions on mount
  useEffect(() => {
    if (!trackedRef.current.impression && adData.impressions?.length) {
      adData.impressions.forEach((url) => sendTrackingPing(url));
      trackedRef.current.impression = true;
    }
  }, [adData]);

  // Handle Video Time Update & Milestones
  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;

    const cur = video.currentTime;
    const dur = video.duration || adData.duration || 0;
    setCurrentTime(cur);
    if (dur > 0 && dur !== duration) {
      setDuration(dur);
    }

    // Skip countdown calculation
    if (adData.skipOffset !== null) {
      const remainingToSkip = Math.ceil(adData.skipOffset - cur);
      if (remainingToSkip <= 0) {
        setCanSkip(true);
        setSkipCountdown(0);
      } else {
        setSkipCountdown(remainingToSkip);
      }
    }

    // Milestones tracking
    if (dur > 0) {
      const progress = cur / dur;

      // Start ping (0s+)
      if (cur > 0.2 && !trackedRef.current.start) {
        trackedRef.current.start = true;
        (adData.trackingEvents?.start || []).forEach((url) => sendTrackingPing(url));
      }

      // First Quartile (25%)
      if (progress >= 0.25 && !trackedRef.current.firstQuartile) {
        trackedRef.current.firstQuartile = true;
        (adData.trackingEvents?.firstQuartile || []).forEach((url) => sendTrackingPing(url));
      }

      // Midpoint (50%)
      if (progress >= 0.5 && !trackedRef.current.midpoint) {
        trackedRef.current.midpoint = true;
        (adData.trackingEvents?.midpoint || []).forEach((url) => sendTrackingPing(url));
      }

      // Third Quartile (75%)
      if (progress >= 0.75 && !trackedRef.current.thirdQuartile) {
        trackedRef.current.thirdQuartile = true;
        (adData.trackingEvents?.thirdQuartile || []).forEach((url) => sendTrackingPing(url));
      }
    }
  };

  // Skip handler
  const handleSkip = () => {
    if (!trackedRef.current.skip) {
      trackedRef.current.skip = true;
      (adData.trackingEvents?.skip || []).forEach((url) => sendTrackingPing(url));
    }
    onAdComplete();
  };

  // End handler
  const handleEnded = () => {
    if (!trackedRef.current.complete) {
      trackedRef.current.complete = true;
      (adData.trackingEvents?.complete || []).forEach((url) => sendTrackingPing(url));
    }
    onAdComplete();
  };

  // Error handler (fail-open: never block user content)
  const handleError = (e) => {
    logger.warn("Ad playback error, falling through to content", e);
    onAdComplete();
  };

  // Click-through advertiser link
  const handleClickThrough = () => {
    if (!adData.clickThrough) return;
    (adData.clickTracking || []).forEach((url) => sendTrackingPing(url));
    window.open(adData.clickThrough, "_blank", "noopener,noreferrer");
  };

  // Toggle Mute
  const toggleMute = () => {
    if (videoRef.current) {
      videoRef.current.muted = !videoRef.current.muted;
      setIsMuted(videoRef.current.muted);
    }
  };

  const timeLeft = Math.max(0, Math.ceil(duration - currentTime));

  return (
    <div className="web-ad-player-container">
      <video
        ref={videoRef}
        src={adData.mediaUrl}
        autoPlay
        playsInline
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
        onError={handleError}
        className="web-ad-video-element"
      />

      {/* Modern Ad UI Overlay */}
      <div className="web-ad-overlay">
        {/* Top bar: Ad badge + Time remaining */}
        <div className="web-ad-top-bar">
          <div className="web-ad-badge-group">
            <span className="web-ad-badge">PUBLICIDAD</span>
            <span className="web-ad-timer">
              El video comenzará en {timeLeft}s
            </span>
          </div>

          {/* Sound toggle button */}
          <button
            onClick={toggleMute}
            className="web-ad-sound-btn"
            aria-label={isMuted ? "Activar sonido del anuncio" : "Silenciar anuncio"}
          >
            {isMuted ? "🔇" : "🔊"}
          </button>
        </div>

        {/* Bottom bar: Advertiser link + Skip button */}
        <div className="web-ad-bottom-bar">
          {adData.clickThrough ? (
            <button
              onClick={handleClickThrough}
              className="web-ad-link-btn"
              title="Visitar sitio del anunciante"
            >
              Visitar anunciante ↗
            </button>
          ) : (
            <div />
          )}

          <div className="web-ad-skip-container">
            {adData.skipOffset !== null && (
              canSkip ? (
                <button
                  onClick={handleSkip}
                  className="web-ad-skip-btn can-skip"
                  id="vast-skip-ad-btn"
                >
                  Saltar anuncio <span className="skip-arrow">►|</span>
                </button>
              ) : (
                <div className="web-ad-skip-btn waiting" id="vast-skip-countdown">
                  Saltar en {skipCountdown}s
                </div>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
