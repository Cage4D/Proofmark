"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(useGSAP, ScrollTrigger);

export { gsap, ScrollTrigger, useGSAP };

export const canMove = () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Only things the visitor hasn't reached yet may start from an unfinished frame. Anything on screen stays as it is. */
export const isAhead = (el: Element) => el.getBoundingClientRect().top > window.innerHeight * 0.85;

/** Runs once when `el` is well into view. Observes the element itself, so late-loading content above can't skew it. */
export function onceInView(el: Element, run: () => void) {
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    run();
  }, { rootMargin: "0px 0px -25% 0px" });
  observer.observe(el);
  return () => observer.disconnect();
}
