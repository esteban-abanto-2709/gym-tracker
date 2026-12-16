import { useRef, useState } from "react";
import {
  discardRejectedSets,
  flushPendingSets,
  readPendingSets,
  readRejectedSets,
  type PendingSet,
  type RejectedSet,
} from "@/lib/pendingSets";

export function useFinishWorkout(onLeave: (discarded: string[]) => void) {
  const [unsent, setUnsent] = useState<PendingSet[] | null>(null);
  const [sending, setSending] = useState(false);
  const [rejected, setRejected] = useState<RejectedSet[] | null>(null);
  const attempt = useRef(0);

  const closeUnsent = () => {
    attempt.current++;
    setSending(false);
    setUnsent(null);
  };

  const leaveOrShowRejected = () => {
    const sets = readRejectedSets();
    if (sets.length === 0) onLeave([]);
    else setRejected(sets);
  };

  const finish = async () => {
    const pending = readPendingSets();
    if (pending.length === 0) {
      leaveOrShowRejected();
      return;
    }
    const own = ++attempt.current;
    setUnsent(pending);
    setSending(true);
    const left = await flushPendingSets();
    if (attempt.current !== own) return;
    setSending(false);
    setUnsent(left > 0 ? readPendingSets() : null);
    if (left === 0) leaveOrShowRejected();
  };

  return {
    unsent,
    sending,
    rejected,
    finish,
    closeUnsent,
    leaveUnsent: () => {
      closeUnsent();
      onLeave([]);
    },
    closeRejected: () => setRejected(null),
    discardRejected: () => {
      const discarded = readRejectedSets().map((set) => set.clientId);
      discardRejectedSets();
      onLeave(discarded);
    },
  };
}
