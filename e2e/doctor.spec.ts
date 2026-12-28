import { expect, test } from "@playwright/test";

const model = {
  id: "demo-chat",
  display_name: "Demo Chat",
  model_category: "chat",
  api_modes: ["chat", "anthropic", "responses"],
  currency: "USD",
  standard_price_input: 1,
  standard_price_output: 2,
};

const chatBody = { choices: [{ message: { role: "assistant", content: "OK" } }] };
const responsesBody = { object: "response", status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: "OK" }] }] };

async function selectCustom(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "OpenAI-compatible", exact: true }).click();
}

test("generates configuration without login and supports Chinese and mobile", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "Verify your AI API before you run into issues." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Source", exact: true })).toHaveAttribute("href", "https://github.com/hefu-hk/hefu-api-doctor");
  await expect(page.getByRole("link", { name: "API docs" })).toHaveAttribute("href", /utm_source=api-doctor/);
  await page.getByRole("tab", { name: "Client configuration" }).click();
  await page.getByLabel("Model ID").fill("demo-chat");
  await expect(page.locator("pre")).toContainText('model = "demo-chat"');
  await expect(page.locator("pre")).toContainText('wire_api = "responses"');
  await expect(page.getByText("Current Codex CLI supports only the Responses API")).toBeVisible();
  await expect(page.locator("pre")).not.toContainText("access_token");
  await page.getByRole("button", { name: "中文" }).click();
  await expect(page.getByRole("heading", { name: "在你遇到问题前，先验证 AI API。" })).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("keeps self-hosted builds free of measurement scripts and consent storage", async ({ page }) => {
  await page.goto("./?code=private-callback&state=private-state");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator('script[src*="googletagmanager.com"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Privacy & measurement" })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("hefu-api-doctor.measurement-consent.v1"))).toBeNull();
});

test("keeps the workspace compact on desktop and mobile", async ({ page }) => {
  await page.goto("./");
  const titleSize = () => page.locator("h1").evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
  const emptyHeight = () => page.locator(".empty-state").evaluate((element) => element.getBoundingClientRect().height);
  expect(await titleSize()).toBeLessThanOrEqual(36);
  expect(await emptyHeight()).toBeLessThanOrEqual(300);

  await page.setViewportSize({ width: 375, height: 812 });
  expect(await titleSize()).toBeLessThanOrEqual(26);
  expect(await emptyHeight()).toBeLessThanOrEqual(160);
  const connectionButtons = await page.locator(".segmented button").all();
  const firstBox = await connectionButtons[0].boundingBox();
  const secondBox = await connectionButtons[1].boundingBox();
  expect(firstBox).not.toBeNull();
  expect(secondBox).not.toBeNull();
  expect(Math.abs(firstBox!.y - secondBox!.y)).toBeLessThan(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("publishes answer-ready content and discovery metadata", async ({ page }) => {
  await page.goto("./");
  await expect(page).toHaveTitle("AI API Compatibility Checker | HeFu API Doctor");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /Codex and n8n troubleshooting guides/);
  await expect(page.locator('link[rel="describedby"]')).toHaveAttribute("href", "/api-doctor/llms.txt");
  await expect(page.locator('link[rel="alternate"][type="text/markdown"]')).toHaveAttribute("href", "/api-doctor/index.md");
  const software = JSON.parse(await page.locator("#software-schema").textContent());
  const faq = JSON.parse(await page.locator("#faq-schema").textContent());
  expect(software["@type"]).toBe("SoftwareApplication");
  expect(software.isAccessibleForFree).toBe(true);
  expect(faq.mainEntity).toHaveLength(5);

  const firstQuestion = page.locator(".faq-list details").first();
  await firstQuestion.locator("summary").click();
  await expect(firstQuestion.locator("p")).toBeVisible();
  expect(await firstQuestion.locator("summary").innerText()).toBe(faq.mainEntity[0].name);
  expect(await firstQuestion.locator("p").innerText()).toBe(faq.mainEntity[0].acceptedAnswer.text);
  await page.getByRole("button", { name: "中文", exact: true }).click();
  await expect(page).toHaveTitle(/AI API 兼容性诊断与客户端配置/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /免费开源 AI API 兼容性诊断工具/);

  for (const resource of ["llms.txt", "index.md", "og-image.png"]) {
    const response = await page.request.get(new URL(resource, page.url()).toString());
    expect(response.ok()).toBe(true);
    if (resource.endsWith(".txt")) expect(await response.text()).toContain("# HeFu API Doctor");
    if (resource.endsWith(".md")) {
      expect(await response.text()).toContain("## 中文概述");
      expect(await response.text()).toContain("guides/codex-responses-404");
      expect(await response.text()).toContain("guides/n8n-openai-compatible-404");
    }
    if (resource.endsWith(".png")) {
      expect(response.headers()["content-type"]).toContain("image/png");
      expect((await response.body()).byteLength).toBeGreaterThan(1000);
    }
  }
  const sitemap = await page.request.get(new URL("sitemap.xml", page.url()).toString());
  expect(sitemap.ok()).toBe(true);
  const sitemapText = await sitemap.text();
  expect(sitemapText.match(/<loc>/g)).toHaveLength(11);
  expect(sitemapText).toContain("zh-cn/guides/codex-responses-404/");
  expect(sitemapText).toContain("zh-cn/guides/n8n-openai-compatible-404/");
  expect(sitemapText).toContain("zh-cn/guides/ai-api-gateway-pricing-comparison/");

  for (const guideUrl of [
    "guides/ai-api-gateway-pricing-comparison/",
    "zh-cn/guides/ai-api-gateway-pricing-comparison/",
  ]) {
    const response = await page.request.get(new URL(`${guideUrl}index.html`, page.url()).toString());
    expect(response.ok()).toBe(true);
    const html = await response.text();
    expect(html).toContain('application/ld+json');
    expect(html).toContain('FAQPage');
    expect(html).toContain('canonical');
    expect(html).toContain(guideUrl.startsWith("zh-cn/") ? "107 个可比模型" : "107 comparable models");
  }
});

test("troubleshoots Codex and n8n locally and generates n8n setup without network calls", async ({ page }) => {
  await page.goto("./?client=codex&symptom=not-found");
  await expect(page.getByRole("tab", { name: "Troubleshoot an error" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".advice-card h3")).toHaveText("Codex returns 404 with a custom provider");
  await expect(page.locator(".advice-card")).toContainText("wire_api = \"responses\"");
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.getByRole("combobox", { name: "Client", exact: true }).selectOption("n8n");
  await page.getByRole("combobox", { name: "What are you seeing?" }).selectOption("client-only");
  await expect(page.locator(".advice-card h3")).toHaveText("The HTTP Request node works but the model node fails");
  await expect(page.locator(".advice-card")).toContainText("simple text chain");
  await page.getByRole("button", { name: "Generate client setup", exact: true }).click();
  await page.getByLabel("Model ID").fill("demo-n8n");
  await expect(page.locator("pre")).toContainText("Model: By ID → demo-n8n");
  await expect(page.locator("pre")).toContainText("Use Responses API: Off");
  await expect(page.locator("pre")).not.toContainText("test-access-token");
  await page.getByRole("combobox", { name: "Protocol", exact: true }).selectOption("responses");
  await expect(page.locator("pre")).toContainText("Use Responses API: On");
  expect(requests).toEqual([]);
});

test("publishes crawlable bilingual client guides with matching metadata", async ({ page }) => {
  const guides = [
    { path: "guides/codex-responses-404/index.html", lang: "en", heading: "Codex custom provider returns 404: check Responses first", canonical: "https://hefu.hk/api-doctor/guides/codex-responses-404/", faqCount: 3},
    { path: "zh-cn/guides/codex-responses-404/index.html", lang: "zh-CN", heading: "Codex 自定义 Provider 返回 404：优先检查 Responses", canonical: "https://hefu.hk/api-doctor/zh-cn/guides/codex-responses-404/", faqCount: 3},
    { path: "guides/n8n-openai-compatible-404/index.html", lang: "en", heading: "HTTP Request works, but the n8n model node returns 404", canonical: "https://hefu.hk/api-doctor/guides/n8n-openai-compatible-404/", faqCount: 3},
    { path: "zh-cn/guides/n8n-openai-compatible-404/index.html", lang: "zh-CN", heading: "HTTP Request 成功，但 n8n 模型节点返回 404", canonical: "https://hefu.hk/api-doctor/zh-cn/guides/n8n-openai-compatible-404/", faqCount: 3},
    { path: "guides/three-protocol-conversion/index.html", lang: "en", heading: "Chat, Responses and Anthropic Messages: one API, three protocols", canonical: "https://hefu.hk/api-doctor/guides/three-protocol-conversion/", faqCount: 5 },
    { path: "zh-cn/guides/three-protocol-conversion/index.html", lang: "zh-CN", heading: "三种协议自动转换实测：Chat、Responses 与 Anthropic Messages 怎么配", canonical: "https://hefu.hk/api-doctor/zh-cn/guides/three-protocol-conversion/", faqCount: 5 },
    { path: "guides/first-success-quickstart/index.html", lang: "en", heading: "First successful API call: quick start for Claude Code, Codex and OpenCode", canonical: "https://hefu.hk/api-doctor/guides/first-success-quickstart/", faqCount: 4 },
    { path: "zh-cn/guides/first-success-quickstart/index.html", lang: "zh-CN", heading: "首次调用成功快速开始：Claude Code、Codex 与 OpenCode 最小接入指南", canonical: "https://hefu.hk/api-doctor/zh-cn/guides/first-success-quickstart/", faqCount: 4 },
  ];
  for (const guide of guides) {
    await page.goto(`./${guide.path}`);
    await expect(page.locator("html")).toHaveAttribute("lang", guide.lang);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(guide.heading);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", guide.canonical);
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveCount(1);
    await expect(page.locator('link[rel="alternate"][hreflang="zh-CN"]')).toHaveCount(1);
    const schema = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    expect(schema["@graph"].map((item: { "@type": string }) => item["@type"])).toEqual(["TechArticle", "FAQPage"]);
    await expect(page.locator(".faq details")).toHaveCount(guide.faqCount);
    await page.setViewportSize({ width: 375, height: 812 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test("guide CTA preselects only allowlisted troubleshooting values", async ({ page }) => {
  await page.goto("./guides/codex-responses-404/index.html");
  await page.getByRole("link", { name: "Open Codex checklist", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Troubleshoot an error" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("combobox", { name: "Client", exact: true })).toHaveValue("codex");
  await expect(page.getByRole("combobox", { name: "What are you seeing?" })).toHaveValue("not-found");
  expect(page.url()).not.toContain("base_url");
  expect(page.url()).not.toContain("api_key");
});

test("preselects OpenCode config via allowlisted URL param and emits env-referenced config", async ({ page }) => {
  await page.goto("./?config_client=opencode");
  await expect(page.getByRole("tab", { name: "Client configuration" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("combobox", { name: "Client", exact: true })).toHaveValue("opencode");
  await page.getByLabel("Model ID", { exact: true }).fill("glm-5.3-flash");
  const preText = await page.locator("#configure-panel pre code").innerText();
  const parsed = JSON.parse(preText);
  expect(parsed.model).toBe("hefubao/glm-5.3-flash");
  expect(parsed.provider.hefubao.options.apiKey).toBe("{env:HEFU_API_KEY}");
  expect(page.url()).not.toContain("api_key");

  await page.goto("./?config_client=evil-not-allowed");
  await expect(page.getByRole("tab", { name: "API diagnostics" })).toHaveAttribute("aria-selected", "true");
});

test("free preflight normalizes pasted endpoint suffix and flags model absent from loaded catalog", async ({ page }) => {
  await page.route("https://provider.example/v1/models", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [{ id: "listed-model" }] }) });
  });
  await page.goto("./");
  await selectCustom(page);
  await page.getByLabel("Base URL").fill("https://provider.example/v1/chat/completions/");
  await page.getByLabel("API key", { exact: true }).fill("mock-key");
  await page.getByRole("button", { name: "Load model IDs" }).click();
  await expect(page.getByText(/1 .*model/i).first()).toBeVisible();

  await page.getByLabel("Model", { exact: true }).fill("typo-model");
  await page.getByRole("button", { name: "Run free preflight" }).click();
  await expect(page.locator('[role="status"], .notice').filter({ hasText: /GET \/models/ }).first()).toBeVisible();

  await page.getByLabel("Model", { exact: true }).fill("listed-model");
  await page.getByRole("button", { name: "Run free preflight" }).click();
  await expect(page.locator(".notice").filter({ hasText: "Base URL normalized to" })).toBeVisible();
  await expect(page.getByLabel("Base URL")).toHaveValue("https://provider.example/v1");
});

test("troubleshoots OpenCode locally without network calls and jumps to preselected config", async ({ page }) => {
  let externalCalls = 0;
  page.on("request", (req) => { if (req.url().includes("/v1/")) externalCalls += 1; });
  await page.goto("./?client=opencode&symptom=not-found");
  await expect(page.getByRole("tab", { name: "Troubleshoot an error" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".advice-card h3")).toHaveText("OpenCode returns 404 or model not found");
  await page.getByRole("button", { name: "Generate client setup" }).click();
  await expect(page.getByRole("tab", { name: "Client configuration" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("combobox", { name: "Client", exact: true })).toHaveValue("opencode");
  expect(externalCalls).toBe(0);
});

test("troubleshoots Claude Code and generic HTTP API incompatibility via deep links without requests", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => { if (request.url().includes("/v1/")) requests.push(request.url()); });
  await page.goto("./?client=claude-code&symptom=incompatible");
  await expect(page.getByRole("tab", { name: "Troubleshoot an error" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("combobox", { name: "Client", exact: true })).toHaveValue("claude-code");
  await expect(page.getByRole("combobox", { name: "What are you seeing?" })).toHaveValue("incompatible");
  await expect(page.locator(".advice-card h3")).toHaveText("Claude Code hits 400 or unsupported parameter errors");

  await page.getByRole("combobox", { name: "Client", exact: true }).selectOption("api");
  await expect(page.locator(".advice-card h3")).toContainText("incompatibility");
  await page.getByRole("button", { name: "Generate client setup" }).click();
  await expect(page.getByRole("combobox", { name: "Client", exact: true })).toHaveValue("curl");
  await expect(page.locator(".param-note")).toBeVisible();
  expect(requests).toEqual([]);
});

test("failed live check links directly to matching incompatibility checklist and billing/catalog pages", async ({ page }) => {
  await page.route("https://provider.example/v1/chat/completions", async (route) => {
    await route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: { message: "model lacks tool support", code: "capability_not_supported", param: "tools", type: "invalid_request_error" } }) });
  });
  await page.goto("./");
  await selectCustom(page);
  await page.getByLabel("Base URL").fill("https://provider.example/v1");
  await page.getByLabel("API key", { exact: true }).fill("test-fail-key");
  await page.getByLabel("Model", { exact: true }).fill("no-tools-model");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Run one live check" }).click();
  await expect(page.locator(".result-status")).toHaveText("FAILED");
  await expect(page.locator(".result-help-links a", { hasText: "Read relevant guide" })).toBeVisible();
  await page.getByRole("button", { name: "Open matching checklist" }).click();
  await expect(page.getByRole("tab", { name: "Troubleshoot an error" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("combobox", { name: "Client", exact: true })).toHaveValue("api");
  await expect(page.getByRole("combobox", { name: "What are you seeing?" })).toHaveValue("incompatible");

  await page.route("https://provider.example/v1/chat/completions", async (route) => {
    await route.fulfill({ status: 402, contentType: "application/json", body: JSON.stringify({ error: { message: "insufficient balance", type: "insufficient_quota" } }) });
  });
  await page.getByRole("tab", { name: "API diagnostics" }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Run one live check" }).click();
  await expect(page.locator(".result-status")).toHaveText("FAILED");
  const billingHref = await page.locator('.result-help-links a[href*="dashboard/billing"]').getAttribute("href");
  expect(billingHref).toContain("/dashboard/billing");
});

test("custom endpoint check sends one request and exports a credential-free report", async ({ page }) => {
  let calls = 0;
  await page.route("https://provider.example/v1/chat/completions", async (route) => {
    calls += 1;
    expect(route.request().headers()["authorization"]).toBe("Bearer test-custom-key");
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(chatBody) });
  });
  await page.goto("./");
  await selectCustom(page);
  await page.getByLabel("Base URL").fill("https://provider.example/v1");
  await page.getByLabel("API key", { exact: true }).fill("test-custom-key");
  await page.getByLabel("Model", { exact: true }).fill("demo-chat");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Run one live check" }).click();
  await expect(page.locator(".result-status")).toHaveText("PASSED");
  expect(calls).toBe(1);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download safe JSON report" }).click();
  const download = await downloadPromise;
  const path = await download.path();
  const content = await (await import("node:fs/promises")).readFile(path!, "utf8");
  expect(content).not.toContain("test-custom-key");
  expect(content).not.toContain("provider.example");
  expect(content).not.toContain("Reply with OK");
  expect(content).not.toContain("OK");
  expect(JSON.parse(content).status).toBe("passed");
});

test("checks custom Anthropic Messages endpoint with one request and safe report", async ({ page }) => {
  let calls = 0;
  await page.route("https://provider.example/v1/messages", async (route) => {
    calls += 1;
    const headers = route.request().headers();
    expect(headers["x-api-key"]).toBe("test-custom-anthropic-key");
    expect(headers["authorization"]).toBe("Bearer test-custom-anthropic-key");
    expect(headers["anthropic-version"]).toBe("2023-06-01");
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ type: "message", role: "assistant", content: [{ type: "text", text: "OK" }], stop_reason: "end_turn" }) });
  });
  await page.goto("./");
  await selectCustom(page);
  await page.getByLabel("Base URL").fill("https://provider.example/v1");
  await page.getByLabel("API key", { exact: true }).fill("test-custom-anthropic-key");
  await page.getByLabel("Model", { exact: true }).fill("claude-test");
  await page.locator("select").filter({ has: page.locator('option[value="anthropic"]') }).first().selectOption("anthropic");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Run one live check" }).click();
  await expect(page.locator(".result-status")).toHaveText("PASSED");
  expect(calls).toBe(1);
});

test("discovers local models, preflights without generation and checks Responses", async ({ page }) => {
  let modelListCalls = 0;
  let generationCalls = 0;
  await page.route("http://localhost:11434/v1/models", async (route) => {
    modelListCalls += 1;
    expect(route.request().headers()["authorization"]).toBeUndefined();
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [{ id: "local-responses" }, { id: "local-chat" }] }) });
  });
  await page.route("http://localhost:11434/v1/responses", async (route) => {
    generationCalls += 1;
    expect(route.request().headers()["authorization"]).toBeUndefined();
    expect(route.request().postDataJSON().max_output_tokens).toBe(32);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(responsesBody) });
  });
  await page.goto("./");
  await selectCustom(page);
  await page.getByRole("button", { name: "Use local Ollama" }).click();
  await expect(page.getByLabel("API key (optional for localhost)")).toHaveValue("");
  await page.getByRole("button", { name: "Load model IDs" }).click();
  await expect(page.getByLabel("Model", { exact: true })).toHaveValue("local-chat");
  expect(modelListCalls).toBe(1);
  await page.getByLabel("Model", { exact: true }).fill("local-responses");
  await page.getByRole("combobox", { name: "Protocol", exact: true }).selectOption("responses");
  await page.getByRole("button", { name: "Run free preflight" }).click();
  await expect(page.getByText("Setup checks passed. No network or model request was sent.")).toBeVisible();
  expect(generationCalls).toBe(0);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Run one live check" }).click();
  await expect(page.locator(".result-status")).toHaveText("PASSED");
  expect(generationCalls).toBe(1);
  await page.getByRole("button", { name: "Generate client setup" }).click();
  await page.locator(".config-controls").getByLabel("Client").selectOption("codex");
  await expect(page.locator("pre")).toContainText('model_provider = "custom"');
  await expect(page.locator("pre")).toContainText('wire_api = "responses"');
  await expect(page.locator("pre")).toContainText('base_url = "http://localhost:11434/v1"');
});

test("OAuth callback uses PKCE without a client secret and loads authorized models", async ({ page }) => {
  let tokenBody: Record<string, unknown> = {};
  await page.addInitScript(() => {
    sessionStorage.setItem("hefu-api-doctor.oauth.transaction", JSON.stringify({ state: "known-state", verifier: "a".repeat(43), created_at: Date.now() }));
  });
  await page.route("**/api/v1/oauth/token", async (route) => {
    tokenBody = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ access_token: "test-access-token", refresh_token: "test-refresh-token", expires_in: 7200, scope: "ext_api ext_models:read" }) });
  });
  await page.route("**/api/v1/ext/models", async (route) => {
    expect(route.request().headers()["authorization"]).toBe("Bearer test-access-token");
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ object: "list", data: [model] }) });
  });
  await page.route("**/api/v1/ext/chat/completions", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(chatBody) });
  });
  await page.goto("./?code=one-time-code&state=known-state");
  await expect(page.getByText("Connected for this tab")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Model", exact: true })).toHaveValue("demo-chat");
  expect(tokenBody.client_secret).toBeUndefined();
  expect(tokenBody.code_verifier).toBe("a".repeat(43));
  await expect(page).not.toHaveURL(/code=/);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Run one live check" }).click();
  await expect(page.locator(".result-status")).toHaveText("PASSED");
  await page.getByRole("button", { name: "Generate client setup" }).click();
  await expect(page.locator("pre")).toContainText('"model":"demo-chat"');
  const stored = await page.evaluate(() => sessionStorage.getItem("hefu-api-doctor.oauth.session"));
  expect(stored).toBeNull();
});

test("selects only protocols advertised by the authorized model", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("hefu-api-doctor.oauth.transaction", JSON.stringify({ state: "known-state", verifier: "a".repeat(43), created_at: Date.now() }));
  });
  await page.route("**/api/v1/oauth/token", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ access_token: "test-access-token", expires_in: 7200 }) });
  });
  await page.route("**/api/v1/ext/models", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [{ ...model, id: "responses-only", api_modes: ["responses"] }] }) });
  });
  await page.goto("./?code=one-time-code&state=known-state");
  await expect(page.getByRole("combobox", { name: "Protocol", exact: true })).toHaveValue("responses");
  await expect(page.getByRole("combobox", { name: "Protocol", exact: true }).locator("option")).toHaveCount(1);
  await expect(page.locator(".capability-row")).toContainText("responses");
});

test("rejects OAuth state mismatch before token exchange", async ({ page }) => {
  let tokenCalls = 0;
  await page.route("**/api/v1/oauth/token", async (route) => {
    tokenCalls += 1;
    await route.fulfill({ status: 400, body: "{}" });
  });
  await page.goto("./?code=one-time-code&state=wrong-state");
  await expect(page.getByRole("alert")).toContainText("OAuth state validation failed");
  expect(tokenCalls).toBe(0);
});

test("rejects expired OAuth transactions before token exchange", async ({ page }) => {
  let tokenCalls = 0;
  await page.addInitScript(() => {
    sessionStorage.setItem("hefu-api-doctor.oauth.transaction", JSON.stringify({ state: "known-state", verifier: "a".repeat(43), created_at: Date.now() - 11 * 60_000 }));
  });
  await page.route("**/api/v1/oauth/token", async (route) => {
    tokenCalls += 1;
    await route.fulfill({ status: 400, body: "{}" });
  });
  await page.goto("./?code=one-time-code&state=known-state");
  await expect(page.getByRole("alert")).toContainText("Authorization session expired");
  expect(tokenCalls).toBe(0);
});

test("failed responses remain actionable and never expose raw output", async ({ page }) => {
  await page.route("https://provider.example/v1/chat/completions", async (route) => {
    await route.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: { message: "Private prompt at https://upstream.example with sk-secret" } }) });
  });
  await page.goto("./");
  await selectCustom(page);
  await page.getByLabel("Base URL").fill("https://provider.example/v1");
  await page.getByLabel("API key", { exact: true }).fill("test-custom-key");
  await page.getByLabel("Model", { exact: true }).fill("demo-chat");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Run one live check" }).click();
  await expect(page.locator(".result-status")).toHaveText("FAILED");
  await expect(page.locator(".result-detail")).toContainText("RPM, TPM, concurrency and daily limits separately");
  await expect(page.locator(".result-detail")).not.toContainText("Private prompt");
  await expect(page.locator(".result-detail")).not.toContainText("sk-secret");
  await expect(page.locator(".result-detail")).not.toContainText("upstream.example");
});

test("OAuth start preserves PKCE and adds source attribution", async ({ page }) => {
  await page.route("**/oauth/authorize?*", async (route) => {
    await route.fulfill({ status: 200, contentType: "text/html", body: "<html><body>OAuth test destination</body></html>" });
  });
  await page.goto("./");
  await page.getByRole("button", { name: "Connect with HeFu" }).click();
  await page.waitForURL(/\/oauth\/authorize/);
  const url = new URL(page.url());
  expect(url.searchParams.get("code_challenge_method")).toBe("S256");
  expect(url.searchParams.get("code_challenge")).toBeTruthy();
  expect(url.searchParams.get("scope")).toBe("ext_api ext_models:read");
  expect(url.searchParams.get("utm_source")).toBe("api-doctor");
  expect(url.searchParams.get("utm_medium")).toBe("open-source");
  expect(url.searchParams.get("utm_campaign")).toBe("api-doctor-activation");
});
