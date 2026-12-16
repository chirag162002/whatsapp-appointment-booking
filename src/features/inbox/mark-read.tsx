"use client";

import { useEffect } from "react";
import { markRead } from "./actions";

/** Opening a chat clears its unread mark, including for messages that arrive while open. */
export function MarkRead({ id, unread }: { id: string; unread: boolean }) {
  useEffect(() => {
    if (unread) void markRead(id);
  }, [id, unread]);
  return null;
}
