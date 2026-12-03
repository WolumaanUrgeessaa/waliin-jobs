import { afterEach, describe, expect, it, vi } from 'vitest';

const config = vi.hoisted(() => ({
  AI_ENABLED: true,
  AI_PROVIDER: 'gemini',
  AI_PRIMARY_MODEL: 'gemini-test-free',
  AI_PRIMARY_FREE_CONFIRMED: true,
  AI_FALLBACK_PROVIDER: 'groq',
  AI_FALLBACK_MODEL: 'groq-test-free',
  AI_FALLBACK_FREE_CONFIRMED: true,
  AI_FALLBACK_ENABLED: true,
  AI_REQUEST_TIMEOUT_MS: 1000,
  AI_MAX_RETRIES: 1,
  GEMINI_API_KEY: 'test-gemini-key',
  GROQ_API_KEY: 'test-groq-key',
}));

vi.mock('../src/config/env.js', () => ({ env: config }));

const { askCareerAssistant } = await import('../src/lib/ai.js');

afterEach(() => vi.unstubAllGlobals());

describe('AI provider reliability', () => {
  it('uses the configured fallback after a transient primary outage', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: 'Career suggestion.' } }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await askCareerAssistant({ operation: 'advice', prompt: 'Suggest next steps.' });
    expect(result.ok).toBe(true);
    expect(result.provider).toBe('groq');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('uses the configured fallback on quota exhaustion without retrying primary', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('quota', { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: 'Suggestion.' } }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await askCareerAssistant({ operation: 'advice', prompt: 'Suggest next steps.' });
    expect(result.ok).toBe(true);
    expect(result.provider).toBe('groq');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]?.[0])).not.toContain('test-gemini-key');
  });

  it('does not fallback for invalid credentials or invalid requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('secret provider body', { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await askCareerAssistant({ operation: 'advice', prompt: 'Suggest next steps.' });
    expect(result.ok).toBe(false);
    expect(result.message).not.toContain('secret provider body');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('redacts contact identifiers from externally sent prompt text', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Ready.' }] } }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await askCareerAssistant({ operation: 'advice', prompt: 'My email is candidate@example.test and phone is +251 911 123 456.' });
    const serialized = JSON.stringify(fetchMock.mock.calls[0]?.[1]?.body);
    expect(serialized).not.toContain('candidate@example.test');
    expect(serialized).not.toContain('+251 911 123 456');
    expect(serialized).toContain('[email removed]');
  });

  it('returns provider token usage when Gemini supplies usage metadata', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: 'Ready.' }] } }],
      usageMetadata: { promptTokenCount: 17, candidatesTokenCount: 8, totalTokenCount: 25 },
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await askCareerAssistant({ operation: 'advice', prompt: 'Suggest next steps.' });
    expect(result.tokenUsage).toEqual({ inputTokens: 17, outputTokens: 8, totalTokens: 25 });
  });
});