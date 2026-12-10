export function dateTimeInputInZone(value: string, timezone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(value));
    const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
    return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
  } catch {
    return new Date(value).toISOString().slice(0, 16);
  }
}

export function dateTimeInputToUtc(value: string, timezone: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error('Enter a valid interview date and time.');
  const [, year, month, day, hour, minute] = match;
  const targetUtc = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
  let candidate = targetUtc;
  const formatter = new Intl.DateTimeFormat('en', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = formatter.formatToParts(new Date(candidate));
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
    const representedUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
    const adjustment = targetUtc - representedUtc;
    candidate += adjustment;
    if (adjustment === 0) break;
  }
  const resolvedParts = formatter.formatToParts(new Date(candidate));
  const resolvedValue = (type: string) => resolvedParts.find((part) => part.type === type)?.value ?? '';
  const resolvedLocalTime = `${resolvedValue('year')}-${resolvedValue('month')}-${resolvedValue('day')}T${resolvedValue('hour')}:${resolvedValue('minute')}`;
  if (resolvedLocalTime !== `${year}-${month}-${day}T${hour}:${minute}`) {
    throw new Error('That local time does not exist in the selected time zone. Choose another time.');
  }
  return new Date(candidate).toISOString();
}
