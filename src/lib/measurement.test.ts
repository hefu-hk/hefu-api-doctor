import { beforeEach, describe, expect, it } from "vitest";
import {
  applyMeasurementConsent,
  createMeasurementConfig,
  MEASUREMENT_CONSENT_KEY,
  measurementConfigured,
  measurementOptOut,
  readMeasurementConsent,
  safeMeasurementPageLocation,
  saveMeasurementConsent,
  trackMeasurementEvent,
} from "./measurement";

const config = createMeasurementConfig({
  ga4MeasurementId: "G-TEST12345",
  googleAdsId: "AW-123456789",
  linkerDomains: "hefu.hk,www.hefu.hk,bad/path,hefu.hk",
  cookieDomain: "hefu.hk",
});

const commands = () => (window.dataLayer || []).map((entry) => Array.from(entry));

beforeEach(() => {
  applyMeasurementConsent("declined", config);
  document.head.querySelectorAll("script").forEach((script) => script.remove());
  delete window.gtag;
  delete window.dataLayer;
  window.localStorage.clear();
  window.history.replaceState({}, "", "/api-doctor/");
  for (const [object, key] of [[navigator, "doNotTrack"], [navigator, "msDoNotTrack"], [navigator, "globalPrivacyControl"], [window, "doNotTrack"]] as const) {
    Object.defineProperty(object, key, { configurable: true, value: undefined });
  }
});

describe("optional Google measurement", () => {
  it("validates public IDs and deduplicates safe linker hostnames", () => {
    expect(config).toEqual({
      ga4MeasurementId: "G-TEST12345",
      googleAdsId: "AW-123456789",
      linkerDomains: ["hefu.hk", "www.hefu.hk"],
      cookieDomain: "hefu.hk",
    });
    expect(createMeasurementConfig({ ga4MeasurementId: "javascript:alert(1)", googleAdsId: "G-INVALID" })).toMatchObject({ ga4MeasurementId: "", googleAdsId: "" });
    expect(measurementConfigured(createMeasurementConfig({}))).toBe(false);
  });

  it("persists only an allowlisted consent choice", () => {
    expect(readMeasurementConsent()).toBeNull();
    saveMeasurementConsent("accepted");
    expect(readMeasurementConsent()).toBe("accepted");
    window.localStorage.setItem(MEASUREMENT_CONSENT_KEY, "unexpected");
    expect(readMeasurementConsent()).toBeNull();
    expect(readMeasurementConsent({ getItem: () => { throw new Error("blocked"); } } as unknown as Storage)).toBeNull();
    expect(() => saveMeasurementConsent("declined", { setItem: () => { throw new Error("blocked"); } } as unknown as Storage)).not.toThrow();
  });

  it("loads nothing without configuration or affirmative consent", () => {
    applyMeasurementConsent("accepted", createMeasurementConfig({}));
    applyMeasurementConsent(null, config);
    applyMeasurementConsent("declined", config);
    expect(document.querySelector("script")).toBeNull();
    expect(window.dataLayer).toBeUndefined();
    expect(window.gtag).toBeUndefined();
  });

  it("honors DNT and GPC even after prior acceptance", () => {
    Object.defineProperty(navigator, "doNotTrack", { configurable: true, value: "1" });
    expect(measurementOptOut()).toBe(true);
    applyMeasurementConsent("accepted", config);
    expect(document.querySelector("script")).toBeNull();
    Object.defineProperty(navigator, "doNotTrack", { configurable: true, value: "0" });
    Object.defineProperty(navigator, "globalPrivacyControl", { configurable: true, value: true });
    applyMeasurementConsent("accepted", config);
    expect(document.querySelector("script")).toBeNull();
  });

  it("uses standard gtag commands, one script and disabled ad personalization", () => {
    applyMeasurementConsent("accepted", config);
    applyMeasurementConsent("accepted", config);
    expect(document.querySelectorAll('script[data-hefu-measurement="google"]')).toHaveLength(1);
    expect(document.querySelector("script")?.src).toBe("https://www.googletagmanager.com/gtag/js?id=G-TEST12345");
    expect(window.dataLayer?.every((entry) => !Array.isArray(entry))).toBe(true);
    const values = commands();
    expect(values.filter(([command]) => command === "config")).toHaveLength(2);
    expect(values[0]).toEqual(["consent", "default", expect.objectContaining({ analytics_storage: "denied", ad_personalization: "denied" })]);
    const updateIndex = values.findIndex(([command, mode]) => command === "consent" && mode === "update");
    expect(values[updateIndex]).toEqual(["consent", "update", expect.objectContaining({ analytics_storage: "granted", ad_storage: "granted", ad_user_data: "denied", ad_personalization: "denied" })]);
    expect(updateIndex).toBeLessThan(values.findIndex(([command]) => command === "config"));
    for (const [command, id, options] of values.filter(([command]) => command === "config")) {
      expect(command).toBe("config");
      expect(["G-TEST12345", "AW-123456789"]).toContain(id);
      expect(options).toMatchObject({ allow_google_signals: false, allow_ad_personalization_signals: false, anonymize_ip: true, linker: { domains: ["hefu.hk", "www.hefu.hk"] } });
    }
  });

  it("strips OAuth and arbitrary query values while preserving campaign attribution", () => {
    window.history.replaceState({}, "", "/api-doctor/?code=one-time-secret&state=private-state&access_token=secret&utm_source=newsletter&gclid=click-id&model=private-model");
    applyMeasurementConsent("accepted", config);
    const serialized = JSON.stringify(commands());
    expect(serialized).toContain("utm_source=newsletter");
    expect(serialized).toContain("gclid=click-id");
    for (const sensitive of ["one-time-secret", "private-state", "access_token", "private-model"]) expect(serialized).not.toContain(sensitive);
    expect(safeMeasurementPageLocation({ href: "https://hefu.hk/api-doctor/?code=secret#token" })).toBe("https://hefu.hk/api-doctor/");
  });

  it("revokes collection, clears known measurement cookies and blocks later events", () => {
    document.cookie = "_ga_test=measurement; path=/";
    document.cookie = "_gcl_au=measurement; path=/";
    document.cookie = "unrelated=keep; path=/";
    applyMeasurementConsent("accepted", config);
    trackMeasurementEvent({ name: "diagnostic_completed", connection: "custom", protocol: "responses", status: "passed" });
    expect(commands().at(-1)).toEqual(["event", "diagnostic_completed", { connection: "custom", protocol: "responses", status: "passed" }]);
    applyMeasurementConsent("declined", config);
    expect(commands().at(-1)).toEqual(["consent", "update", expect.objectContaining({ analytics_storage: "denied", ad_storage: "denied" })]);
    expect(document.cookie).not.toContain("_ga_test");
    expect(document.cookie).not.toContain("_gcl_au");
    expect(document.cookie).toContain("unrelated=keep");
    const count = commands().length;
    trackMeasurementEvent({ name: "oauth_started" });
    expect(commands()).toHaveLength(count);
  });

  it("does not emit events before consent or when the tag fails to load", () => {
    trackMeasurementEvent({ name: "oauth_started" });
    expect(window.dataLayer).toBeUndefined();
    applyMeasurementConsent("accepted", config);
    document.querySelector("script")?.dispatchEvent(new Event("error"));
    const count = commands().length;
    trackMeasurementEvent({ name: "oauth_started" });
    expect(commands()).toHaveLength(count);
  });
});
