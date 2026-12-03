import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const consentKey = "hefu-api-doctor.measurement-consent.v1";

async function mockGoogleTag(page: Page) {
  let requests = 0;
  await page.route("https://www.googletagmanager.com/**", async (route) => {
    requests += 1;
    await route.fulfill({ status: 200, contentType: "application/javascript", body: "// Mocked Google tag" });
  });
  return () => requests;
}

async function consent(page: Page) {
  return page.evaluate((key) => localStorage.getItem(key), consentKey);
}

async function commands(page: Page) {
  return page.evaluate(() => (window.dataLayer || []).map((entry) => Array.from(entry)));
}

test("requires affirmative consent, loads one tag and supports revocation", async ({ page }) => {
  const tagRequests = await mockGoogleTag(page);
  await page.goto("./");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator('script[src*="googletagmanager.com"]')).toHaveCount(0);
  expect(tagRequests()).toBe(0);

  await page.getByRole("button", { name: "Decline", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await consent(page)).toBe("declined");
  expect(tagRequests()).toBe(0);

  await page.getByRole("button", { name: "Privacy & measurement" }).click();
  await expect(page.getByText("Measurement is currently off.")).toBeVisible();
  await page.getByRole("button", { name: "Allow measurement" }).click();
  await expect(page.locator('script[data-hefu-measurement="google"]')).toHaveCount(1);
  expect(tagRequests()).toBe(1);
  expect(await consent(page)).toBe("accepted");

  await page.reload();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator('script[data-hefu-measurement="google"]')).toHaveCount(1);
  expect(tagRequests()).toBe(2);
  await page.getByRole("button", { name: "Privacy & measurement" }).click();
  await expect(page.getByText("Measurement is currently allowed.")).toBeVisible();
  await page.getByRole("button", { name: "Decline", exact: true }).click();
  expect(await consent(page)).toBe("declined");
  expect(tagRequests()).toBe(2);
  const values = await commands(page);
  expect(values.at(-1)).toEqual(["consent", "update", expect.objectContaining({ analytics_storage: "denied", ad_storage: "denied", ad_personalization: "denied" })]);
});

test("never sends OAuth callback values in the measurement page location", async ({ page }) => {
  await mockGoogleTag(page);
  await page.addInitScript((key) => localStorage.setItem(key, "accepted"), consentKey);
  await page.goto("./?code=one-time-secret&state=private-state&access_token=private-token&utm_source=newsletter&gclid=click-id");
  await expect(page.locator('script[data-hefu-measurement="google"]')).toHaveCount(1);
  const serialized = JSON.stringify(await commands(page));
  expect(serialized).toContain("utm_source=newsletter");
  expect(serialized).toContain("gclid=click-id");
  for (const sensitive of ["one-time-secret", "private-state", "private-token", "access_token"]) expect(serialized).not.toContain(sensitive);
});

test("DNT blocks scripts and measurement UI even with saved acceptance", async ({ page }) => {
  const tagRequests = await mockGoogleTag(page);
  await page.addInitScript((key) => {
    localStorage.setItem(key, "accepted");
    Object.defineProperty(navigator, "doNotTrack", { configurable: true, value: "1" });
  }, consentKey);
  await page.goto("./");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Privacy & measurement" })).toHaveCount(0);
  await expect(page.locator('script[src*="googletagmanager.com"]')).toHaveCount(0);
  expect(tagRequests()).toBe(0);
});

test("Global Privacy Control blocks scripts regardless of saved acceptance", async ({ page }) => {
  const tagRequests = await mockGoogleTag(page);
  await page.addInitScript((key) => {
    localStorage.setItem(key, "accepted");
    Object.defineProperty(navigator, "globalPrivacyControl", { configurable: true, value: true });
  }, consentKey);
  await page.goto("./");
  await expect(page.locator('script[src*="googletagmanager.com"]')).toHaveCount(0);
  expect(tagRequests()).toBe(0);
});

test("Chinese privacy choices remain compact without mobile overflow", async ({ page }) => {
  const tagRequests = await mockGoogleTag(page);
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("./");
  await page.getByRole("button", { name: "中文" }).click();
  await expect(page.getByRole("dialog")).toContainText("广告个性化保持关闭");
  await expect(page.getByRole("link", { name: "Google 如何处理数据" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: "拒绝", exact: true }).click();
  expect(await consent(page)).toBe("declined");
  expect(tagRequests()).toBe(0);
});
