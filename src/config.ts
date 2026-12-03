import { createMeasurementConfig } from "./lib/measurement";
import type { DoctorConfig } from "./types";

const trimSlash = (value: string) => value.replace(/\/+$/, "");
const configuredBase = (import.meta.env.VITE_HEFU_BASE_URL as string | undefined)?.trim();
const baseUrl = trimSlash(configuredBase || window.location.origin);
const redirectUri =
  (import.meta.env.VITE_OAUTH_REDIRECT_URI as string | undefined)?.trim() ||
  `${window.location.origin}${import.meta.env.BASE_URL}`;

export const doctorConfig: DoctorConfig = {
  hefuBaseUrl: baseUrl,
  clientId: (import.meta.env.VITE_OAUTH_CLIENT_ID as string | undefined)?.trim() || "",
  redirectUri,
  toolVersion: "0.4.0",
};

export const measurementConfig = createMeasurementConfig({
  ga4MeasurementId: import.meta.env.VITE_GA4_MEASUREMENT_ID,
  googleAdsId: import.meta.env.VITE_GOOGLE_ADS_ID,
  linkerDomains: import.meta.env.VITE_MEASUREMENT_LINKER_DOMAINS,
  cookieDomain: import.meta.env.VITE_MEASUREMENT_COOKIE_DOMAIN,
});

export const oauthConfigured = /^oc_[a-f0-9]{24}$/.test(doctorConfig.clientId);
