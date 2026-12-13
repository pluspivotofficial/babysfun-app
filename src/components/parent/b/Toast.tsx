"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/** トースト（画面の下から96px・1.8秒で消える・role=status） */
export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((m: string) => {
    setMsg(m);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 1800);
  }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const node = <div className="toast" role="status" aria-live="polite" hidden={!msg}>{msg}</div>;
  return { show, node };
}
