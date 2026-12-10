export function redactContactDetails(value: string | null): string | null {
  return value?.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, '[email hidden]')
    .replace(/(?:\+?\d[\d ()-]{7,}\d)/g, '[phone hidden]') ?? null;
}

export function safePublicUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch { return null; }
}
