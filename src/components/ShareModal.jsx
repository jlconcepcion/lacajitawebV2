import { useState, useEffect, useMemo } from "react";
import { isLiveItem } from "../utils/mediaUtils.js";
import {
  buildShareUrl,
  buildShareTitleAndText,
  getShareImageUrl,
  getSocialShareLinks,
  copyTextToClipboard,
} from "../utils/shareUtils.js";

export default function ShareModal({ item, episode = null, onClose }) {
  const [copied, setCopied] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);

  useEffect(() => {
    setThumbFailed(false);
  }, [item, episode]);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const targetEp = episode || item?.selectedEpisode || null;

  const shareUrl = useMemo(
    () => buildShareUrl(item, targetEp),
    [item, targetEp]
  );

  const previewImageUrl = useMemo(
    () => getShareImageUrl(item, targetEp),
    [item, targetEp]
  );

  const { displayTitle, shareText } = useMemo(
    () => buildShareTitleAndText(item, targetEp),
    [item, targetEp]
  );

  const socialLinks = useMemo(
    () => getSocialShareLinks(shareUrl, shareText, displayTitle),
    [shareUrl, shareText, displayTitle]
  );

  if (!item) return null;

  const isLive = isLiveItem(item);
  const isSeries = Boolean(item.is_series);
  const previewDesc =
    targetEp?.description?.trim() ||
    item.description?.trim() ||
    shareText;
  const hostLabel =
    typeof window !== "undefined" && window.location?.host
      ? window.location.host
      : "lacajitatv.com";

  const canNativeShare =
    typeof navigator !== "undefined" && typeof navigator.share === "function";

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2600);
    }
  };

  const handleSocialClick = (network, url) => {
    if (network === "email") {
      window.location.href = url;
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer,width=620,height=540");
  };

  const handleNativeShare = async () => {
    try {
      await navigator.share({
        title: displayTitle,
        text: shareText,
        url: shareUrl,
      });
    } catch {
      // User dismissed native share sheet
    }
  };

  return (
    <div
      className="modal-overlay share-modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Compartir contenido"
    >
      <div
        className="modal-card share-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="Cerrar ventana de compartir"
        >
          ✕
        </button>

        <div className="share-modal-top-heading">
          <h2 className="share-modal-title">Compartir contenido</h2>
          <p className="share-modal-top-sub">
            El enlace incluye la miniatura y lleva directo a la reproducción.
          </p>
        </div>

        {/* Social Link Thumbnail Preview Card */}
        <div className="share-og-preview-card" aria-label="Vista previa de la tarjeta del enlace">
          <div className="share-og-preview-media">
            <img
              src={thumbFailed ? "./icon-192.png" : previewImageUrl}
              alt={displayTitle}
              className="share-og-preview-img"
              onError={() => setThumbFailed(true)}
            />
            <span
              className={`badge share-og-badge ${
                isLive ? "badge-live" : isSeries ? "badge-series" : "badge-vod"
              }`}
            >
              {isLive
                ? "EN VIVO"
                : targetEp
                ? "EPISODIO"
                : isSeries
                ? "SERIE"
                : "CONTENIDO"}
            </span>
          </div>
          <div className="share-og-preview-body">
            <span className="share-og-domain">{hostLabel} • LaCajitaTV</span>
            <strong className="share-og-title" title={displayTitle}>
              {displayTitle}
            </strong>
            <p className="share-og-desc">{previewDesc}</p>
          </div>
        </div>

        {/* Direct Link Copy Box */}
        <div className="share-link-section">
          <label htmlFor="share-direct-url" className="share-section-label">
            Enlace directo con miniatura
          </label>
          <div className="share-link-box">
            <input
              id="share-direct-url"
              type="text"
              readOnly
              value={shareUrl}
              className="share-link-input"
              onFocus={(e) => e.currentTarget.select()}
              aria-label="URL directa para compartir"
            />
            <button
              type="button"
              className={`share-copy-btn ${copied ? "copied" : ""}`}
              onClick={handleCopy}
            >
              {copied ? "✓ ¡Copiado!" : "Copiar link"}
            </button>
          </div>
        </div>

        {/* Social Media Direct Buttons */}
        <div className="share-social-section">
          <span className="share-section-label">Compartir en redes sociales</span>
          <div className="share-social-grid">
            {/* WhatsApp */}
            <button
              type="button"
              className="share-social-btn whatsapp"
              onClick={() => handleSocialClick("whatsapp", socialLinks.whatsapp)}
              aria-label="Compartir en WhatsApp"
            >
              <span className="share-social-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                  <path d="M20.52 3.48A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.95L0 24l6.33-1.66a11.86 11.86 0 0 0 5.72 1.46h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.16-3.43-8.42zM12.06 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.76.98 1-3.66-.24-.38a9.86 9.86 0 0 1-1.51-5.25c0-5.45 4.44-9.89 9.91-9.89 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.46-4.44 9.9-9.9 9.9zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.65.08-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.48-1.77-1.66-2.07-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.53.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.48-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.42-.07-.12-.27-.2-.57-.35z" />
                </svg>
              </span>
              <span>WhatsApp</span>
            </button>

            {/* Facebook */}
            <button
              type="button"
              className="share-social-btn facebook"
              onClick={() => handleSocialClick("facebook", socialLinks.facebook)}
              aria-label="Compartir en Facebook"
            >
              <span className="share-social-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                  <path d="M24 12.07C24 5.41 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.79-4.7 4.53-4.7 1.31 0 2.69.24 2.69.24v2.97h-1.52c-1.49 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z" />
                </svg>
              </span>
              <span>Facebook</span>
            </button>

            {/* X / Twitter */}
            <button
              type="button"
              className="share-social-btn x-twitter"
              onClick={() => handleSocialClick("x", socialLinks.x)}
              aria-label="Compartir en X"
            >
              <span className="share-social-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </span>
              <span>X</span>
            </button>

            {/* Telegram */}
            <button
              type="button"
              className="share-social-btn telegram"
              onClick={() => handleSocialClick("telegram", socialLinks.telegram)}
              aria-label="Compartir en Telegram"
            >
              <span className="share-social-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                  <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
                </svg>
              </span>
              <span>Telegram</span>
            </button>

            {/* Email */}
            <button
              type="button"
              className="share-social-btn email"
              onClick={() => handleSocialClick("email", socialLinks.email)}
              aria-label="Compartir por correo electrónico"
            >
              <span className="share-social-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                  <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z" />
                </svg>
              </span>
              <span>Correo</span>
            </button>
          </div>
        </div>

        {/* Native OS Share Option (Mobile / Supported Desktop Browsers) */}
        {canNativeShare && (
          <button
            type="button"
            className="share-native-btn"
            onClick={handleNativeShare}
          >
            Compartir con otra aplicación...
          </button>
        )}
      </div>
    </div>
  );
}
