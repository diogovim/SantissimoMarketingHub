"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Refreshes server data every 30 s, but never while someone is typing in a form. */
export function AutoRefresh() {
  const router = useRouter();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let dirty = false;
    const mark = () => { dirty = true; };
    const clear = () => { dirty = false; };
    const timer = setInterval(() => {
      const typing = document.activeElement?.matches("input, textarea, select");
      if (!dirty && !typing && !document.hidden && navigator.onLine) router.refresh();
    }, 30_000);
    const net = () => setOffline(!navigator.onLine);
    document.addEventListener("input", mark); document.addEventListener("submit", clear);
    window.addEventListener("online", net); window.addEventListener("offline", net);
    return () => { clearInterval(timer); document.removeEventListener("input", mark); document.removeEventListener("submit", clear);
      window.removeEventListener("online", net); window.removeEventListener("offline", net); };
  }, [router]);
  return offline ? <p role="alert" className="bg-brand-orange/20 px-4 py-1 text-center text-xs">Sem conexão. Os dados podem estar desatualizados.</p> : null;
}
