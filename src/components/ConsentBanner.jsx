import { useEffect, useState } from "react";
import { getConsentChoice, grantAnalytics, denyAnalytics } from "../utils/analytics.js";
import "./ConsentBanner.css";

// Public URL of the privacy policy (docs/politica-privacidad-ue.html once published).
export const PRIVACY_POLICY_URL = "https://lacajita.tv/politica-privacidad";

const OPEN_EVENT = "lacajita:open-consent";

// Called from any "Configurar cookies" link to reopen the banner.
export function openConsentSettings() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export default function ConsentBanner() {
  const [open, setOpen] = useState(() => getConsentChoice() === null);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, []);

  if (!open) return null;

  const accept = () => {
    grantAnalytics();
    setOpen(false);
  };
  const reject = () => {
    denyAnalytics();
    setOpen(false);
  };

  return (
    <div className="consent-banner" role="dialog" aria-modal="false" aria-labelledby="consent-title">
      <div className="consent-text">
        <strong id="consent-title">Tu privacidad</strong>
        <p>
          Con tu permiso usamos Google Analytics para medir qué contenido se ve y mejorar la app.
          Los anuncios de vídeo se muestran siempre para poder ofrecer el servicio gratuito.{" "}
          <a href={PRIVACY_POLICY_URL} target="_blank" rel="noopener noreferrer">
            Política de privacidad
          </a>
        </p>
      </div>
      <div className="consent-actions">
        <button type="button" className="consent-btn" onClick={reject}>
          Rechazar
        </button>
        <button type="button" className="consent-btn consent-btn-primary" onClick={accept}>
          Aceptar
        </button>
      </div>
    </div>
  );
}
