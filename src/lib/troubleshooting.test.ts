import { describe, expect, it } from "vitest";
import { isTroubleshootingClient, isTroubleshootingSymptom, troubleshootingAdvice } from "./troubleshooting";

const clients = ["api", "claude-code", "codex", "n8n", "opencode"] as const;
const symptoms = ["not-found", "auth", "rate-limit", "client-only", "incompatible"] as const;

describe("client troubleshooting", () => {
  it("provides bilingual checklists for every client and symptom", () => {
    for (const client of clients) {
      for (const symptom of symptoms) {
        for (const language of ["en", "zh-CN"] as const) {
          const result = troubleshootingAdvice(client, symptom, language);
          expect(result.title.length).toBeGreaterThan(10);
          expect(result.summary.trim().length).toBeGreaterThan(0);
          expect(result.steps).toHaveLength(3);
          expect(result.steps.every((step) => step.trim().length > 0)).toBe(true);
          expect(result.guidePath).toContain("guides/");
        }
      }
    }
  });

  it("keeps client protocol and config targets consistent", () => {
    const codex = troubleshootingAdvice("codex", "not-found", "en");
    expect(codex.configProtocol).toBe("responses");
    expect(codex.configTarget).toBe("codex");
    expect(codex.steps.join(" ")).toContain("wire_api");
    expect(codex.guidePath).toBe("guides/codex-responses-404/");

    const claude = troubleshootingAdvice("claude-code", "not-found", "en");
    expect(claude.configTarget).toBe("claude-code");
    expect(claude.configProtocol).toBe("anthropic");
    expect(claude.guidePath).toBe("guides/first-success-quickstart/");

    const generic = troubleshootingAdvice("api", "incompatible", "en");
    expect(generic.configTarget).toBe("curl");
    expect(generic.guidePath).toBe("guides/three-protocol-conversion/");
    expect(generic.steps.join(" ")).toContain("capability_not_supported");

    const n8n = troubleshootingAdvice("n8n", "client-only", "en");
    expect(n8n.configTarget).toBe("n8n");
    expect(n8n.steps.join(" ")).toContain("simple text chain");
    expect(n8n.guidePath).toBe("guides/n8n-openai-compatible-404/");
  });

  it("provides OpenCode-specific first-failure guidance without changing model paths", () => {
    const nf = troubleshootingAdvice("opencode", "not-found", "en");
    expect(nf.configTarget).toBe("opencode");
    expect(nf.configProtocol).toBe("chat");
    expect(nf.steps.join(" ")).toContain("default model");
    expect(nf.guidePath).toBe("guides/first-success-quickstart/");
  });

  it("uses localized guide paths and allowlisted URL values", () => {
    expect(troubleshootingAdvice("claude-code", "auth", "zh-CN").guidePath).toBe("zh-cn/guides/first-success-quickstart/");
    expect(troubleshootingAdvice("codex", "incompatible", "zh-CN").guidePath).toBe("zh-cn/guides/three-protocol-conversion/");
    for (const c of clients) expect(isTroubleshootingClient(c)).toBe(true);
    expect(isTroubleshootingClient("other")).toBe(false);
    expect(isTroubleshootingSymptom("incompatible")).toBe(true);
    expect(isTroubleshootingSymptom("other")).toBe(false);
  });
});
