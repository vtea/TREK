/** Parse SSE `data: {...}\n\n` chunks from a fetch ReadableStream. */
export function flushSseBuffer(buf: string): { events: Record<string, unknown>[]; remainder: string } {
  const events: Record<string, unknown>[] = [];
  const parts = buf.split('\n\n');
  const remainder = parts.pop() || '';
  for (const part of parts) {
    const line = part.split('\n').find(l => l.startsWith('data:'));
    if (!line) continue;
    try {
      events.push(JSON.parse(line.slice(5).trim()));
    } catch { /* ignore malformed */ }
  }
  return { events, remainder };
}

export async function* parseSseStream(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<Record<string, unknown>> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const { events, remainder } = flushSseBuffer(buffer);
      buffer = remainder;
      for (const ev of events) yield ev;
    }
    if (buffer.trim()) {
      const { events } = flushSseBuffer(buffer + '\n\n');
      for (const ev of events) yield ev;
    }
  } finally {
    reader.releaseLock();
  }
}
