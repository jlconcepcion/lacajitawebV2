// Google Analytics 4 (gtag.js) with Consent Mode v2.
//
// - Production builds only (local development never reaches the GA4 property).
// - Analytics storage is denied by default. The gtag.js script is downloaded
//   and no event is sent until the user accepts in the consent banner.
// - Rejecting (or revoking) removes the _ga cookies and stops all tracking.
// - Ads (VAST pre-roll) are not governed by this module: they are treated as
//   strictly necessary to deliver the free service.
const GA_MEASUREMENT_ID =
  import.meta.env.VITE_GA_MEASUREMENT_ID || 'G-BGPSKT3FTT';

const CONSENT_KEY = 'lacajita_analytics_consent'; // 'granted' | 'denied'

let initialized = false;
let scriptLoaded = false;
let analyticsGranted = false;

function readStoredConsent() {
  try {
    return localStorage.getItem(CONSENT_KEY);
  } catch {
    return null;
  }
}

function writeStoredConsent(value) {
  try {
    localStorage.setItem(CONSENT_KEY, value);
  } catch {
    // storage unavailable: the choice simply will not persist
  }
}

// Returns 'granted', 'denied', or null when the user has not chosen yet.
export function getConsentChoice() {
  return readStoredConsent();
}

function gtagSafe(...args) {
  if (analyticsGranted && typeof window.gtag === 'function') {
    window.gtag(...args);
  }
}

function loadGtagScript() {
  if (scriptLoaded) return;
  scriptLoaded = true;
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`;
  document.head.appendChild(script);
}

function deleteGaCookies() {
  document.cookie.split(';').forEach((cookie) => {
    const name = cookie.split('=')[0].trim();
    if (name === '_ga' || name.startsWith('_ga_')) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    }
  });
}

export function initAnalytics() {
  if (initialized || !GA_MEASUREMENT_ID || import.meta.env.DEV) return;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  initialized = true;

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function gtag() {
    window.dataLayer.push(arguments);
  };

  // Consent Mode v2: everything denied until the user chooses.
  window.gtag('consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    wait_for_update: 500,
  });
  window.gtag('js', new Date());
  // page views are sent manually on every tab change (the app is a SPA).
  window.gtag('config', GA_MEASUREMENT_ID, { send_page_view: false });

  if (readStoredConsent() === 'granted') {
    grantAnalytics();
  }
}

export function grantAnalytics() {
  if (!initialized) return;
  writeStoredConsent('granted');
  analyticsGranted = true;
  window.gtag('consent', 'update', { analytics_storage: 'granted' });
  loadGtagScript();
  trackPageView(document.title, `${location.pathname}${location.search}`);
}

export function denyAnalytics() {
  writeStoredConsent('denied');
  analyticsGranted = false;
  if (initialized && typeof window.gtag === 'function') {
    window.gtag('consent', 'update', { analytics_storage: 'denied' });
  }
  deleteGaCookies();
}

export function trackPageView(pageTitle, pagePath) {
  gtagSafe('event', 'page_view', {
    page_title: pageTitle,
    page_path: pagePath,
    page_location: typeof location !== 'undefined' ? location.href : undefined,
  });
}

export function trackEvent(eventName, params = {}) {
  gtagSafe('event', eventName, params);
}
