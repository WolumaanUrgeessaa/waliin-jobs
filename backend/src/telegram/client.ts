import { env, isPlaceholderValue } from '../config/env.js';

export class TelegramApiError extends Error {
  constructor(
    message: string,
    public readonly transient: boolean,
    public readonly errorCode?: number,
    public readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = 'TelegramApiError';
  }
}

/** Strip bot tokens and query strings from any string before it reaches logs/DB. */
export function redactTelegramText(text: string): string {
  return text
    .replace(/bot\d+:[A-Za-z0-9_-]+/gi, 'bot[REDACTED]')
    .replace(/\b\d+:[A-Za-z0-9_-]{20,}/g, '[REDACTED_TOKEN]')
    .replace(/\?[^\s)"]+/g, '?[qs]');
}

export interface TelegramConfig {
  token: string;
  baseUrl: string;
}

/** Runtime config: process.env takes precedence so tests can override without reload. */
export function telegramConfig(): TelegramConfig {
  const token = process.env.TELEGRAM_BOT_TOKEN || env.TELEGRAM_BOT_TOKEN;
  const baseUrl = process.env.TELEGRAM_API_BASE_URL || env.TELEGRAM_API_BASE_URL;
  if (!token) {
    throw new TelegramApiError('Telegram bot token is not configured', false);
  }
  if (isPlaceholderValue(token)) {
    // Fail locally with an actionable message instead of letting Telegram
    // answer the placeholder with a confusing 404 "getMe failed: Not Found".
    throw new TelegramApiError(
      'Telegram bot token is still the .env placeholder value — create a bot with @BotFather, set TELEGRAM_BOT_TOKEN in backend/.env, and restart the server',
      false,
    );
  }
  return { token, baseUrl: baseUrl.replace(/\/+$/, '') };
}

export function isPublishingEnabledAtRuntime(): boolean {
  const raw = process.env.TELEGRAM_PUBLISHING_ENABLED;
  if (raw !== undefined) {
    return ['1', 'true', 'yes', 'on'].includes(raw.toLowerCase());
  }
  return env.TELEGRAM_PUBLISHING_ENABLED;
}

interface TelegramResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
  parameters?: { retry_after?: number };
}

async function callApi<T>(
  method: string,
  body: Record<string, unknown>,
  timeoutMs = 10_000,
): Promise<T> {
  const { token, baseUrl } = telegramConfig();
  const url = `${baseUrl}/bot${token}/${method}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new TelegramApiError(redactTelegramText(`network error calling ${method}: ${message}`), true);
  }

  let payload: TelegramResponse<T> | null;
  try {
    payload = (await res.json()) as TelegramResponse<T>;
  } catch {
    throw new TelegramApiError(`invalid JSON from Telegram ${method} (HTTP ${res.status})`, res.status >= 500, res.status);
  }

  if (!res.ok || !payload?.ok) {
    const description = redactTelegramText(payload?.description ?? `HTTP ${res.status}`);
    const retryAfterSec = payload?.parameters?.retry_after;
    const retryAfterMs = typeof retryAfterSec === 'number' ? retryAfterSec * 1000 : undefined;
    const transient = res.status === 429 || res.status >= 500;
    throw new TelegramApiError(`${method} failed: ${description}`, transient, res.status, retryAfterMs);
  }
  return payload.result as T;
}

export interface TelegramChat {
  id: number;
  type?: string;
  title?: string;
  username?: string;
}

export interface TelegramMessage {
  message_id: number;
  chat: { id: number };
}

export async function telegramGetMe(): Promise<{ id: number; username?: string }> {
  return callApi<{ id: number; username?: string }>('getMe', {}, 5_000);
}

export async function telegramGetChat(chatId: string | number): Promise<TelegramChat> {
  return callApi<TelegramChat>('getChat', { chat_id: chatId }, 5_000);
}

export async function telegramSendMessage(chatId: string | number, html: string): Promise<TelegramMessage> {
  return callApi<TelegramMessage>('sendMessage', {
    chat_id: chatId,
    text: html,
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
  });
}
