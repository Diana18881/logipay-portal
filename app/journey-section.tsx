"use client";

import { useEffect, useRef, type ReactNode } from "react";

/*
 * Hero + scroll story: truck (side) → truck on a road (top view) → container onto a ship → plane above the clouds.
 * Everything is drawn in SVG; GSAP ScrollTrigger pins the stage and scrubs one timeline with the scroll,
 * Lenis smooths the scrolling.
 */

const scenes = [
  { kicker: "Disposition", title: "Touren live verfolgen", text: "Fahrer, Fahrzeuge und Aufträge pro Kalenderwoche planen – mit GPS und Lenkzeiten." },
  { kicker: "Belege & Lohn", title: "Alles kommt an", text: "Tankbelege per Foto, Zuschläge und Spesen landen automatisch in den Lohnwerten." },
  { kicker: "Überblick", title: "Ihr Betrieb von oben", text: "Ein Klick erzeugt den DATEV-Export für Ihr Steuerbüro." },
] as const;

/* Which text block is visible at a given timeline time: 0 = hero, 1–3 = scenes, -1 = none (between scenes). */
const TEXT_AT: [number, number][] = [[1.3, 0], [2.5, -1], [6.2, 1], [6.6, -1], [10.6, 2], [11.4, -1], [Infinity, 3]];
const textAt = (t: number) => TEXT_AT.find(([end]) => t < end)![1];

/* Deterministic random so server and client render the same SVG. */
function seeded(start: number) {
  let s = start;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const rndBoxes = seeded(7);
const BOX_COLORS = ["#e63b2e", "#1c4fd6", "#29a745", "#f39a1e", "#ea3f8b", "#4aa3f0", "#f4f4f4", "#1a2f86"];
const boxes = Array.from({ length: 20 }, (_, i) => {
  const bay = Math.floor(i / 5), col = i % 5;
  return { x: 717 + col * 34, y: 200 + bay * 138, empty: bay === 2 && col === 2, fill: BOX_COLORS[Math.floor(rndBoxes() * BOX_COLORS.length)] };
});

function cloudSet(seed: number, clusters: number, rMin: number, rMax: number) {
  const rnd = seeded(seed);
  const out: { cx: number; cy: number; r: number }[] = [];
  for (let i = 0; i < clusters; i++) {
    const cx = -400 + rnd() * 2400, cy = -500 + rnd() * 2200, n = 4 + Math.floor(rnd() * 5);
    for (let j = 0; j < n; j++) out.push({ cx: cx + (rnd() - 0.5) * 320, cy: cy + (rnd() - 0.5) * 160, r: rMin + rnd() * (rMax - rMin) });
  }
  return out;
}
const cloudsLow = cloudSet(11, 16, 110, 240);
const cloudsHigh = cloudSet(23, 7, 140, 280);

const lugs = Array.from({ length: 6 }, (_, i) => (i * Math.PI) / 3);

function TopContainer({ ox }: { ox: number }) {
  return (
    <>
      <rect x={ox} y={-20} width={210} height={40} fill="url(#jr-roof)" stroke="#c8c8c8" strokeWidth={2} />
      <rect x={ox + 4} y={-18} width={202} height={36} fill="url(#jr-topribs)" />
      <rect x={ox} y={-20} width={210} height={4} fill="#ffffff" opacity={0.7} />
    </>
  );
}

function Wheel({ cx }: { cx: number }) {
  return (
    <g transform={`translate(${cx} 170)`}>
      <g className="jr-wheel">
        <circle r={24} fill="#0e0e0e" />
        <circle r={21} fill="none" stroke="#1f1f1f" strokeWidth={2} />
        <circle r={14} fill="url(#jr-rim)" />
        <circle r={5} fill="#3a3a3a" />
        {lugs.map((a) => <circle key={a} cx={Math.cos(a) * 9} cy={Math.sin(a) * 9} r={1.6} fill="#2a2a2a" />)}
      </g>
    </g>
  );
}

function oceanTile() {
  const size = 512, rnd = seeded(3);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  if (!g) return "";
  g.fillStyle = "#0c37a0";
  g.fillRect(0, 0, size, size);
  const wrap = (fn: (dx: number, dy: number) => void) => { for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) fn(dx, dy); };
  for (let i = 0; i < 40; i++) {
    const x = rnd() * size, y = rnd() * size, r = 40 + rnd() * 90;
    wrap((dx, dy) => {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      gr.addColorStop(0, "rgba(3,18,80,.35)");
      gr.addColorStop(1, "rgba(3,18,80,0)");
      g.fillStyle = gr;
      g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    });
  }
  for (let i = 0; i < 900; i++) {
    const x = rnd() * size, y = rnd() * size, rx = 2 + rnd() * 9, ry = 0.6 + rnd() * 2, a = 0.08 + rnd() * 0.3, rot = (rnd() - 0.5) * 0.6;
    g.fillStyle = `rgba(140,185,255,${a})`;
    wrap((dx, dy) => { g.beginPath(); g.ellipse(x + dx, y + dy, rx, ry, rot, 0, Math.PI * 2); g.fill(); });
  }
  for (let i = 0; i < 220; i++) {
    const x = rnd() * size, y = rnd() * size, r = 0.5 + rnd() * 1.4;
    g.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.5})`;
    wrap((dx, dy) => { g.beginPath(); g.arc(x + dx, y + dy, r, 0, Math.PI * 2); g.fill(); });
  }
  return canvas.toDataURL("image/jpeg", 0.85);
}

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&/<>*+=";

/* Scrambles a heading into its final text and adds a short RGB-split flicker. */
function glitch(el: HTMLElement | null) {
  if (!el) return;
  const final = el.dataset.text ?? "";
  el.classList.remove("is-glitching");
  void el.offsetWidth;
  el.classList.add("is-glitching");
  const start = performance.now(), duration = 650;
  const frame = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    const solved = Math.floor(final.length * t);
    el.textContent = final.split("").map((ch, i) => (i < solved || ch === " " ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)])).join("");
    if (t < 1) requestAnimationFrame(frame);
    else el.textContent = final;
  };
  requestAnimationFrame(frame);
}

export function JourneySection({ hero }: { hero: ReactNode }) {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = root.current;
    if (!section) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cleanup = () => {};
    let cancelled = false;

    const init = async () => {
      const [{ gsap }, { ScrollTrigger }, { MotionPathPlugin }, { default: Lenis }] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
        import("gsap/MotionPathPlugin"),
        import("lenis"),
      ]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger, MotionPathPlugin);

      // Smooth, inertia-like scrolling (skipped for reduced motion).
      const lenis = reduced ? null : new Lenis({ lerp: 0.085, smoothWheel: true });
      const raf = (time: number) => lenis?.raf(time * 1000);
      if (lenis) {
        lenis.on("scroll", ScrollTrigger.update);
        gsap.ticker.add(raf);
        gsap.ticker.lagSmoothing(0);
      }

      const q = <T extends Element = SVGElement>(s: string) => section.querySelector<T>(s)!;
      const svg = q<SVGSVGElement>(".jr-scene");
      const ocean = q<HTMLDivElement>(".jr-ocean");
      let oceanReady = false;
      const paintOcean = () => {
        if (oceanReady) return;
        oceanReady = true;
        const run = () => { ocean.style.backgroundImage = `url(${oceanTile()})`; };
        if ("requestIdleCallback" in window) window.requestIdleCallback(run, { timeout: 600 });
        else setTimeout(run, 0);
      };

      const portrait = () => section.clientWidth / section.clientHeight < 1;
      const fit = () => {
        svg.setAttribute("viewBox", portrait() ? "380 -300 860 900" : "0 0 1600 900");
        svg.setAttribute("preserveAspectRatio", portrait() ? "xMidYMid meet" : "xMidYMid slice");
      };
      fit();
      window.addEventListener("resize", fit);
      const parkedX = () => (portrait() ? 454 : 780);

      const speedBox = q<HTMLDivElement>(".jr-speed");
      const speed = q<HTMLElement>(".jr-speed b");
      const texts = Array.from(section.querySelectorAll<HTMLElement>(".jr-copy"));
      let current = 0;
      const showText = (index: number) => {
        if (index === current) return;
        current = index;
        texts.forEach((el, i) => el.classList.toggle("is-on", i === index));
        section.dataset.tone = index >= 2 ? "dark" : "light";
        if (!reduced && index >= 1) glitch(texts[index]?.querySelector("h2") ?? null);
      };

      // Free container: driven by a plain object so the shadow can follow it exactly.
      const S = { x: 775, y: 700, r: 0, sx: 1, sy: 1, lift: 0, vis: 0 };
      const cFree = q(".jr-cfree"), cShadow = q(".jr-cshadow");
      const render = () => {
        const k = 1 + 0.12 * S.lift;
        cFree.setAttribute("transform", `translate(${S.x} ${S.y}) rotate(${S.r}) scale(${S.sx * k} ${S.sy * k})`);
        cShadow.setAttribute("transform", `translate(${S.x + S.lift * 22} ${S.y + S.lift * 28}) rotate(${S.r}) scale(${S.sx * (1 + 0.05 * S.lift)} ${S.sy * (1 + 0.05 * S.lift)})`);
        cFree.setAttribute("opacity", String(S.vis));
        cShadow.setAttribute("opacity", String(S.vis * (0.25 + 0.75 * S.lift)));
      };
      render();

      const ctx = gsap.context(() => {
        const route = q<SVGPathElement>(".jr-route"), ext = q<SVGPathElement>(".jr-road-ext");
        const l1 = route.getTotalLength(), l2 = ext.getTotalLength();
        gsap.set(route, { strokeDasharray: l1, strokeDashoffset: l1 });
        gsap.set(ext, { strokeDasharray: l2, strokeDashoffset: l2 });
        gsap.set(".jr-ship", { y: 2100 });
        gsap.set(".jr-shipcam", { opacity: 0 });
        gsap.set(".jr-plane", { x: -1100, y: 450, scale: 0.8, rotation: -6, transformOrigin: "50% 50%" });
        gsap.set([".jr-clouds-low", ".jr-clouds-high"], { y: 2700 });

        // Idle engine: the cab and trailer shake very slightly while the truck stands.
        const idle = reduced ? [] : [
          gsap.to(".jr-cab", { y: -1.2, duration: 0.11, repeat: -1, yoyo: true, ease: "sine.inOut" }),
          gsap.to(".jr-trailer", { y: -0.6, duration: 0.16, repeat: -1, yoyo: true, ease: "sine.inOut" }),
        ];
        const setIdle = (on: boolean) => idle.forEach((tw) => (on ? tw.play() : tw.pause()));

        const tl = gsap.timeline({
          defaults: { ease: "none" },
          onUpdate() {
            render();
            const t = this.time();
            showText(textAt(t));
            setIdle(t < 1.2);
            if (t > 3.5) paintOcean();
            // Speedometer: accelerates while the truck pulls away, cruises on the road, gone at sea.
            const kmh = t < 2 ? 90 * (t / 2) ** 2 : t < 5.5 ? 80 - 30 * Math.sin(((t - 2) / 3.5) * Math.PI) : 0;
            speed.textContent = String(Math.round(kmh));
            speedBox.style.opacity = t < 5.6 ? "1" : "0";
          },
          scrollTrigger: { trigger: section, start: "top top", end: "+=9000", scrub: 1, pin: true, anticipatePin: 1, invalidateOnRefresh: true, onToggle: (self) => setIdle(self.isActive && self.progress < 0.08) },
        });

        // 1. Parked truck pulls away
        tl.fromTo(".jr-truck-side", { x: parkedX, y: 506 }, { x: 1750, y: 506, duration: 2.0, ease: "power2.in" }, 0)
          .fromTo(".jr-wheel", { rotation: 0 }, { rotation: 1080, transformOrigin: "50% 50%", duration: 2.0, ease: "power2.in" }, 0)
          .fromTo(".jr-word", { x: 0 }, { x: -520, duration: 2.0, ease: "power1.in" }, 0)
          .to(".jr-s1", { opacity: 0, duration: 0.4 }, 1.9)
          // 2. Top view, road
          .to(route, { strokeDashoffset: 0, duration: 1.2 }, 1.2)
          .to(ext, { strokeDashoffset: 0, duration: 0.9 }, 2.7)
          .to(".jr-lane", { opacity: 0.8, duration: 0.6 }, 3.0)
          .set(".jr-truck-top", { opacity: 1 }, 2.4)
          .to(".jr-truck-top", { duration: 3.1, ease: "power1.inOut", motionPath: { path: route, align: route, alignOrigin: [0.5, 0.5], autoRotate: true } }, 2.4)
          // 3. Container onto the ship
          .set(".jr-shipcam", { opacity: 1 }, 5.5)
          .set(".jr-truck-container", { opacity: 0 }, 5.55)
          .set(S, { vis: 1 }, 5.55)
          .to(S, { lift: 1, duration: 0.5, ease: "power1.out" }, 5.6)
          .to(".jr-truck-top", { x: "+=1300", duration: 1.2, ease: "power2.in" }, 5.9)
          .to(".jr-white", { opacity: 0, duration: 1 }, 6.1)
          .to(".jr-ocean", { opacity: 1, duration: 1 }, 6.1)
          .to([".jr-road", ".jr-truck-top"], { opacity: 0, duration: 0.6 }, 6.3)
          .to(".jr-ship", { y: 0, duration: 1.4, ease: "power2.out" }, 6.2)
          .to(S, { x: 800, y: 541, r: -90, sx: 0.62, sy: 0.75, duration: 1.3, ease: "power2.inOut" }, 6.9)
          .to(S, { lift: 0, duration: 0.5, ease: "power1.in" }, 7.8)
          .to(".jr-shipcam", { scale: 0.36, y: -40, svgOrigin: "800 450", duration: 1.8, ease: "power1.inOut" }, 8.4)
          .to(".jr-wake", { opacity: 0.5, duration: 0.8 }, 8.6)
          .fromTo(".jr-ocean", { backgroundPosition: "0px 0px" }, { backgroundPosition: "0px 2600px", duration: 8 }, 6)
          // 4. Sky
          .to(".jr-clouds-low", { y: 150, duration: 1.6, ease: "power1.out" }, 10.2)
          .to(".jr-clouds-high", { y: 250, duration: 1.6, ease: "power1.out" }, 10.4)
          .to(".jr-shipcam", { opacity: 0, y: 200, duration: 1.2 }, 10.8)
          .to(".jr-haze", { opacity: 0.18, duration: 1 }, 10.6)
          .to(".jr-plane", { x: 780, rotation: 0, duration: 2.6, ease: "power2.out" }, 11.2)
          .to(".jr-clouds-low", { y: -350, duration: 2.6 }, 11.8)
          .to(".jr-clouds-high", { y: -900, duration: 2.6 }, 12)
          .to({}, { duration: 0.4 }, 14.4);
      }, section);

      cleanup = () => {
        window.removeEventListener("resize", fit);
        ctx.revert();
        if (lenis) {
          gsap.ticker.remove(raf);
          lenis.destroy();
        }
      };
    };
    const hasIdle = typeof window.requestIdleCallback === "function";
    const idleId = hasIdle ? window.requestIdleCallback(() => void init(), { timeout: 700 }) : window.setTimeout(() => void init(), 120);

    return () => {
      cancelled = true;
      if (hasIdle) window.cancelIdleCallback(idleId);
      else window.clearTimeout(idleId);
      cleanup();
    };
  }, []);

  return (
    <section ref={root} className="jr" data-tone="light" aria-label="LOGIPAY – von der Straße bis in die Luft">
      <div className="jr-white" />
      <div className="jr-ocean" />

      <svg className="jr-scene" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id="jr-cloud">
            <stop offset="0" stopColor="#fff" stopOpacity=".95" />
            <stop offset=".55" stopColor="#f4f6fb" stopOpacity=".75" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="jr-wake" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity=".7" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="jr-box" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fbfbfb" />
            <stop offset=".7" stopColor="#ececec" />
            <stop offset="1" stopColor="#d9d9d9" />
          </linearGradient>
          <linearGradient id="jr-roof" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fafafa" />
            <stop offset="1" stopColor="#e4e4e4" />
          </linearGradient>
          <linearGradient id="jr-cabpaint" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2c2c2e" />
            <stop offset=".45" stopColor="#141416" />
            <stop offset="1" stopColor="#060607" />
          </linearGradient>
          <linearGradient id="jr-glass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#8fa3b8" />
            <stop offset=".5" stopColor="#3b4856" />
            <stop offset="1" stopColor="#1d252e" />
          </linearGradient>
          <linearGradient id="jr-chrome" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f2f2f2" />
            <stop offset=".5" stopColor="#a7a7a7" />
            <stop offset="1" stopColor="#e0e0e0" />
          </linearGradient>
          <radialGradient id="jr-rim">
            <stop offset="0" stopColor="#d9d9d9" />
            <stop offset=".7" stopColor="#9a9a9a" />
            <stop offset="1" stopColor="#5d5d5d" />
          </radialGradient>
          <radialGradient id="jr-ground">
            <stop offset="0" stopColor="#000" stopOpacity=".28" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </radialGradient>
          <pattern id="jr-sideribs" x={38} y={0} width={14} height={140} patternUnits="userSpaceOnUse">
            <rect x={2} y={0} width={3} height={140} fill="#ffffff" />
            <rect x={5} y={0} width={2} height={140} fill="#cfcfcf" />
          </pattern>
          <pattern id="jr-topribs" x={0} y={0} width={12} height={40} patternUnits="userSpaceOnUse">
            <rect x={0} y={0} width={2} height={40} fill="#d4d4d4" />
          </pattern>
          <pattern id="jr-boxribs" x={0} y={0} width={30} height={10} patternUnits="userSpaceOnUse">
            <rect x={0} y={0} width={30} height={1} fill="rgba(0,0,0,.12)" />
          </pattern>
          <filter id="jr-blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="9" /></filter>
        </defs>

        {/* 1. Truck from the side */}
        <g className="jr-s1">
          <text className="jr-word" x={800} y={690} textAnchor="middle" fontSize={330} fontWeight={900} letterSpacing={-14} fill="#e9e6e0">LOGIPAY</text>
          <line x1={-3000} y1={700} x2={4600} y2={700} stroke="#dcd8d2" strokeWidth={1.5} />
          <g className="jr-truck-side" transform="translate(780 506)">
            <ellipse cx={350} cy={194} rx={400} ry={16} fill="url(#jr-ground)" />
            <g className="jr-trailer">
              {/* container */}
              <rect x={0} y={0} width={520} height={140} fill="url(#jr-box)" stroke="#c4c4c4" strokeWidth={2} />
              <rect x={38} y={7} width={480} height={124} fill="url(#jr-sideribs)" />
              <rect x={0} y={0} width={520} height={7} fill="#dadada" />
              <rect x={0} y={131} width={520} height={9} fill="#cdcdcd" />
              {/* rear doors with locking bars */}
              <rect x={0} y={0} width={34} height={140} fill="#e9e9e9" stroke="#c4c4c4" strokeWidth={2} />
              <line x1={10} y1={8} x2={10} y2={132} stroke="#9c9c9c" strokeWidth={3} />
              <line x1={24} y1={8} x2={24} y2={132} stroke="#9c9c9c" strokeWidth={3} />
              <rect x={6} y={70} width={8} height={14} rx={2} fill="#7d7d7d" />
              <rect x={20} y={70} width={8} height={14} rx={2} fill="#7d7d7d" />
              {/* chassis, underrun guard, landing gear, mudflap, marker lights */}
              <rect x={0} y={140} width={612} height={12} fill="#1a1a1a" />
              <rect x={-4} y={150} width={46} height={8} fill="#2a2a2a" />
              <rect x={-2} y={136} width={8} height={6} fill="#d83a2c" />
              <rect x={230} y={156} width={210} height={4} rx={2} fill="#8f8f8f" />
              <rect x={230} y={166} width={210} height={4} rx={2} fill="#8f8f8f" />
              <rect x={456} y={150} width={8} height={36} fill="#333" />
              <rect x={448} y={184} width={24} height={4} fill="#333" />
              <rect x={200} y={150} width={7} height={38} fill="#111" />
              {[120, 300, 480].map((x) => <rect key={x} x={x} y={134} width={9} height={4} rx={1} fill="#f2a33a" />)}
              <Wheel cx={70} />
              <Wheel cx={122} />
              <Wheel cx={174} />
            </g>
            <g className="jr-cab">
              {/* roof deflector */}
              <path d="M560 30 L562 6 Q610 -2 650 6 Q664 10 668 32 Z" fill="url(#jr-cabpaint)" />
              {/* cab body */}
              <path d="M556 30 L652 30 Q684 32 690 72 L696 124 L698 166 L556 166 Z" fill="url(#jr-cabpaint)" />
              <path d="M566 36 L648 36" stroke="#3a3a3e" strokeWidth={2} />
              {/* side window and door */}
              <path d="M604 44 L646 44 Q670 47 676 82 L604 82 Z" fill="url(#jr-glass)" />
              <path d="M612 48 L632 48 L612 78 Z" fill="#ffffff" opacity={0.18} />
              <path d="M598 40 L598 150 L680 150" fill="none" stroke="#000" strokeOpacity={0.55} strokeWidth={2} />
              <rect x={604} y={92} width={16} height={4} rx={2} fill="url(#jr-chrome)" />
              {/* mirror */}
              <rect x={688} y={46} width={6} height={30} rx={2} fill="#0b0b0b" />
              <path d="M676 56 L688 52" stroke="#0b0b0b" strokeWidth={3} />
              {/* steps, fuel tank, side skirt */}
              <rect x={578} y={140} width={22} height={4} fill="#3a3a3a" />
              <rect x={578} y={152} width={22} height={4} fill="#3a3a3a" />
              <rect x={622} y={136} width={46} height={22} rx={6} fill="url(#jr-chrome)" />
              {/* bumper and lights */}
              <rect x={684} y={140} width={18} height={26} rx={3} fill="#1e1e1e" />
              <rect x={692} y={126} width={8} height={10} rx={2} fill="#ffe8a3" />
              <rect x={690} y={40} width={6} height={4} rx={1} fill="#f2a33a" />
              <rect x={540} y={126} width={18} height={16} fill="#232323" />
              <Wheel cx={548} />
              <Wheel cx={612} />
              <Wheel cx={664} />
            </g>
          </g>
        </g>

        {/* 2. Road from above */}
        <g className="jr-road">
          <path className="jr-route" d="M -300 230 L 300 230 C 540 230 520 700 760 700 L 800 700" fill="none" stroke="#111" strokeWidth={112} />
          <path className="jr-road-ext" d="M 800 700 L 2000 700" fill="none" stroke="#111" strokeWidth={112} />
          <path className="jr-lane" d="M -300 230 L 300 230 C 540 230 520 700 760 700 L 2000 700" fill="none" stroke="#6a6a6a" strokeWidth={3} strokeDasharray="20 26" opacity={0} />
        </g>
        <g className="jr-truck-top" opacity={0}>
          <rect x={-122} y={-14} width={256} height={40} rx={6} fill="#000" opacity={0.28} filter="url(#jr-blur)" />
          <rect x={-130} y={-16} width={216} height={32} fill="#262626" />
          <g className="jr-truck-container"><TopContainer ox={-130} /></g>
          <rect x={86} y={-22} width={44} height={44} rx={7} fill="url(#jr-cabpaint)" />
          <rect x={90} y={-18} width={22} height={36} rx={4} fill="#1f1f22" stroke="#333" strokeWidth={1} />
          <rect x={117} y={-18} width={9} height={36} rx={2} fill="url(#jr-glass)" />
          <rect x={110} y={-28} width={7} height={6} rx={1} fill="#141414" />
          <rect x={110} y={22} width={7} height={6} rx={1} fill="#141414" />
          <rect x={127} y={-17} width={3} height={6} fill="#ffe8a3" />
          <rect x={127} y={11} width={3} height={6} fill="#ffe8a3" />
        </g>

        {/* 3. Ship */}
        <g className="jr-shipcam">
          <g className="jr-ship">
            <g className="jr-wake" opacity={0}>
              <path d="M 755 830 L 845 830 L 1060 1500 L 540 1500 Z" fill="url(#jr-wake)" />
              <path d="M 800 60 L 610 520 M 800 60 L 990 520" stroke="#fff" strokeOpacity=".35" strokeWidth={10} fill="none" filter="url(#jr-blur)" />
            </g>
            <path d="M 800 60 C 872 104 902 176 902 262 L 902 800 Q 902 834 868 834 L 732 834 Q 698 834 698 800 L 698 262 C 698 176 728 104 800 60 Z" fill="#1f252d" stroke="#3a434e" strokeWidth={5} />
            <circle cx={800} cy={128} r={9} fill="#3a434e" />
            {boxes.map((b) => b.empty
              ? <rect key={`${b.x}-${b.y}`} x={b.x} y={b.y} width={30} height={130} fill="#11161c" />
              : (
                <g key={`${b.x}-${b.y}`}>
                  <rect x={b.x} y={b.y} width={30} height={130} fill={b.fill} stroke="rgba(0,0,0,.25)" strokeWidth={1.5} />
                  <rect x={b.x + 2} y={b.y + 2} width={26} height={126} fill="url(#jr-boxribs)" />
                </g>
              ))}
            <rect x={716} y={752} width={168} height={54} rx={4} fill="#f2f2f2" />
            <rect x={726} y={764} width={148} height={6} fill="#8b99a8" />
            <rect x={726} y={780} width={148} height={6} fill="#8b99a8" />
          </g>
          <g className="jr-cshadow" opacity={0}><rect x={-105} y={-20} width={210} height={40} fill="#000" opacity={0.45} filter="url(#jr-blur)" /></g>
          <g className="jr-cfree" opacity={0}><TopContainer ox={-105} /></g>
        </g>

        {/* 4. Sky */}
        <g className="jr-clouds-low" transform="translate(0 2700)">{cloudsLow.map((c, i) => <circle key={i} cx={c.cx} cy={c.cy} r={c.r} fill="url(#jr-cloud)" />)}</g>
        <g className="jr-plane" transform="translate(-1100 450) scale(.8)">
          <g fill="#eceef2" stroke="#c5cad1" strokeWidth={2}>
            <path d="M 140 -30 L -110 -560 L -195 -560 L -70 -30 Z" />
            <path d="M 140 30 L -110 560 L -195 560 L -70 30 Z" />
            <path d="M -330 -28 L -430 -190 L -472 -190 L -420 -28 Z" />
            <path d="M -330 28 L -430 190 L -472 190 L -420 28 Z" />
          </g>
          <g fill="#dfe2e7" stroke="#b9bec6" strokeWidth={2}>
            <rect x={40} y={-220} width={92} height={38} rx={16} />
            <rect x={40} y={182} width={92} height={38} rx={16} />
            <rect x={-46} y={-400} width={92} height={38} rx={16} />
            <rect x={-46} y={362} width={92} height={38} rx={16} />
          </g>
          <path d="M -480 -12 L -300 -38 L 380 -38 Q 470 -32 494 0 Q 470 32 380 38 L -300 38 L -480 12 Z" fill="#f8f8f8" stroke="#c5cad1" strokeWidth={2} />
          <path d="M -300 0 L 420 0" stroke="#e2e5ea" strokeWidth={10} />
        </g>
        <g className="jr-clouds-high" transform="translate(0 2700)">{cloudsHigh.map((c, i) => <circle key={i} cx={c.cx} cy={c.cy} r={c.r} fill="url(#jr-cloud)" />)}</g>
        <rect className="jr-haze" x={-2000} y={-2000} width={6000} height={5000} fill="#fff" opacity={0} />
      </svg>

      <div className="jr-texts">
        <div className="jr-copy jr-hero is-on">{hero}</div>
        {scenes.map((scene, i) => (
          <div key={scene.title} className={`jr-copy jr-copy-${i + 1}`}>
            <span className="jr-kicker">{scene.kicker}</span>
            <h2 data-text={scene.title}>{scene.title}</h2>
            <p>{scene.text}</p>
          </div>
        ))}
      </div>

      <div className="jr-speed" aria-hidden="true"><b>0</b> km/h</div>
      <div className="jr-scroll" aria-hidden="true"><span /></div>
    </section>
  );
}
