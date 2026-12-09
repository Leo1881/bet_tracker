// Bound both the response and body read so an unavailable dependency cannot
// block application startup indefinitely.
export async function fetchWithDeadline(url, readResponse, {timeout = 30000, ...options} = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {...options, signal: controller.signal});
    return await readResponse(response);
  } finally {
    clearTimeout(timer);
  }
}
