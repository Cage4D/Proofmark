"use client";

import "lenis/dist/lenis.css";
import Lenis from "lenis";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { ScrollTrigger, canMove, gsap } from "@/lib/motion";

/** Lenis on GSAP's ticker. Off under reduced motion, and while a dialog is open so the page behind it stays put. */
export function SmoothScroll() {
  const lenis = useRef<Lenis>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (!canMove()) return;
    const scroller = new Lenis({ prevent: () => document.querySelector("dialog[open]") !== null });
    const tick = (seconds: number) => scroller.raf(seconds * 1000);
    lenis.current = scroller;
    scroller.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      scroller.destroy();
      lenis.current = null;
    };
  }, []);

  // Drop leftover momentum so a new page starts where Next.js puts it.
  useEffect(() => {
    lenis.current?.stop();
    lenis.current?.start();
  }, [pathname]);

  return null;
}
