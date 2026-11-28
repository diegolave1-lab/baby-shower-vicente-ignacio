/**
 * Cliente HTTP + suscripción SSE con reconexión automática.
 */

export async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Error ${res.status}`);
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  return data;
}

export function subscribeSse(url, handlers = {}, onStatusChange = () => {}) {
  let es = null;
  let closed = false;
  let retryMs = 1500;
  let timer = null;

  function connect() {
    if (closed) return;
    es = new EventSource(url, { withCredentials: true });

    es.onopen = () => {
      retryMs = 1500;
      onStatusChange('connected');
    };

    es.onerror = () => {
      onStatusChange('reconnecting');
      if (es) {
        es.close();
        es = null;
      }
      if (!closed) {
        timer = setTimeout(connect, retryMs);
        retryMs = Math.min(12000, Math.round(retryMs * 1.5));
      }
    };

    for (const [eventName, fn] of Object.entries(handlers)) {
      es.addEventListener(eventName, (ev) => {
        try {
          fn(JSON.parse(ev.data));
        } catch {
          fn({});
        }
      });
    }
  }

  connect();

  return () => {
    closed = true;
    clearTimeout(timer);
    if (es) es.close();
  };
}
