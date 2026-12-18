"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/** Fades sections in as they scroll into view. Without JavaScript or with reduced motion everything stays visible. */
export function LandingMotion() {
  useEffect(() => {
    const root = document.documentElement;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    root.classList.add("lp-motion");
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    document.querySelectorAll("[data-reveal]").forEach((element) => observer.observe(element));

    // Headings rise word by word when they come into view.
    const headings = Array.from(document.querySelectorAll<HTMLElement>(".lp-head h2, .lp-app h2, .lp-final h2")).filter((el) => el.children.length === 0);
    const originals = new Map<HTMLElement, string>();
    headings.forEach((el) => {
      const text = el.textContent ?? "";
      originals.set(el, text);
      el.setAttribute("aria-label", text);
      el.textContent = "";
      text.split(/\s+/).filter(Boolean).forEach((word, i, all) => {
        const outer = document.createElement("span");
        outer.className = "w";
        outer.setAttribute("aria-hidden", "true");
        const inner = document.createElement("span");
        inner.textContent = word;
        inner.style.setProperty("--i", String(i));
        outer.appendChild(inner);
        el.appendChild(outer);
        if (i < all.length - 1) el.appendChild(document.createTextNode(" "));
      });
      el.classList.add("lp-words");
    });

    // Numbers count up from zero once visible (keeps the German number format).
    const counters = Array.from(document.querySelectorAll<HTMLElement>(".lp-screen-card b, .lp-toast small, .lp-price-list li:first-child"));
    const counterText = new Map<HTMLElement, string>();
    const countUp = (el: HTMLElement) => {
      const final = counterText.get(el) ?? el.textContent ?? "";
      counterText.set(el, final);
      const start = performance.now(), duration = 1400;
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / duration), k = 1 - (1 - t) ** 3;
        el.textContent = final.replace(/(:?)(\d+(?:[.,]\d+)?)/g, (_, colon: string, num: string) => {
          const decimals = num.includes(",") ? num.split(",")[1].length : 0;
          const value = Number(num.replace(/\./g, "").replace(",", ".")) * k;
          const out = value.toLocaleString("de-DE", { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: num.includes(".") });
          return colon + (colon ? out.padStart(num.length, "0") : out);
        });
        if (t < 1) requestAnimationFrame(step);
        else el.textContent = final;
      };
      requestAnimationFrame(step);
    };

    const once = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        if (el.classList.contains("lp-words")) el.classList.add("is-in");
        else countUp(el);
        once.unobserve(el);
      }
    }, { threshold: 0.4 });
    headings.forEach((el) => once.observe(el));
    counters.forEach((el) => once.observe(el));

    // Header slides away while scrolling down and comes back when scrolling up.
    const header = document.querySelector<HTMLElement>(".site.lp .site-header");
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (header) header.classList.toggle("is-hidden", y > lastY && y > 160);
      lastY = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      observer.disconnect();
      once.disconnect();
      window.removeEventListener("scroll", onScroll);
      header?.classList.remove("is-hidden");
      originals.forEach((text, el) => { el.textContent = text; el.classList.remove("lp-words", "is-in"); el.removeAttribute("aria-label"); });
      counterText.forEach((text, el) => { el.textContent = text; });
      root.classList.remove("lp-motion");
    };
  }, []);
  return null;
}

export function PriceCalculator({ priceCents }: { priceCents: number }) {
  const [drivers, setDrivers] = useState(15);
  const monthly = (drivers * priceCents) / 100;
  const euro = (value: number) => value.toLocaleString("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: value % 1 ? 2 : 0 });
  return (
    <div className="lp-calc">
      <label htmlFor="lp-drivers">Wie viele Fahrer haben Sie?</label>
      <div className="lp-calc-count"><b>{drivers}</b><span>Fahrer</span></div>
      <input id="lp-drivers" type="range" min={1} max={150} value={drivers} onChange={(event) => setDrivers(Number(event.target.value))} style={{ ["--fill" as string]: `${((drivers - 1) / 149) * 100}%` }} />
      <div className="lp-calc-total"><span>Pro Monat</span><b key={drivers}>{euro(monthly)}</b><small>zzgl. MwSt. · {euro(priceCents / 100)} je Fahrer</small></div>
      <Link href="/registrieren" className="site-button lp-cta">Kostenlos testen <span aria-hidden="true">→</span></Link>
    </div>
  );
}
