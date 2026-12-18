"use client";

import { useEffect, useRef } from "react";

/*
 * Scroll story: truck (side) → truck on a road (top view) → container onto a ship → plane above the clouds.
 * Everything is drawn in SVG; GSAP ScrollTrigger pins the stage and scrubs one timeline with the scroll.
 */

const scenes = [
  { kicker: "Straße", title: "Jede Tour. Ein Portal.", text: "Disposition, Fahrer-App und Lohnvorbereitung für Transportunternehmen." },
  { kicker: "Disposition", title: "Touren live verfolgen", text: "Fahrer, Fahrzeuge und Aufträge pro Kalenderwoche planen – mit GPS und Lenkzeiten." },
  { kicker: "Belege & Lohn", title: "Alles kommt an", text: "Tankbelege per Foto, Zuschläge und Spesen landen automatisch in den Lohnwerten." },
  { kicker: "Überblick", title: "Ihr Betrieb von oben", text: "Ein Klick erzeugt den DATEV-Export für Ihr Steuerbüro." },
] as const;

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

const sideRibs = Array.from({ length: 36 }, (_, i) => 14 + i * 14);
const topRibs = Array.from({ length: 17 }, (_, i) => 12 + i * 12);
const wheelsX = [70, 122, 174, 548, 602, 664];

function TopContainer({ ox }: { ox: number }) {
  return (
    <>
      <rect x={ox} y={-20} width={210} height={40} fill="#f3f3f3" stroke="#c8c8c8" strokeWidth={2} />
      {topRibs.map((x) => <line key={x} x1={ox + x} y1={-18} x2={ox + x} y2={18} stroke="#dadada" strokeWidth={2} />)}
    </>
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

export function JourneySection() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = root.current;
    if (!section) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cleanup = () => {};
    let cancelled = false;

    (async () => {
      const [{ gsap }, { ScrollTrigger }, { MotionPathPlugin }] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
        import("gsap/MotionPathPlugin"),
      ]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger, MotionPathPlugin);

      const q = <T extends Element = SVGElement>(s: string) => section.querySelector<T>(s)!;
      const svg = q<SVGSVGElement>(".jr-scene");
      const ocean = q<HTMLDivElement>(".jr-ocean");
      ocean.style.backgroundImage = `url(${oceanTile()})`;

      const fit = () => {
        const portrait = section.clientWidth / section.clientHeight < 1;
        svg.setAttribute("viewBox", portrait ? "300 0 1000 900" : "0 0 1600 900");
        svg.setAttribute("preserveAspectRatio", portrait ? "xMidYMid meet" : "xMidYMid slice");
      };
      fit();
      window.addEventListener("resize", fit);

      const texts = Array.from(section.querySelectorAll<HTMLElement>(".jr-copy"));
      const showText = (index: number) => {
        texts.forEach((el, i) => el.classList.toggle("is-on", i === index));
        section.dataset.tone = index >= 2 ? "dark" : "light";
        if (!reduced && index >= 0) glitch(texts[index]?.querySelector("h2") ?? null);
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

        const tl = gsap.timeline({
          defaults: { ease: "none" },
          onUpdate: render,
          scrollTrigger: { trigger: section, start: "top top", end: "+=9000", scrub: 1, pin: true, anticipatePin: 1 },
        });

        tl.call(showText, [-1], 0.01)
          .call(showText, [0], 0.6)
          // 1. Side view
          .fromTo(".jr-truck-side", { x: -900, y: 366 }, { x: 454, y: 366, duration: 2, ease: "power2.out" }, 0)
          .fromTo(".jr-wheel", { rotation: 0 }, { rotation: 900, transformOrigin: "50% 50%", duration: 2, ease: "power2.out" }, 0)
          .to(".jr-truck-side", { x: 1500, duration: 1, ease: "power2.in" }, 2.1)
          .to(".jr-wheel", { rotation: "+=720", duration: 1, ease: "power2.in" }, 2.1)
          .to(".jr-s1", { opacity: 0, duration: 0.5 }, 2.6)
          // 2. Top view, road
          .to(route, { strokeDashoffset: 0, duration: 1.1 }, 2.4)
          .to(ext, { strokeDashoffset: 0, duration: 0.9 }, 3.2)
          .to(".jr-lane", { opacity: 0.8, duration: 0.6 }, 3.6)
          .set(".jr-truck-top", { opacity: 1 }, 2.9)
          .call(showText, [1], 3.0)
          .to(".jr-truck-top", { duration: 2.6, ease: "power1.inOut", motionPath: { path: route, align: route, alignOrigin: [0.5, 0.5], autoRotate: true } }, 2.9)
          // 3. Container onto the ship
          .set(".jr-shipcam", { opacity: 1 }, 5.5)
          .set(".jr-truck-container", { opacity: 0 }, 5.55)
          .set(S, { vis: 1 }, 5.55)
          .to(S, { lift: 1, duration: 0.5, ease: "power1.out" }, 5.6)
          .to(".jr-truck-top", { x: "+=1300", duration: 1.2, ease: "power2.in" }, 5.9)
          .to(".jr-white", { opacity: 0, duration: 1 }, 6.1)
          .to(".jr-ocean", { opacity: 1, duration: 1 }, 6.1)
          .to([".jr-road", ".jr-truck-top"], { opacity: 0, duration: 0.6 }, 6.3)
          .call(showText, [2], 6.6)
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
          .call(showText, [3], 11.4)
          .to(".jr-plane", { x: 780, rotation: 0, duration: 2.6, ease: "power2.out" }, 11.2)
          .to(".jr-clouds-low", { y: -350, duration: 2.6 }, 11.8)
          .to(".jr-clouds-high", { y: -900, duration: 2.6 }, 12)
          .to({}, { duration: 0.4 }, 14.4);
      }, section);

      cleanup = () => {
        window.removeEventListener("resize", fit);
        ctx.revert();
      };
    })();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, []);

  return (
    <section ref={root} className="jr" data-tone="light" aria-label="Von der Straße bis in die Luft">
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
          <filter id="jr-blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="9" /></filter>
        </defs>

        {/* 1. Truck from the side */}
        <g className="jr-s1">
          <line x1={-3000} y1={560} x2={4600} y2={560} stroke="#d3cfc9" strokeWidth={2} />
          <g className="jr-truck-side" transform="translate(-900 366)">
            <ellipse cx={346} cy={196} rx={370} ry={8} fill="#000" opacity={0.08} />
            <rect x={0} y={0} width={520} height={140} fill="#ececec" stroke="#bdbdbd" strokeWidth={2} />
            <g stroke="#d2d2d2" strokeWidth={2}>{sideRibs.map((x) => <line key={x} x1={x} y1={4} x2={x} y2={136} />)}</g>
            <rect x={0} y={140} width={612} height={12} fill="#1c1c1c" />
            <rect x={20} y={152} width={200} height={8} fill="#2a2a2a" />
            <rect x={530} y={126} width={36} height={16} fill="#222" />
            <path d="M560 30 L640 30 Q680 30 688 70 L694 120 L694 166 L560 166 Z" fill="#121212" />
            <path d="M604 44 L640 44 Q666 46 672 80 L604 80 Z" fill="#3b4652" />
            <rect x={684} y={132} width={14} height={22} rx={3} fill="#2b2b2b" />
            {wheelsX.map((cx) => (
              <g key={cx} transform={`translate(${cx} 170)`}>
                <g className="jr-wheel">
                  <circle r={24} fill="#111" />
                  <circle r={12} fill="#8a8a8a" />
                  <rect x={-2} y={-11} width={4} height={22} fill="#333" />
                  <rect x={-11} y={-2} width={22} height={4} fill="#333" />
                </g>
              </g>
            ))}
          </g>
        </g>

        {/* 2. Road from above */}
        <g className="jr-road">
          <path className="jr-route" d="M -300 230 L 300 230 C 540 230 520 700 760 700 L 800 700" fill="none" stroke="#111" strokeWidth={112} />
          <path className="jr-road-ext" d="M 800 700 L 2000 700" fill="none" stroke="#111" strokeWidth={112} />
          <path className="jr-lane" d="M -300 230 L 300 230 C 540 230 520 700 760 700 L 2000 700" fill="none" stroke="#5a5a5a" strokeWidth={3} strokeDasharray="20 26" opacity={0} />
        </g>
        <g className="jr-truck-top" opacity={0}>
          <rect x={-130} y={-16} width={216} height={32} fill="#262626" />
          <g className="jr-truck-container"><TopContainer ox={-130} /></g>
          <rect x={86} y={-22} width={44} height={44} rx={7} fill="#141414" />
          <rect x={117} y={-18} width={8} height={36} rx={2} fill="#44515f" />
          <rect x={110} y={-27} width={7} height={5} fill="#141414" />
          <rect x={110} y={22} width={7} height={5} fill="#141414" />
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
                  {Array.from({ length: 12 }, (_, i) => <line key={i} x1={b.x + 2} y1={b.y + 10 + i * 10} x2={b.x + 28} y2={b.y + 10 + i * 10} stroke="rgba(0,0,0,.12)" strokeWidth={1} />)}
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
        {scenes.map((scene, i) => (
          <div key={scene.title} className={`jr-copy jr-copy-${i}`}>
            <span className="jr-kicker">{scene.kicker}</span>
            <h2 data-text={scene.title}>{scene.title}</h2>
            <p>{scene.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
