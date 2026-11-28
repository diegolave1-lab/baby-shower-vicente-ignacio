/**
 * Hub de eventos en tiempo real basado en Server-Sent Events (SSE).
 * Mantiene canales separados para invitados (público) y administrador (privado).
 */

class RealtimeHub {
  constructor() {
    this.publicClients = new Set();
    this.adminClients = new Set();

    // Heartbeat cada 25s para mantener vivas las conexiones tras proxies (Render/Railway/Fly)
    this.heartbeat = setInterval(() => {
      for (const res of this.publicClients) {
        this.#safeWrite(res, ': ping\n\n', this.publicClients);
      }
      for (const res of this.adminClients) {
        this.#safeWrite(res, ': ping\n\n', this.adminClients);
      }
    }, 25000);
    this.heartbeat.unref();
  }

  #safeWrite(res, chunk, bucket) {
    try {
      res.write(chunk);
    } catch {
      bucket.delete(res);
    }
  }

  #formatEvent(eventName, payload) {
    return `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  }

  addPublicClient(res) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write(this.#formatEvent('connected', { ts: Date.now() }));
    this.publicClients.add(res);
    this.broadcastAdmin('presence', { guestsOnline: this.publicClients.size });

    res.on('close', () => {
      this.publicClients.delete(res);
      this.broadcastAdmin('presence', { guestsOnline: this.publicClients.size });
    });
  }

  addAdminClient(res) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write(
      this.#formatEvent('connected', {
        ts: Date.now(),
        guestsOnline: this.publicClients.size
      })
    );
    this.adminClients.add(res);

    res.on('close', () => {
      this.adminClients.delete(res);
    });
  }

  broadcastPublic(eventName, payload) {
    const chunk = this.#formatEvent(eventName, payload);
    for (const res of this.publicClients) {
      this.#safeWrite(res, chunk, this.publicClients);
    }
  }

  broadcastAdmin(eventName, payload) {
    const chunk = this.#formatEvent(eventName, payload);
    for (const res of this.adminClients) {
      this.#safeWrite(res, chunk, this.adminClients);
    }
  }

  getGuestsOnline() {
    return this.publicClients.size;
  }
}

export const realtime = new RealtimeHub();
