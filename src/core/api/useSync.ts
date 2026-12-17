import { useEffect, useState } from 'react';
import { getApiBase, getRemotePinStored } from './apiClient.ts';

export function useSync(onEvent: (event: string, payload: unknown) => void) {
  const [connected, setConnected] = useState(false);
  const [clientsCount, setClientsCount] = useState(1);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let active = true;

    const connect = () => {
      if (!active) return;
      const base = getApiBase();
      const pin = getRemotePinStored();
      const pinQuery = pin ? `?pin=${encodeURIComponent(pin)}` : '';

      let wsUrl: string;
      if (base) {
        wsUrl = base.replace(/^http/, 'ws') + '/ws' + pinQuery;
      } else {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        wsUrl = `${proto}//${window.location.host}/ws${pinQuery}`;
      }

      try {
        ws = new WebSocket(wsUrl);
        ws.onopen = () => {
          if (active) setConnected(true);
        };
        ws.onclose = () => {
          if (active) {
            setConnected(false);
            retryTimer = setTimeout(connect, 3000);
          }
        };
        ws.onerror = () => {
          ws?.close();
        };
        ws.onmessage = (msg) => {
          try {
            const parsed = JSON.parse(msg.data);
            if (parsed.event === 'connected' || parsed.event === 'clients_updated') {
              if (typeof parsed.payload?.clients === 'number') {
                setClientsCount(parsed.payload.clients);
              }
            } else if (parsed.event) {
              onEvent(parsed.event, parsed.payload);
            }
          } catch {
            // ignore malformed ws frame
          }
        };
      } catch {
        retryTimer = setTimeout(connect, 3000);
      }
    };

    connect();
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
      ws?.close();
    };
  }, [onEvent]);

  return { connected, clientsCount };
}
