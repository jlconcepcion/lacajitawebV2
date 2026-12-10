import { useState, useEffect, useRef, useCallback } from "react";
import { fetchEmbedSettings, fetchTvGuide } from "../utils/api.js";
import { captureError } from "../utils/logger.js";

const DEFAULT_GUIDE_CHANNEL = import.meta.env.VITE_TV_GUIDE_CHANNEL || "186";
const CLOCK_TICK_MS = 30_000;
const GUIDE_REFRESH_MS = 15 * 60 * 1000;

export function useTvGuide() {
  const [guideData, setGuideData] = useState(null);
  const [guideTitle, setGuideTitle] = useState("Guía de Programación En Vivo");
  const [guideLoading, setGuideLoading] = useState(true);
  const [guideError, setGuideError] = useState(null);
  const clockOffsetRef = useRef(0);
  const [nowUnix, setNowUnix] = useState(() => Math.floor(Date.now() / 1000));

  const getSyncedNow = useCallback(() => {
    return Math.floor(Date.now() / 1000) + clockOffsetRef.current;
  }, []);

  const loadGuide = useCallback(async (isBackground = false) => {
    try {
      if (!isBackground) {
        setGuideLoading(true);
        setGuideError(null);
      }

      let channelCode = DEFAULT_GUIDE_CHANNEL;
      try {
        const settingsRes = await fetchEmbedSettings();
        const s = settingsRes?.settings;
        if (s?.tv_guide_enabled === false) {
          setGuideData(null);
          return;
        }
        if (s?.tv_guide_channel) {
          channelCode = String(s.tv_guide_channel);
        }
        if (s?.tv_guide_title && s.tv_guide_title !== "TV Guide") {
          setGuideTitle(s.tv_guide_title);
        }
      } catch {
        // Fallback to DEFAULT_GUIDE_CHANNEL ("186") if settings endpoint fails transiently
      }

      const guide = await fetchTvGuide(channelCode, 2);
      if (guide?.currentTime) {
        clockOffsetRef.current =
          Math.floor(Number(guide.currentTime)) - Math.floor(Date.now() / 1000);
      }
      setNowUnix(Math.floor(Date.now() / 1000) + clockOffsetRef.current);
      setGuideData(guide);
    } catch (err) {
      if (!isBackground) {
        setGuideError(err?.message || "No se pudo cargar la guía de TV");
      }
      captureError(err, "in useTvGuide");
    } finally {
      if (!isBackground) {
        setGuideLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadGuide(false);

    const tickId = setInterval(() => {
      setNowUnix(Math.floor(Date.now() / 1000) + clockOffsetRef.current);
    }, CLOCK_TICK_MS);

    const refreshId = setInterval(() => {
      loadGuide(true);
    }, GUIDE_REFRESH_MS);

    return () => {
      clearInterval(tickId);
      clearInterval(refreshId);
    };
  }, [loadGuide]);

  return {
    guideData,
    guideTitle,
    guideLoading,
    guideError,
    nowUnix,
    getSyncedNow,
    refreshGuide: () => loadGuide(false),
  };
}
