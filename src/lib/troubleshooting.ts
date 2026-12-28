import type { Language, Protocol } from "../types";
import type { ClientTarget } from "./configGenerator";

export type TroubleshootingClient = "api" | "claude-code" | "codex" | "n8n" | "opencode";
export type TroubleshootingSymptom = "not-found" | "auth" | "rate-limit" | "client-only" | "incompatible";

export interface TroubleshootingAdvice {
  title: string;
  summary: string;
  steps: string[];
  guidePath: string;
  configTarget: ClientTarget;
  configProtocol: Protocol;
}

interface AdviceCopy {
  title: string;
  summary: string;
  steps: string[];
}

type ClientAdvice = Record<TroubleshootingSymptom, Record<Language, AdviceCopy>>;

const advice: Record<TroubleshootingClient, ClientAdvice> = {
  "api": {
    "not-found": {
      "en": {
        "title": "API request returns 404 (path or model)",
        "summary": "Split 404 into endpoint path problems vs model-not-found errors.",
        "steps": [
          "OpenAI clients: Base URL usually ends with /v1 and client calls /chat/completions or /responses. Anthropic clients: base URL ends before /v1 so SDK calls /v1/messages. Never paste full endpoint URLs into base URL fields.",
          "Confirm the exact model ID via GET /v1/models with your key. A model ID typo or a model outside your application/key scope often surfaces as model_not_found or 404.",
          "Use free API Doctor preflight to normalize pasted Base URL tails and check model IDs locally without any generation request."
        ]
      },
      "zh-CN": {
        "title": "API 请求返回 404（路径或模型）",
        "summary": "把 404 拆成“接口路径错”和“模型 ID 不存在/无权限”两类。",
        "steps": [
          "OpenAI 客户端 Base URL 通常以 /v1 结尾（客户端自己拼 /chat/completions 或 /responses）；Anthropic 客户端 Base URL 不带末尾 /v1（SDK 拼 /v1/messages）。别把完整接口 URL 粘进 Base URL。",
          "用当前 Key 调免费的 GET /v1/models 核对准确模型 ID。拼错 ID 或模型不在 Key/应用授权范围内常表现为模型 404。",
          "用 API Doctor 免费预检在本地清理误粘的 Base URL 尾缀并检查模型 ID 格式，全程不发模型生成请求。"
        ]
      }
    },
    "auth": {
      "en": {
        "title": "API request returns 401 or 403",
        "summary": "Use HTTP status plus error.type before changing any model parameters.",
        "steps": [
          "401 means missing or invalid credential: send Authorization: Bearer <key> for OpenAI-style calls or x-api-key (Bearer also accepted on HeFu /v1/messages) for Anthropic-style calls. Confirm env var is set in the calling process, not just your interactive shell.",
          "Note that pre-auth 401 responses may carry no X-Request-ID and error.code can be null; rely on HTTP status and error.type=authentication_error for handling.",
          "403 means authenticated but not permitted: check OAuth scopes, key model restrictions and application pools."
        ]
      },
      "zh-CN": {
        "title": "API 请求返回 401 或 403",
        "summary": "先看 HTTP 状态和 error.type，不要急着改模型参数。",
        "steps": [
          "401 是凭据缺失或无效：OpenAI 风格用 Authorization: Bearer <Key>，Anthropic 风格可用 x-api-key（合富宝 /v1/messages 也兼容 Bearer）。确认变量是在实际发起调用的进程里生效，而不只是交互 shell 里有。",
          "前置鉴权拦截的 401 响应可能没有 X-Request-ID 且 error.code 为空；程序判断请以 HTTP 401 和 error.type=authentication_error 为准。",
          "403 是已认证但无权限：检查 OAuth scope、Key 的模型范围限制与应用模型池权限。"
        ]
      }
    },
    "rate-limit": {
      "en": {
        "title": "API returns 429 or 402 (limits and balance)",
        "summary": "Distinguish rate limits, concurrency and low balance so retries do not waste quota.",
        "steps": [
          "Read HTTP status and error message: 429 is rate/quota limiting (check Retry-After header); 402 is insufficient usable balance for the model or wallet currency.",
          "Back off with jitter and cap retry attempts for 429; never run infinite immediate retries on 402 or 429, and check your client SDK built-in retry count.",
          "For 402 open the billing page and use currently available payment methods shown there; do not hardcode a single top-up channel that may be paused."
        ]
      },
      "zh-CN": {
        "title": "API 返回 429 或 402（限流与余额）",
        "summary": "区分限流、并发和余额不足，避免无效重试放大消耗。",
        "steps": [
          "看 HTTP 状态与报错：429 是速率/配额限制（看 Retry-After），402 是该模型或钱包币种可用余额不足。",
          "429 采用带抖动的指数退避并限制重试次数；402 或 429 都不要立刻无限重试，同时检查客户端 SDK 默认重试次数。",
          "402 请直接打开充值页按页面当前展示的可用支付方式充值，不要在代码或教程里写死某一个可能暂停中的充值渠道。"
        ]
      }
    },
    "client-only": {
      "en": {
        "title": "Request works in one tool but fails in another",
        "summary": "Compare protocol, endpoint suffix, streaming and default headers rather than secrets.",
        "steps": [
          "Confirm both tools use the same protocol path (Chat /chat/completions vs Responses /responses vs Messages /messages) and same base URL — request protocol determines response format on HeFu.",
          "Remember request protocol rules: Codex requires Responses wire API for custom providers; Anthropic SDK sends x-api-key and anthropic-version and expects max_tokens.",
          "Check response shape instead of only HTTP 200: Chat has choices, Responses has output items, Messages has content blocks."
        ]
      },
      "zh-CN": {
        "title": "一个工具能调通，另一个工具报错",
        "summary": "对比协议路径、Base URL 尾缀、流式与默认头，而不是反复换 Key。",
        "steps": [
          "确认两边走的是同一种协议路径（Chat /chat/completions、Responses /responses、Messages /messages）和同一个 Base URL——在合富宝请求用什么协议就返回什么协议的响应结构。",
          "记住客户端协议硬约束：Codex 自定义提供商要求 Responses；Anthropic SDK 默认用 x-api-key、anthropic-version 并要求 max_tokens。",
          "不要只看 HTTP 200，检查响应结构契约：Chat 看 choices，Responses 看 output 项，Messages 看 content 块。"
        ]
      }
    },
    "incompatible": {
      "en": {
        "title": "Protocol or parameter incompatibility (400 / empty output)",
        "summary": "Most 400s and empty 200s come from model capability flags or token budget rules, not broken URLs.",
        "steps": [
          "Check machine fields error.code and error.param: code=capability_not_supported (e.g. param=tools) means the model lacks declared tool support. Pick a function_call-capable model or remove tools; HeFu rejects before calling upstream without charging.",
          "Mind output budget boundaries: native Responses rejects max_output_tokens below 16 with 400; Chat small budgets 1–15 get raised on conversion. Reasoning models need larger budgets because thinking shares the cap.",
          "If HTTP 200 returns finish_reason=length or status=incomplete with empty text, raise the output budget once instead of auto-retrying identical parameters."
        ]
      },
      "zh-CN": {
        "title": "协议或参数不兼容（400 / 空输出）",
        "summary": "多数 400 和空内容 200 源于模型能力声明或 token 预算规则，而不是 URL 坏了。",
        "steps": [
          "看机器字段 error.code 和 error.param：code=capability_not_supported（如 param=tools）表示模型未声明工具能力。换带 function_call 能力的模型或去掉 tools；合富宝在打上游前拦截不扣费。",
          "注意输出预算边界：原生 Responses 的 max_output_tokens 小于 16 会返回 400；Chat 侧 1–15 的小预算在转换时会自动抬升。推理模型思考与正文共享预算，需要留足额度。",
          "若 HTTP 200 却返回 finish_reason=length 或 status=incomplete 且正文为空，说明预算耗尽，调大输出预算后重试一次，不要原参数自动重试。"
        ]
      }
    }
  },
  "claude-code": {
    "not-found": {
      "en": {
        "title": "Claude Code returns 404 or model not found",
        "summary": "Usually a Base URL or model ID mistake — not a need to switch protocols.",
        "steps": [
          "Set ANTHROPIC_BASE_URL to the provider root without trailing /v1 (on HeFu use https://api.hefu.hk or https://hefu.hk; the SDK appends /v1/messages itself).",
          "Check ANTHROPIC_MODEL against GET /v1/models for your exact key. Copy the exact public model ID rather than a display name with spaces or a vendor slug not in the catalog.",
          "Restart Claude Code after exporting updated environment variables so the process does not keep an old base URL or model."
        ]
      },
      "zh-CN": {
        "title": "Claude Code 返回 404 或找不到模型",
        "summary": "多半是 Base URL 或模型 ID 填错，不需要为了 404 更换协议。",
        "steps": [
          "ANTHROPIC_BASE_URL 填根地址且末尾不带 /v1（合富宝用 https://api.hefu.hk 或 https://hefu.hk，SDK 会自己拼接 /v1/messages）。",
          "对照当前 Key 的 GET /v1/models 返回列表核对 ANTHROPIC_MODEL，复制准确公开模型 ID，不要填带空格的展示名或目录外的前缀 slug。",
          "修改并 export 环境变量后重启 Claude Code，避免旧进程继续使用旧地址或旧模型。"
        ]
      }
    },
    "auth": {
      "en": {
        "title": "Claude Code returns 401 or 403",
        "summary": "Verify which token variable your Claude Code process actually sees.",
        "steps": [
          "Set ANTHROPIC_AUTH_TOKEN in the same shell session that starts Claude Code. HeFu accepts both x-api-key and Bearer auth on /v1/messages; never paste keys into support tickets.",
          "If an existing ANTHROPIC_API_KEY or saved login profile overrides the endpoint, unset conflicting variables for this session and restart Claude Code.",
          "For 401 regenerate a valid key; for 403 check model permissions and application pools. Changing model or Base URL does not grant permission."
        ]
      },
      "zh-CN": {
        "title": "Claude Code 返回 401 或 403",
        "summary": "先确认 Claude Code 进程实际读到了哪个密钥变量。",
        "steps": [
          "在启动 Claude Code 的同一终端会话里 export ANTHROPIC_AUTH_TOKEN（合富宝 /v1/messages 支持 x-api-key 与 Bearer 两种鉴权头，Key 不要发进工单）。",
          "如果环境里已有 ANTHROPIC_API_KEY 或旧登录配置覆盖了当前端点，先在当前会话 unset 冲突变量再重启 Claude Code。",
          "401 更换有效 Key；403 检查模型权限与应用模型池，改模型或 Base URL 不会带来新权限。"
        ]
      }
    },
    "rate-limit": {
      "en": {
        "title": "Claude Code hits 429 or balance limits",
        "summary": "Agent loops and long contexts multiply rate and budget pressure.",
        "steps": [
          "Check usable account balance and which limit was hit (RPM, TPM or concurrency). Long context turns consume more TPM per request.",
          "Pause the task instead of letting Claude Code auto-retry a 402/429 repeatedly; check Retry-After hints before the next single turn.",
          "Compact or trim oversized context before retrying once, or pick a model tier your current quota can sustain."
        ]
      },
      "zh-CN": {
        "title": "Claude Code 触发 429 或余额限制",
        "summary": "Agent 循环与超长上下文会放大限流和预算压力。",
        "steps": [
          "先查可用余额和触发的是哪一类限额（RPM、TPM 还是并发）。超长上下文单轮消耗的 TPM 明显更高。",
          "遇到 402/429 先暂停任务，不要放任客户端连续自动重试；按 Retry-After 提示等待后再发一轮。",
          "先压缩或精简上下文，或换当前额度能承载的模型档位，再手动重试一次。"
        ]
      }
    },
    "client-only": {
      "en": {
        "title": "cURL works on /v1/messages but Claude Code fails",
        "summary": "Claude Code sends tools, streaming and system fields that a minimal cURL test skips.",
        "steps": [
          "Verify ANTHROPIC_BASE_URL in Claude Code has no trailing /v1 or /messages suffix — a cURL command usually includes /v1/messages in the full URL while the SDK appends it.",
          "Check the selected model supports tool calling (function_call or function_calling capability) before running agent tasks; Claude Code heavily relies on tools.",
          "Test one plain prompt first, then re-enable MCP tools or custom agents one at a time to isolate the failing feature."
        ]
      },
      "zh-CN": {
        "title": "cURL 调 /v1/messages 通，但 Claude Code 报错",
        "summary": "Claude Code 会带工具、流式与 system 字段，简单 cURL 测试往往没覆盖。",
        "steps": [
          "检查 Claude Code 的 ANTHROPIC_BASE_URL 末尾没有重复 /v1 或 /messages——cURL 常写完整 URL，而 SDK 会自动拼路径。",
          "跑 Agent 前先确认模型支持工具调用（function_call 或 function_calling 能力），Claude Code 高度依赖工具。",
          "先发一条纯文本提示词确认通了，再逐个恢复 MCP 工具或自定义 Agent 配置定位问题来源。"
        ]
      }
    },
    "incompatible": {
      "en": {
        "title": "Claude Code hits 400 or unsupported parameter errors",
        "summary": "Thinking, budget and tool parameters are validated per model on the gateway.",
        "steps": [
          "Let the SDK send max_tokens explicitly (Anthropic SDK requires it). For reasoning models make sure max_tokens leaves room beyond thinking tokens.",
          "For 400 messages about thinking or reasoning_effort or tool_choice, do not force thinking disabled on models that always think, and do not pass tools to models without function_call.",
          "Keep the exact error code and param for troubleshooting. Do not retry an unchanged invalid request in loops."
        ]
      },
      "zh-CN": {
        "title": "Claude Code 返回 400 或参数不支持",
        "summary": "思考开关、预算和工具参数在网关侧按具体模型契约校验。",
        "steps": [
          "显式传 max_tokens（Anthropic SDK 本身也要求必填）。推理模型要让 max_tokens 在思考 token 之外还留有正文空间。",
          "遇到 thinking/reasoning_effort 或 tool_choice 相关 400：不要给始终思考的模型强关思考，也不要给没有 function_call 的模型传工具参数。",
          "保留错误码和 param 字段用于排障，不要按原样循环重试必然失败的参数。"
        ]
      }
    }
  },
  "codex": {
    "not-found": {
      "en": {
        "title": "Codex returns 404 with a custom provider",
        "summary": "Codex custom model providers use the Responses API. A Chat-only endpoint can work in cURL and still fail in Codex.",
        "steps": [
          "Set base_url to the provider base, usually ending in /v1—not the full /responses or /chat/completions path.",
          "Set wire_api = \"responses\" and enter the exact public model ID. Changing it to Chat Completions is not a supported Codex workaround.",
          "Check the Responses endpoint separately. If the provider does not offer /responses, use a provider or model that supports the client you need."
        ]
      },
      "zh-CN": {
        "title": "Codex 使用自定义 Provider 时返回 404",
        "summary": "Codex 自定义模型提供方使用 Responses API。仅支持 Chat 的端点即使能被 cURL 调用，也可能无法在 Codex 中使用。",
        "steps": [
          "base_url 应填写服务端点，通常以 /v1 结尾，不要填入完整的 /responses 或 /chat/completions 路径。",
          "设置 wire_api = \"responses\" 并输入准确的公开模型 ID。改成 Chat Completions 并不是 Codex 支持的规避方式。",
          "单独检查 Responses 端点。如果服务商不提供 /responses，应更换支持该客户端所需协议的服务商或模型。"
        ]
      }
    },
    "auth": {
      "en": {
        "title": "Codex returns 401 or 403",
        "summary": "Check the credential visible to the Codex process before changing the endpoint.",
        "steps": [
          "Set the environment variable named by env_key in the same terminal, container or service runtime that starts Codex. Keep the actual key out of TOML and tickets.",
          "For 401, renew or replace the key. For 403, check model access, application pools and account permissions; a Base URL change does not grant permission.",
          "Start a new Codex process after correcting the environment so it does not retain the previous credential."
        ]
      },
      "zh-CN": {
        "title": "Codex 返回 401 或 403",
        "summary": "先检查 Codex 进程实际读取到的凭据，不要先修改端点。",
        "steps": [
          "在启动 Codex 的同一终端、容器或服务环境中设置 env_key 指向的环境变量。真实 Key 不要写入 TOML 或工单。",
          "401 应更新或更换 Key；403 应检查模型权限、应用模型池和账号权限，修改 Base URL 不会增加权限。",
          "修正环境后重新启动 Codex，避免进程继续使用旧凭据。"
        ]
      }
    },
    "rate-limit": {
      "en": {
        "title": "Codex reaches a rate or usage limit",
        "summary": "Separate provider limits from client retries before running another request.",
        "steps": [
          "Check the provider's rate limit, usable balance and Retry-After guidance. RPM, TPM, concurrency and daily quota are different limits.",
          "Review Codex request and stream retry settings. Repeated manual attempts can add more load and may increase charges.",
          "Wait for the indicated interval, then run one controlled request instead of repeatedly restarting the client."
        ]
      },
      "zh-CN": {
        "title": "Codex 触发速率或用量限制",
        "summary": "重试前先区分服务商限制与客户端重试。",
        "steps": [
          "检查服务商速率限制、可用余额和 Retry-After 提示。RPM、TPM、并发和每日额度是不同限制。",
          "检查 Codex 的请求与流式重试设置。反复手动重试会继续增加负载，也可能增加费用。",
          "按提示等待后只执行一次受控请求，不要连续重启客户端。"
        ]
      }
    },
    "client-only": {
      "en": {
        "title": "cURL works but Codex fails",
        "summary": "Compare the protocol and effective request, not only the API key and HTTP status.",
        "steps": [
          "Confirm that the working cURL request and Codex both use Responses. A successful Chat Completions request does not prove Codex compatibility.",
          "Use the same base URL and exact model ID, then try one minimal Codex prompt before adding custom tools or MCP servers.",
          "Validate non-streaming Responses first, then test streaming and required tools in your own integration. A basic API Doctor pass does not prove those capabilities."
        ]
      },
      "zh-CN": {
        "title": "cURL 成功但 Codex 失败",
        "summary": "需要比较协议和实际请求，不能只比较 API Key 与 HTTP 状态。",
        "steps": [
          "确认成功的 cURL 请求与 Codex 都使用 Responses。Chat Completions 成功不能证明 Codex 兼容。",
          "使用相同 Base URL 和准确模型 ID，先用一个最小 Codex 提示词测试，再接入自定义工具或 MCP Server。",
          "先验证非流式 Responses，再在自己的集成中验证流式和所需工具。API Doctor 的基础检查通过不代表这些能力均已验证。"
        ]
      }
    },
    "incompatible": {
      "en": {
        "title": "Codex hits 400 or protocol incompatibility",
        "summary": "Separate parameter validation and model capability errors from connection failures.",
        "steps": [
          "Read error.code, error.param and message: capability_not_supported on tools means the model does not advertise function calling; pick a tool-enabled model or remove tools.",
          "Keep wire_api = \"responses\" and max_output_tokens at 16 or higher on native Responses; do not switch to Chat or send tiny output budgets that trigger validation errors.",
          "If reasoning models finish with status=incomplete (max_output_tokens) and little visible text, raise output budget once instead of retrying the same payload in a loop."
        ]
      },
      "zh-CN": {
        "title": "Codex 返回 400 或协议/参数不兼容",
        "summary": "把参数校验、模型能力与连通性问题分开定位。",
        "steps": [
          "先看 error.code、error.param 和 message：tools 报 capability_not_supported 表示模型未声明工具能力，应换支持工具的模型或移除 tools。",
          "保持 wire_api = \"responses\"，原生 Responses 的 max_output_tokens 不要小于 16；不要改成 chat 或用极小输出预算触发 400。",
          "推理模型若以 status=incomplete（max_output_tokens）结束且可见文字很少，说明预算耗尽，调大预算后重试一次，不要原样循环重试。"
        ]
      }
    }
  },
  "n8n": {
    "not-found": {
      "en": {
        "title": "The n8n model node returns 404",
        "summary": "Check the effective Base URL, exact model ID and whether the node is using Chat Completions or Responses.",
        "steps": [
          "In the OpenAI credential, use the provider base including /v1. Check Options → Base URL on the OpenAI Chat Model node too; a node override can replace the credential value.",
          "Enter the exact model ID directly if GET /models is unavailable or the desired model is not listed.",
          "Disable Use Responses API unless the provider supports /responses. Inspect the effective path for missing or doubled /v1 and endpoint segments."
        ]
      },
      "zh-CN": {
        "title": "n8n 模型节点返回 404",
        "summary": "检查实际生效的 Base URL、准确模型 ID，以及节点使用 Chat Completions 还是 Responses。",
        "steps": [
          "OpenAI 凭据中的 Base URL 通常应包含 /v1，同时检查 OpenAI Chat Model 节点的 Options → Base URL；节点覆盖项可能取代凭据值。",
          "如果 GET /models 不可用或列表没有目标模型，直接输入准确的模型 ID。",
          "除非服务商支持 /responses，否则关闭 Use Responses API。检查实际路径是否缺少或重复 /v1 和端点片段。"
        ]
      }
    },
    "auth": {
      "en": {
        "title": "The n8n model node returns 401 or 403",
        "summary": "Verify the selected credential and any node-level endpoint override.",
        "steps": [
          "Put the provider key in the OpenAI credential's API Key field. For a non-OpenAI provider, leave Organization ID empty unless the provider explicitly requires it.",
          "Confirm that the node uses that credential and that Options → Base URL does not send the same key to a different provider.",
          "For 401, replace the key. For 403, check model and account permissions. Never paste the credential into a workflow or support ticket."
        ]
      },
      "zh-CN": {
        "title": "n8n 模型节点返回 401 或 403",
        "summary": "核对节点选择的凭据以及节点级端点覆盖项。",
        "steps": [
          "将服务商 Key 填入 OpenAI 凭据的 API Key 字段。非 OpenAI 服务商通常应将 Organization ID 留空，除非对方明确要求。",
          "确认节点使用该凭据，并检查 Options → Base URL 是否把同一个 Key 发往了不同服务商。",
          "401 应更换 Key；403 应检查模型和账号权限。不要把凭据粘贴到工作流或支持工单中。"
        ]
      }
    },
    "rate-limit": {
      "en": {
        "title": "n8n reaches a rate or usage limit",
        "summary": "Retries in the node, workflow and gateway can multiply one logical operation.",
        "steps": [
          "Check the provider limit and Retry-After value before changing n8n settings.",
          "Review the model node's Max Retries, the node's Retry On Fail setting and any gateway retries. Temporarily disable extra retries while isolating the failure.",
          "Restore only intentional retry behavior after the underlying limit is fixed, and account for possible charges from every attempt."
        ]
      },
      "zh-CN": {
        "title": "n8n 触发速率或用量限制",
        "summary": "节点、工作流和网关的重试可能把一次逻辑操作放大成多个请求。",
        "steps": [
          "修改 n8n 设置前，先检查服务商限制和 Retry-After 值。",
          "检查模型节点的 Max Retries、节点 Retry On Fail 设置和网关重试。定位故障时暂时关闭额外重试。",
          "解决根本限制后只恢复确有需要的重试，并将每次尝试可能产生的费用纳入考虑。"
        ]
      }
    },
    "client-only": {
      "en": {
        "title": "The HTTP Request node works but the model node fails",
        "summary": "Reduce the workflow to one comparable text request before debugging an AI Agent.",
        "steps": [
          "Use the same base URL, exact model ID, credential and API surface in both nodes. A full chat URL in an HTTP Request node is not the same field as a model node's Base URL.",
          "Test the model in a simple text chain with streaming, tools and structured output disabled before using an AI Agent.",
          "Reintroduce tools, JSON output and streaming one at a time. A plain text pass does not prove support for those features."
        ]
      },
      "zh-CN": {
        "title": "HTTP Request 节点成功但模型节点失败",
        "summary": "先将工作流缩减为一个可对照的文本请求，再排查 AI Agent。",
        "steps": [
          "两个节点应使用相同 Base URL、准确模型 ID、凭据和 API 协议。HTTP Request 中的完整聊天 URL 与模型节点的 Base URL 不是同一个字段。",
          "先在简单文本链中测试模型，关闭流式、工具和结构化输出，再接入 AI Agent。",
          "每次只恢复工具、JSON 输出或流式中的一项。普通文本通过不代表这些能力均受支持。"
        ]
      }
    },
    "incompatible": {
      "en": {
        "title": "n8n returns 400 or incompatible response",
        "summary": "Check tool/schema fields and protocol mode on the specific model.",
        "steps": [
          "Inspect error.code and param: tool calling requires a model with function_call capability. Disable tools on text-only models or switch model.",
          "Match Use Responses API to the endpoint contract: leave it Off on Chat-only endpoints and On only when /responses is implemented.",
          "If output is empty or cut off with finish_reason=length, increase max tokens in node Options rather than enabling automatic node retries."
        ]
      },
      "zh-CN": {
        "title": "n8n 返回 400 或协议/参数不兼容",
        "summary": "检查具体模型支持的工具、结构化输出字段和协议开关。",
        "steps": [
          "查看 error.code 与 param：工具调用要求模型具备 function_call 能力；纯文本模型请关闭 tools 或换支持工具的模型。",
          "Use Responses API 开关要与端点能力一致：仅支持 Chat 的端点保持关闭，确认支持 /responses 时再开启。",
          "若响应为空或 finish_reason=length，在节点 Options 里调大最大 token 数，不要靠自动重试解决预算不足。"
        ]
      }
    }
  },
  "opencode": {
    "not-found": {
      "en": {
        "title": "OpenCode returns 404 or model not found",
        "summary": "Check baseURL, the provider npm package and the top-level model reference together.",
        "steps": [
          "Set options.baseURL to the provider base ending in /v1 — not a full /chat/completions or /responses path. Remove trailing endpoint segments.",
          "Keep npm set to \"@ai-sdk/openai-compatible\" for a Chat Completions provider. Point top-level model to \"provider/model-id\" and ensure that exact model ID is a key in provider.models.",
          "Remember OpenCode also falls back to a default model if top-level model is omitted. Always set \"model\" explicitly so the first turn calls your intended provider."
        ]
      },
      "zh-CN": {
        "title": "OpenCode 返回 404 或找不到模型",
        "summary": "同时检查 baseURL、提供商 npm 适配包和顶层 model 引用。",
        "steps": [
          "options.baseURL 应填以 /v1 结尾的服务端点，不要填完整的 /chat/completions 或 /responses 路径。",
          "Chat Completions 提供商保持 npm 为 \"@ai-sdk/openai-compatible\"；顶层 model 写成 \"提供商键/准确模型 ID\"，并确认该模型 ID 是 provider.models 下的键。",
          "不写顶层 model 时 OpenCode 会回落到内置默认模型（可能去调别的模型导致 404）。务必显式配置 \"model\"。"
        ]
      }
    },
    "auth": {
      "en": {
        "title": "OpenCode returns 401 or key errors",
        "summary": "OpenCode resolves {env:VAR} in the environment of the process that launched it.",
        "steps": [
          "Export the variable named in options.apiKey (for example {env:HEFU_API_KEY}) in the same terminal session that starts opencode, then start opencode from that session.",
          "Prefer {env:VAR} references over writing real keys into opencode.json, especially if the config file sits in a project folder tracked by git.",
          "For 401 replace or rotate the key; for 403 check model access and account permissions. Changing baseURL does not grant model permission."
        ]
      },
      "zh-CN": {
        "title": "OpenCode 返回 401 或密钥报错",
        "summary": "{env:VAR} 读取的是启动 OpenCode 进程所在环境变量。",
        "steps": [
          "在启动 opencode 的同一个终端会话里 export options.apiKey 中引用的环境变量（如 HEFU_API_KEY），再启动 opencode。",
          "优先用 {env:VAR} 引用，不要把真实 Key 直接写进项目目录里的 opencode.json（容易被 git 提交或分享泄露）。",
          "401 更换有效 Key；403 检查模型权限与账号权限，改 baseURL 不会增加模型权限。"
        ]
      }
    },
    "rate-limit": {
      "en": {
        "title": "OpenCode hits 429 or balance limits",
        "summary": "Agent loops can multiply one rate limit or low-balance error into many failed attempts.",
        "steps": [
          "Check usable balance and the specific limit reported (RPM, TPM or concurrency) separately before retrying.",
          "Stop or pause the agent task instead of letting it keep retrying a 402/429 in a tool loop, which can add load and charges.",
          "Resume once with one small prompt after limits recover; reduce parallel OpenCode sessions if the limit is concurrency."
        ]
      },
      "zh-CN": {
        "title": "OpenCode 触发 429 或余额限制",
        "summary": "Agent 循环会把一次限流或余额不足放大成多轮失败请求。",
        "steps": [
          "分开检查可用余额和具体触发的限制（RPM、TPM 或并发），不要混为一谈。",
          "遇到 402/429 先暂停 Agent 任务，不要让工具循环自动反复重试而继续增加负载和费用。",
          "限制恢复后先用一个最小提示词恢复一次；若是并发限制，减少同时运行的 OpenCode 会话数。"
        ]
      }
    },
    "client-only": {
      "en": {
        "title": "cURL works but OpenCode fails",
        "summary": "OpenCode custom providers read options in opencode.json, not OpenAI shell variables by default.",
        "steps": [
          "Do not assume exporting OPENAI_BASE_URL or OPENAI_API_KEY configures your custom provider. Put baseURL and {env:...} explicitly under provider.<key>.options.",
          "Check config precedence: project-level opencode.json can override fields from ~/.config/opencode/opencode.json. Verify the file you edited is the one in effect.",
          "Run opencode with one minimal text prompt and your configured model first, before adding MCP servers or heavy tool calls."
        ]
      },
      "zh-CN": {
        "title": "终端里 cURL 能通，但 OpenCode 不行",
        "summary": "OpenCode 自定义提供商默认读 opencode.json 里的 options，而不是 OpenAI 环境变量。",
        "steps": [
          "不要以为 export OPENAI_BASE_URL 或 OPENAI_API_KEY 就会作用于自定义提供商；要在 provider.<键>.options 里显式写 baseURL 和 {env:...}。",
          "注意配置优先级：项目目录下的 opencode.json 会覆盖 ~/.config/opencode/opencode.json 同名字段，确认你改的是当前生效的那份。",
          "先用已配置模型跑一个最小纯文本提示词，确认通了再加 MCP 工具或复杂 Agent 配置。"
        ]
      }
    },
    "incompatible": {
      "en": {
        "title": "OpenCode returns 400 or parameter mismatch",
        "summary": "OpenCode provider options use the OpenAI-compatible Chat contract.",
        "steps": [
          "Check error.message and error.param: tools or response_format on a model without declared support returns 400. Verify the model supports the feature you enabled.",
          "Keep provider npm as \"@ai-sdk/openai-compatible\" for Chat Completions; avoid mixing Anthropic-only fields into an OpenAI-compatible provider configuration.",
          "For reasoning models, avoid tiny output token caps in custom model settings so reasoning tokens do not consume the entire budget before visible text."
        ]
      },
      "zh-CN": {
        "title": "OpenCode 返回 400 或参数不兼容",
        "summary": "OpenCode 的 openai-compatible 提供商走的是 Chat 请求契约。",
        "steps": [
          "看 error.message 与 error.param：给不支持工具或结构化输出的模型传对应字段会报 400。先确认模型具备该能力。",
          "Chat 类型自定义提供商保持 npm 为 \"@ai-sdk/openai-compatible\"，不要把仅 Anthropic 协议支持的字段混进 OpenAI 兼容提供商配置。",
          "推理模型不要在自定义模型限制里把输出预算压得太低，避免推理 token 耗尽预算后没有可见正文。"
        ]
      }
    }
  }
};

export function troubleshootingAdvice(
  client: TroubleshootingClient,
  symptom: TroubleshootingSymptom,
  language: Language,
): TroubleshootingAdvice {
  const guide =
    symptom === "incompatible"
      ? "three-protocol-conversion"
      : client === "codex"
        ? "codex-responses-404"
        : client === "n8n"
          ? "n8n-openai-compatible-404"
          : "first-success-quickstart";
  const configTarget: ClientTarget = client === "api" ? "curl" : client;
  const configProtocol: Protocol = client === "codex" ? "responses" : client === "claude-code" ? "anthropic" : "chat";
  return {
    ...advice[client][symptom][language],
    guidePath: `${language === "zh-CN" ? "zh-cn/" : ""}guides/${guide}/`,
    configTarget,
    configProtocol,
  };
}

export function isTroubleshootingClient(value: string | null): value is TroubleshootingClient {
  return value === "api" || value === "claude-code" || value === "codex" || value === "n8n" || value === "opencode";
}

export function isTroubleshootingSymptom(value: string | null): value is TroubleshootingSymptom {
  return value === "not-found" || value === "auth" || value === "rate-limit" || value === "client-only" || value === "incompatible";
}
