import { describe, expect, it } from "vitest";
import { effectiveClientProtocol, generateClientConfig } from "./configGenerator";

describe("client configuration", () => {
  it("generates Codex Responses configuration without credentials", () => {
    const value = generateClientConfig({ target: "codex", protocol: "responses", model: "model-a", connection: "hefu" });
    expect(value).toContain('wire_api = "responses"');
    expect(value).toContain('model = "model-a"');
    expect(value).toContain('env_key = "HEFU_API_KEY"');
    expect(value).not.toContain("access_token");
  });

  it("uses the required protocol for fixed clients", () => {
    expect(effectiveClientProtocol("codex", "chat")).toBe("responses");
    expect(effectiveClientProtocol("claude-code", "chat")).toBe("anthropic");
    expect(effectiveClientProtocol("cline", "responses")).toBe("chat");
    expect(effectiveClientProtocol("n8n", "anthropic")).toBe("chat");
    expect(effectiveClientProtocol("n8n", "responses")).toBe("responses");
    expect(effectiveClientProtocol("curl", "responses")).toBe("responses");
  });

  it("generates custom Codex Responses configuration with a neutral provider name", () => {
    const value = generateClientConfig({ target: "codex", protocol: "chat", model: "local-model", connection: "custom", customBaseUrl: "http://localhost:11434/v1" });
    expect(value).toContain('model_provider = "custom"');
    expect(value).toContain("[model_providers.custom]");
    expect(value).toContain('wire_api = "responses"');
    expect(value).toContain('base_url = "http://localhost:11434/v1"');
  });

  it("generates OpenCode JSON config with default model and env key reference", () => {
    const value = generateClientConfig({ target: "opencode", protocol: "responses", model: "glm-5.3-flash", connection: "hefu" });
    const parsed = JSON.parse(value);
    expect(parsed.model).toBe("hefubao/glm-5.3-flash");
    expect(parsed.provider.hefubao.npm).toBe("@ai-sdk/openai-compatible");
    expect(parsed.provider.hefubao.options.baseURL.endsWith("/v1")).toBe(true);
    const customParsed = JSON.parse(generateClientConfig({ target: "opencode", protocol: "chat", model: "m1", connection: "custom", customBaseUrl: "https://provider.example/v1" }));
    expect(customParsed.provider.custom.options.baseURL).toBe("https://provider.example/v1");
    expect(parsed.provider.hefubao.options.apiKey).toBe("{env:HEFU_API_KEY}");
    expect(parsed.provider.hefubao.models["glm-5.3-flash"]).toEqual({});
    expect(value).not.toContain("access_token");
    expect(effectiveClientProtocol("opencode", "responses")).toBe("chat");
  });

  it("strips pasted generation endpoint suffixes from custom base URLs in configs", () => {
    const value = generateClientConfig({ target: "codex", protocol: "responses", model: "m", connection: "custom", customBaseUrl: "https://custom.example/v1/chat/completions/" });
    expect(value).toContain('base_url = "https://custom.example/v1"');
    expect(value).not.toContain("chat/completions/");
  });

  it("uses the Anthropic root URL for Claude Code", () => {
    const value = generateClientConfig({ target: "claude-code", protocol: "anthropic", model: "model-b", connection: "hefu" });
    expect(value).toContain("ANTHROPIC_BASE_URL");
    expect(value).not.toContain("/v1\"");
  });

  it("supports custom endpoints without inserting the supplied key", () => {
    const value = generateClientConfig({ target: "python", protocol: "chat", model: "model-c", connection: "custom", customBaseUrl: "https://example.com/v1/" });
    expect(value).toContain('base_url="https://example.com/v1"');
    expect(value).toContain('os.environ["AI_API_KEY"]');
  });

  it("generates an n8n checklist without credentials or an importable secret", () => {
    const value = generateClientConfig({ target: "n8n", protocol: "chat", model: "model-n8n", connection: "custom", customBaseUrl: "https://example.com/v1/" });
    expect(value).toContain("Base URL: https://example.com/v1");
    expect(value).toContain("Model: By ID → model-n8n");
    expect(value).toContain("Use Responses API: Off");
    expect(value).toContain("<AI_API_KEY>");
    expect(value).not.toContain("access_token");
  });

  it("enables the n8n Responses option only for a Responses configuration", () => {
    const value = generateClientConfig({ target: "n8n", protocol: "responses", model: "model-n8n", connection: "custom", customBaseUrl: "https://example.com/v1" });
    expect(value).toContain("Use Responses API: On (only if /responses is supported)");
    expect(value).toContain("Base URL: https://example.com/v1");
  });

  it("includes explicit default budget suggestions for all three protocols", () => {
    const chatCurl = generateClientConfig({ target: "curl", protocol: "chat", model: "m", connection: "hefu" });
    expect(chatCurl).toContain('"max_tokens":1024');
    const respPy = generateClientConfig({ target: "python", protocol: "responses", model: "m", connection: "hefu" });
    expect(respPy).toContain('max_output_tokens=1024');
    const nodeChat = generateClientConfig({ target: "nodejs", protocol: "chat", model: "m", connection: "hefu" });
    expect(nodeChat).toContain('max_tokens: 1024');
  });

  it("generates protocol-specific curl requests", () => {
    const value = generateClientConfig({ target: "curl", protocol: "anthropic", model: "model-d", connection: "hefu" });
    expect(value).toContain("/messages");
    expect(value).toContain("anthropic-version: 2023-06-01");
  });
});
