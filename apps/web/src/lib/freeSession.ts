import { readDaySession, SESSION_GAP_MS } from "@/lib/daySession";
import { newClientId } from "@/lib/pendingSets";

const KEY = "gymtrack-free-session";

export function freeSessionId(userId: string | undefined): string {
  const open = userId ? readDaySession(userId) : null;
  if (open) return open.sessionId;
  try {
    const raw = window.localStorage.getItem(KEY);
    const free = raw
      ? (JSON.parse(raw) as { id: string; lastSetAt: string })
      : null;
    const isOpen =
      free && Date.now() - Date.parse(free.lastSetAt) <= SESSION_GAP_MS;
    const id = isOpen ? free.id : newClientId();
    window.localStorage.setItem(
      KEY,
      JSON.stringify({ id, lastSetAt: new Date().toISOString() }),
    );
    return id;
  } catch {
    return newClientId();
  }
}
