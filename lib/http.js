/** Byte limits and response-body deadlines shared by Node and Workers. */
export class HttpLimitError extends Error {
  constructor(maxBytes, size) {
    super(`请求内容超过 ${Math.ceil(maxBytes / 1048576)} MB 上限`);
    this.name = 'HttpLimitError';
    this.status = 413;
    this.maxBytes = maxBytes;
    this.size = size;
  }
}

export function requestBodyLimit(pathname) {
  if (pathname.replace(/\/$/, '') === '/api/restore') return 16 * 1024 * 1024;
  if (pathname.replace(/\/$/, '') === '/api/backup/dav/upload') return 20 * 1024 * 1024;
  return 1024 * 1024;
}

async function consumeBody(source, maxBytes, signal, append) {
  if (signal?.aborted) {
    source.body?.cancel(signal.reason).catch(() => {});
    signal.throwIfAborted();
  }
  const declared = Number(source.headers?.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    source.body?.cancel().catch(() => {});
    throw new HttpLimitError(maxBytes, declared);
  }
  if (!source.body) return '';
  const reader = source.body.getReader();
  const abort = () => { reader.cancel(signal.reason).catch(() => {}); };
  signal?.addEventListener('abort', abort, { once: true });
  let size = 0;
  try {
    signal?.throwIfAborted();
    for (;;) {
      const chunk = await reader.read();
      signal?.throwIfAborted();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > maxBytes) {
        reader.cancel().catch(() => {});
        throw new HttpLimitError(maxBytes, size);
      }
      append(chunk.value);
    }
    return size;
  } finally {
    signal?.removeEventListener('abort', abort);
    reader.releaseLock();
  }
}

export async function readTextLimited(source, maxBytes, { signal } = {}) {
  const decoder = new TextDecoder();
  const chunks = [];
  await consumeBody(source, maxBytes, signal, (chunk) => chunks.push(decoder.decode(chunk, { stream: true })));
  chunks.push(decoder.decode());
  return chunks.join('');
}

async function fetchBody(url, init, { timeout = 20_000, maxBytes = 16 * 1024 * 1024 } = {}, binary = false) {
  const controller = new AbortController();
  const abort = () => controller.abort(init.signal?.reason);
  if (init.signal?.aborted) abort();
  else init.signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => controller.abort(new DOMException('请求超时', 'TimeoutError')), timeout);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!binary) return { response, text: await readTextLimited(response, maxBytes, { signal: controller.signal }) };
    const chunks = [];
    const size = await consumeBody(response, maxBytes, controller.signal, (chunk) => chunks.push(chunk));
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return { response, bytes };
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener('abort', abort);
  }
}

export const fetchText = (url, init = {}, options) => fetchBody(url, init, options);
export const fetchBytes = (url, init = {}, options) => fetchBody(url, init, options, true);
