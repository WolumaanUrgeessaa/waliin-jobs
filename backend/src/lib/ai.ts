import { env } from '../config/env.js';

export type AIProviderName = 'gemini' | 'groq' | 'disabled';

export interface AIRequestInput {
  operation: string;
  prompt: string;
  context?: Record<string, unknown>;
  jsonMode?: boolean;
}

export interface AIResult {
  ok: boolean;
  provider: AIProviderName | 'unavailable';
  model?: string;
  output?: string;
  data?: Record<string, unknown>;
  tokenUsage?: { inputTokens?: number; outputTokens?: number; totalTokens?: number };
  message: string;
  retryable?: boolean;
  fallbackEligible?: boolean;
}

function sanitizeContextValue(value: unknown): unknown {
  if (typeof value === 'string') return redactIdentifiers(value).slice(0, 400);
  if (Array.isArray(value)) return value.slice(0, 30).map(sanitizeContextValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).slice(0, 30).map(([key, item]) => [key, sanitizeContextValue(item)]));
  }
  return value;
}

const safeContext = (context: Record<string, unknown> | undefined) =>
  context ? sanitizeContextValue(context) as Record<string, unknown> : undefined;

function redactIdentifiers(value: string): string {
  return value
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, '[email removed]')
    .replace(/(?:\+?\d[\d ()-]{7,}\d)/g, '[phone removed]')
    .replace(/\b(?:address|street|house number)\s*[:=-]?\s*[^\n,;]+/gi, '[address removed]');
}

function buildPayload(provider: AIProviderName, model: string, prompt: string, jsonMode: boolean): Record<string, unknown> {
  if (provider === 'groq') {
    return {
      model,
      messages: [
        { role: 'system', content: 'You are a careful career-writing assistant. Keep all claims grounded in user-provided facts and clearly label suggestions as recommendations.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.4,
      max_tokens: 800,
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
    };
  }

  return {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: 800,
      ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
    systemInstruction: {
      parts: [{ text: 'You are a careful career-writing assistant. Keep all claims grounded in user-provided facts and clearly label suggestions as recommendations.' }],
    },
  };
}

function extractText(provider: AIProviderName, payload: unknown): string | undefined {
  if (provider === 'groq') {
    const value = payload as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return value.choices?.[0]?.message?.content ?? undefined;
  }

  const value = payload as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };
  const text = value.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('') ?? undefined;
  return text || undefined;
}

function extractTokenUsage(provider: AIProviderName, payload: unknown): AIResult['tokenUsage'] {
  const value = payload as {
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
  };
  const inputTokens = provider === 'groq' ? value.usage?.prompt_tokens : value.usageMetadata?.promptTokenCount;
  const outputTokens = provider === 'groq' ? value.usage?.completion_tokens : value.usageMetadata?.candidatesTokenCount;
  const totalTokens = provider === 'groq' ? value.usage?.total_tokens : value.usageMetadata?.totalTokenCount;
  if (inputTokens === undefined && outputTokens === undefined && totalTokens === undefined) return undefined;
  return { inputTokens, outputTokens, totalTokens };
}

async function requestAI(
  provider: Exclude<AIProviderName, 'disabled'>,
  operation: string,
  prompt: string,
  jsonMode = false,
): Promise<AIResult> {
  const key = provider === 'gemini' ? env.GEMINI_API_KEY : env.GROQ_API_KEY;
  if (!key || env.AI_PROVIDER === 'disabled') {
    return {
      ok: false,
      provider: 'unavailable',
      message: 'AI processing is not configured for this environment. Set the relevant provider key and enable AI features.',
    };
  }

  const model = provider === env.AI_PROVIDER ? env.AI_PRIMARY_MODEL : env.AI_FALLBACK_MODEL;
  if (!model) {
    return { ok: false, provider, message: 'No model is configured for this AI provider.' };
  }
  const timeoutMs = env.AI_REQUEST_TIMEOUT_MS;

  const endpoint = provider === 'gemini'
    ? `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`
    : 'https://api.groq.com/openai/v1/chat/completions';

  const body = buildPayload(provider, model, prompt, jsonMode);
  let response: Response | undefined;
  let networkFailed = false;
  for (let attempt = 0; attempt <= env.AI_MAX_RETRIES; attempt += 1) {
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(provider === 'gemini' ? { 'x-goog-api-key': key } : {}),
          ...(provider === 'groq' ? { Authorization: `Bearer ${key}` } : {}),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      networkFailed = false;
    } catch {
      networkFailed = true;
      if (attempt < env.AI_MAX_RETRIES) continue;
      return {
        ok: false,
        provider,
        model,
        message: 'AI provider is temporarily unavailable or the request timed out.',
        retryable: true,
      };
    }

    const transient = response.status >= 500 || response.status === 408 || response.status === 425;
    if (transient && attempt < env.AI_MAX_RETRIES) continue;
    break;
  }

  if (!response || networkFailed) {
    return { ok: false, provider, model, message: 'AI provider is temporarily unavailable.', retryable: true };
  }

  if (!response.ok) {
    const retryable = response.status >= 500 || response.status === 408 || response.status === 425;
    return {
      ok: false,
      provider,
      model,
      message: response.status === 429
        ? 'AI provider quota or rate limit reached. Try again later; no automatic retry was made.'
        : retryable
          ? 'AI provider is temporarily unavailable.'
          : 'AI provider rejected the request. Check the configured provider, model, and credentials.',
      retryable,
      fallbackEligible: response.status === 429 || retryable,
    };
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return {
      ok: false,
      provider,
      model,
      message: 'AI provider returned an unreadable response body.',
      retryable: true,
    };
  }

  const text = extractText(provider, payload);
  if (!text) {
    return {
      ok: false,
      provider,
      model,
      message: 'AI provider returned no usable content.',
    };
  }

  const trimmed = text.trim();
  const parsed = jsonMode ? parseJsonOutput(trimmed) : undefined;
  if (jsonMode && !parsed) {
    return { ok: false, provider, model, message: 'AI provider returned invalid structured content.' };
  }

  return {
    ok: true,
    provider,
    model,
    output: trimmed,
    data: parsed,
    tokenUsage: extractTokenUsage(provider, payload),
    message: `${operation} completed successfully`,
  };
}

function parseJsonOutput(raw: string): Record<string, unknown> | undefined {
  const candidate = raw.replace(/```json|```/gi, '').trim();
  try {
    const parsed = JSON.parse(candidate);
    return typeof parsed === 'object' && parsed !== null ? parsed as Record<string, unknown> : undefined;
  } catch {
    return undefined;
  }
}

export async function askCareerAssistant(input: AIRequestInput): Promise<AIResult> {
  const prompt = [
    redactIdentifiers(input.prompt),
    input.context ? `\nContext: ${JSON.stringify(safeContext(input.context))}` : '',
  ].join('\n');

  if (prompt.length > 12_000) {
    return { ok: false, provider: 'unavailable', message: 'AI request is too large. Shorten the supplied text and try again.' };
  }

  if (!env.AI_ENABLED || env.AI_PROVIDER === 'disabled') {
    return {
      ok: false,
      provider: 'unavailable',
      message: 'AI assistant is disabled. Enable AI in the backend environment to use this feature.',
    };
  }
  if (!env.AI_PRIMARY_FREE_CONFIRMED) {
    return { ok: false, provider: 'unavailable', message: 'AI is paused because the configured primary model has not been confirmed free for this provider account.' };
  }

  const primary = env.AI_PROVIDER as Exclude<AIProviderName, 'disabled'>;
  const fallback = env.AI_FALLBACK_ENABLED && env.AI_FALLBACK_PROVIDER !== 'disabled'
    ? (env.AI_FALLBACK_PROVIDER as Exclude<AIProviderName, 'disabled'>)
    : null;
  if (fallback && (!env.AI_FALLBACK_FREE_CONFIRMED || !env.AI_FALLBACK_MODEL)) {
    return { ok: false, provider: 'unavailable', message: 'AI fallback is paused because its configured model has not been confirmed free.' };
  }

  const candidates: Array<Exclude<AIProviderName, 'disabled'>> = [primary, ...(fallback && fallback !== primary ? [fallback] : [])];

  let lastResult: AIResult | null = null;
  for (const [index, provider] of candidates.entries()) {
    const result = await requestAI(provider, input.operation, prompt, input.jsonMode);
    if (result.ok) {
      return result;
    }
    lastResult = result;
    if (index === 0 && result.fallbackEligible !== true) break;
  }

  return lastResult ?? {
    ok: false,
    provider: 'unavailable',
    message: 'AI provider execution failed without a provider result.',
  };
}

export async function matchCandidateToJob(input: AIRequestInput): Promise<AIResult> {
  return askCareerAssistant({
    ...input,
    operation: 'matchCandidateToJob',
    jsonMode: true,
    prompt: `Compare the candidate profile with the job description and produce a concise JSON object with fields: matchScore, strengths, gaps, and recommendation. Keep all claims grounded in the provided facts.\n\n${input.prompt}`,
  });
}

export async function improveProfessionalSummary(input: AIRequestInput): Promise<AIResult> {
  return askCareerAssistant({
    ...input,
    operation: 'improveProfessionalSummary',
    prompt: `Rewrite the professional summary so it sounds polished and professional. Keep only information that is evident in the profile and clearly label AI-suggested wording.\n\n${input.prompt}`,
  });
}

export async function generateCareerAdvice(input: AIRequestInput): Promise<AIResult> {
  return askCareerAssistant({
    ...input,
    operation: 'generateCareerAdvice',
    prompt: `Provide practical career guidance using only the supplied facts. Highlight strengths, skill gaps, and next-step actions.\n\n${input.prompt}`,
  });
}
