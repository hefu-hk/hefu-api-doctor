import type { ClientTarget } from "./configGenerator";
import type { ConnectionKind, Protocol } from "../types";

export const MEASUREMENT_CONSENT_KEY = "hefu-api-doctor.measurement-consent.v1";

export type MeasurementConsent = "accepted" | "declined";

export interface MeasurementConfig {
  ga4MeasurementId: string;
  googleAdsId: string;
  linkerDomains: string[];
  cookieDomain: string;
}

export type MeasurementEvent =
  | { name: "oauth_started" }
  | { name: "diagnostic_completed"; connection: ConnectionKind; protocol: Protocol; status: "passed" | "failed" }
  | { name: "configuration_copied"; client: ClientTarget; connection: ConnectionKind; protocol: Protocol };

type Gtag = (...args: unknown[]) => void;

declare global {
  interface Window {
    dataLayer?: IArguments[];
    gtag?: Gtag;
    doNotTrack?: string | null;
  }
  interface Navigator {
    globalPrivacyControl?: boolean;
    msDoNotTrack?: string | null;
  }
}

const deniedConsent = {
  analytics_storage: "denied",
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
};

const attributionParameters = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
  "gclid",
  "gbraid",
  "wbraid",
  "dclid",
  "msclkid",
];

let measurementActive = false;

export function createMeasurementConfig(input: {
  ga4MeasurementId?: string;
  googleAdsId?: string;
  linkerDomains?: string;
  cookieDomain?: string;
}): MeasurementConfig {
  const ga4 = input.ga4MeasurementId?.trim().toUpperCase() || "";
  const ads = input.googleAdsId?.trim().toUpperCase() || "";
  const linkerDomains = (input.linkerDomains || "")
    .split(",")
    .map((domain) => domain.trim().toLowerCase())
    .filter((domain, index, all) => /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(domain) && all.indexOf(domain) === index);
  const cookieDomain = input.cookieDomain?.trim().toLowerCase() || "";
  return {
    ga4MeasurementId: /^G-[A-Z0-9]+$/.test(ga4) ? ga4 : "",
    googleAdsId: /^AW-\d+$/.test(ads) ? ads : "",
    linkerDomains,
    cookieDomain: /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(cookieDomain) ? cookieDomain : "",
  };
}

export function measurementConfigured(config: MeasurementConfig): boolean {
  return Boolean(config.ga4MeasurementId || config.googleAdsId);
}

export function measurementOptOut(nav: Navigator = window.navigator): boolean {
  return [nav.doNotTrack, nav.msDoNotTrack, window.doNotTrack].some((value) => value === "1" || value === "yes") || nav.globalPrivacyControl === true;
}

export function readMeasurementConsent(storage?: Storage): MeasurementConsent | null {
  try {
    const value = (storage || window.localStorage).getItem(MEASUREMENT_CONSENT_KEY);
    return value === "accepted" || value === "declined" ? value : null;
  } catch {
    return null;
  }
}

export function saveMeasurementConsent(choice: MeasurementConsent, storage?: Storage): void {
  try {
    (storage || window.localStorage).setItem(MEASUREMENT_CONSENT_KEY, choice);
  } catch {
    // Consent still applies to this page when browser storage is unavailable.
  }
}

export function safeMeasurementPageLocation(location: Pick<Location, "href"> = window.location): string {
  const source = new URL(location.href);
  const target = new URL(`${source.origin}${source.pathname}`);
  for (const key of attributionParameters) {
    for (const value of source.searchParams.getAll(key)) target.searchParams.append(key, value);
  }
  return target.href;
}

function ensureGtag(): Gtag {
  const dataLayer = window.dataLayer || (window.dataLayer = []);
  if (!window.gtag) {
    window.gtag = function gtag() {
      dataLayer.push(arguments);
    };
  }
  return window.gtag;
}

function clearMeasurementCookies(config: MeasurementConfig): void {
  const names = document.cookie
    .split(";")
    .map((cookie) => cookie.split("=", 1)[0].trim())
    .filter((name) => /^(?:_ga(?:_|$)|_gid$|_gat(?:_|$)|_gcl_|_gac_|__gads$|__gpi$)/.test(name));
  const domains = new Set(["", window.location.hostname, config.cookieDomain, config.cookieDomain ? `.${config.cookieDomain}` : ""]);
  for (const name of names) {
    for (const domain of domains) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain ? `; domain=${domain}` : ""}; SameSite=Lax`;
    }
  }
}

export function applyMeasurementConsent(choice: MeasurementConsent | null, config: MeasurementConfig): void {
  if (!measurementConfigured(config)) return;
  if (choice !== "accepted" || measurementOptOut()) {
    measurementActive = false;
    window.gtag?.("consent", "update", { ...deniedConsent });
    if (choice === "declined") clearMeasurementCookies(config);
    return;
  }

  const gtag = ensureGtag();
  const script = document.querySelector<HTMLScriptElement>('script[data-hefu-measurement], script[src^="https://www.googletagmanager.com/gtag/js"]');
  if (!script) {
    gtag("consent", "default", { ...deniedConsent });
    gtag("js", new Date());
  }
  gtag("consent", "update", {
    analytics_storage: "granted",
    ad_storage: "granted",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  if (!script) {
    const options = {
      anonymize_ip: true,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: safeMeasurementPageLocation(),
      ...(config.linkerDomains.length > 0 ? { linker: { domains: config.linkerDomains } } : {}),
    };
    if (config.ga4MeasurementId) gtag("config", config.ga4MeasurementId, options);
    if (config.googleAdsId) gtag("config", config.googleAdsId, options);
    const element = document.createElement("script");
    element.async = true;
    element.dataset.hefuMeasurement = "google";
    element.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(config.ga4MeasurementId || config.googleAdsId)}`;
    element.onerror = () => { measurementActive = false; };
    document.head.appendChild(element);
  }
  measurementActive = true;
}

export function trackMeasurementEvent(event: MeasurementEvent): void {
  if (!measurementActive || measurementOptOut() || !window.gtag) return;
  const { name, ...parameters } = event;
  window.gtag("event", name, parameters);
}
