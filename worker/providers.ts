/** Providers that accept OpenAI-style chat requests with an API key. Ids match models.dev. */
export const PROVIDERS = {
  "opencode-go": { name: "OpenCode Go", base: "https://opencode.ai/inference/go/openai/v1", keys: "https://opencode.ai/console" },
  opencode: { name: "OpenCode", base: "https://opencode.ai/inference/openai/v1", keys: "https://opencode.ai/console" },
  openrouter: { name: "OpenRouter", base: "https://openrouter.ai/api/v1", keys: "https://openrouter.ai/settings/keys" },
  openai: { name: "OpenAI", base: "https://api.openai.com/v1", keys: "https://platform.openai.com/api-keys" },
  anthropic: { name: "Anthropic", base: "https://api.anthropic.com/v1", keys: "https://console.anthropic.com/settings/keys" },
  google: { name: "Google Gemini", base: "https://generativelanguage.googleapis.com/v1beta/openai", keys: "https://aistudio.google.com/apikey" },
  deepseek: { name: "DeepSeek", base: "https://api.deepseek.com", keys: "https://platform.deepseek.com/api_keys" },
  mistral: { name: "Mistral", base: "https://api.mistral.ai/v1", keys: "https://console.mistral.ai/api-keys" },
  xai: { name: "xAI", base: "https://api.x.ai/v1", keys: "https://console.x.ai" },
  groq: { name: "Groq", base: "https://api.groq.com/openai/v1", keys: "https://console.groq.com/keys" },
  togetherai: { name: "Together AI", base: "https://api.together.xyz/v1", keys: "https://api.together.ai/settings/api-keys" },
  moonshotai: { name: "Moonshot AI", base: "https://api.moonshot.ai/v1", keys: "https://platform.moonshot.ai/console/api-keys" },
  zai: { name: "Z.AI", base: "https://api.z.ai/api/paas/v4", keys: "https://z.ai/manage-apikey/apikey-list" },
  cerebras: { name: "Cerebras", base: "https://api.cerebras.ai/v1", keys: "https://cloud.cerebras.ai" },
} as const satisfies Record<string, { name: string; base: string; keys: string }>;
export type ProviderId = keyof typeof PROVIDERS;
export const isHosted = (id: string): id is ProviderId => Object.hasOwn(PROVIDERS, id);
