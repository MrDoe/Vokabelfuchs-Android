/**
 * `fetch` with a hard deadline that also works under Capacitor's native HTTP
 * bridge. CapacitorHttp replaces `window.fetch` on Android but ignores
 * `AbortSignal`, so the timeout is raced separately instead of relying on the
 * abort alone.
 */
export function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new DOMException('Zeitüberschreitung der Anfrage.', 'AbortError'))
    }, timeoutMs)
  })

  return Promise.race([fetch(input, { ...init, signal: controller.signal }), timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer)
  })
}
