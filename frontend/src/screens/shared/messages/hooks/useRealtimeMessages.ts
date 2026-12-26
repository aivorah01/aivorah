import { useEffect, useRef } from 'react';
import MESSAGES_SERVER_URL from '../../../../config/messagesServerUrl';
import { authHeader } from '../../../../services/authHeader';

// Live message delivery over WebSocket, bypassing useMessageThread's 5s poll.
// On any 'message' event addressed to this user, `onMessage` re-fetches the
// relevant thread/list rather than splicing the payload into state directly —
// simpler and avoids duplicating the server's own shaping/formatting logic.
const SIGN_IN_REFUSED = 4401; // asking again with the same sign-in would not help

export function useRealtimeMessages(userEmail: string, onMessage: () => void) {
  const onMessageRef = useRef(onMessage);
  useEffect(() => { onMessageRef.current = onMessage; }, [onMessage]);

  useEffect(() => {
    if (!userEmail) return undefined;

    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let closedByCleanup = false;

    const wsUrl = MESSAGES_SERVER_URL.replace(/^http/, 'ws') + '/messages/realtime';

    const connect = () => {
      const socket = new WebSocket(wsUrl);
      ws = socket;

      // The server takes who we are from the sign-in. The email is only for a server not updated yet.
      socket.onopen = async () => {
        const token = await authHeader().then(h => h.Authorization.slice('Bearer '.length)).catch(() => null);
        if (!token) return; // not signed in: useMessageThread's poll still brings messages
        try { socket.send(JSON.stringify({ type: 'auth', token, email: userEmail })); } catch { /* closed meanwhile */ }
      };

      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload?.type === 'message') onMessageRef.current();
        } catch {}
      };

      socket.onclose = (event) => {
        if (closedByCleanup || event?.code === SIGN_IN_REFUSED) return;
        reconnectTimer = setTimeout(connect, 3000);
      };

      // No explicit close() here — an error is always followed by a close
      // event (per the WebSocket spec), which already triggers the reconnect.
    };

    connect();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [userEmail]);
}
