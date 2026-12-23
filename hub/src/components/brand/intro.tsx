"use client";
import { useEffect, useState } from "react";

let played = false; // survives client-side navigation

export function Intro() {
  const [visible, setVisible] = useState(() => !played);
  useEffect(() => {
    if (!visible) return;
    const done = () => {
      played = true; setVisible(false);
      try { sessionStorage.setItem("intro", "1"); } catch {}
      document.documentElement.dataset.intro = "seen";
    };
    let seen = false;
    try { seen = !!sessionStorage.getItem("intro"); } catch {}
    const timer = setTimeout(done, seen ? 0 : 3000);
    window.addEventListener("keydown", done);
    window.addEventListener("pointerdown", done);
    return () => { clearTimeout(timer); window.removeEventListener("keydown", done); window.removeEventListener("pointerdown", done); };
  }, [visible]);
  if (!visible) return null;
  return (
    <div className="intro" data-testid="intro" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="intro-logo" src="/brand/logo-full.svg" alt="" width={236} height={198} />
      <p className="intro-title">Central de Solicitações de Marketing</p>
      <div className="brand-bar intro-bar" />
      <p className="intro-credit">Desenvolvido por Diogo Vilela.</p>
    </div>
  );
}
