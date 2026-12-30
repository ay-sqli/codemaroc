"use client";

import { useEffect, useRef, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import { BITE, type Car, type Gear } from "./car";
import { GATE } from "./cabin";

/** Commandes tactiles, lues par la boucle de simulation à chaque image. */
export class Hands {
  clutch = 0;
  brake = 0;
  gas = 0;
  /** Pommeau tenu : position dans la grille ; sinon null. */
  knob: [number, number] | null = null;
  ringUp = false;
  press(kind: "clutch" | "brake" | "gas", v: number) { this[kind] = Math.min(1, Math.max(0, v)); }
  hold(knob: [number, number], ring: boolean) { this.knob = knob; this.ringUp = ring; }
  release() { this.knob = null; this.ringUp = false; }
}
type Paint = { current: Set<() => void> };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const TRACK = 128;
/** Haut de la pédale laissé libre pour son nom. */
const NAME = 15;

/** Pédale : poser le doigt et glisser vers le haut pour enfoncer. L'embrayage reste où on le laisse. */
/** Volant tactile, quand le vrai n'est pas à l'écran (tête tournée, vue extérieure) : les mains restent dessus. */
export function HandWheel({ car, paint, label }: { car: RefObject<Car | null>; paint: Paint; label: string }) {
  const rim = useRef<HTMLDivElement>(null), grab = useRef<{ id: number; a: number } | null>(null);
  useEffect(() => {
    const draw = () => {
      if (rim.current && car.current) rim.current.style.transform = `rotate(${-car.current.wheel}rad)`;
    };
    const all = paint.current;
    all.add(draw);
    return () => void all.delete(draw);
  }, [car, paint]);
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2;
    return { a: Math.atan2(-y, x), d: Math.hypot(x, y) / (b.width / 2) };
  };
  const drop = (e: PointerEvent) => { if (grab.current?.id === e.pointerId) grab.current = null; };
  return (
    <div
      role="img"
      aria-label={label}
      className="grid size-[146px] touch-none select-none place-items-center rounded-full bg-black/35"
      onPointerDown={(e) => {
        e.preventDefault();
        if (grab.current) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        grab.current = { id: e.pointerId, a: at(e).a };
      }}
      onPointerMove={(e) => {
        const g = grab.current;
        if (g?.id !== e.pointerId) return;
        const p = at(e), d = Math.atan2(Math.sin(p.a - g.a), Math.cos(p.a - g.a));
        g.a = p.a;
        if (p.d > 0.22) car.current?.turn(d * 1.5);
      }}
      onPointerUp={drop}
      onPointerCancel={drop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={rim} className="pointer-events-none size-full">
        <svg viewBox="-73 -73 146 146" className="size-full" aria-hidden>
          <circle r="62" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="15" />
          <circle r="62" fill="none" stroke="#1b1f24" strokeWidth="12" />
          <path d="M-57 4H57M0 8V57" stroke="#1b1f24" strokeWidth="11" />
          <rect x="-24" y="-16" width="48" height="36" rx="12" fill="#1b1f24" stroke="#fff" strokeOpacity=".5" />
          <rect x="-4" y="-69.5" width="8" height="15" rx="2" fill="#ff3048" />
        </svg>
      </div>
    </div>
  );
}

export function Pedal({ kind, label, hands, sticky, zone, glow, paint }: { kind: "clutch" | "brake" | "gas"; label: string; hands: RefObject<Hands>; sticky: boolean; zone: boolean; glow: boolean; paint: Paint }) {
  const drag = useRef<{ y: number; from: number; t: number; far: number } | null>(null);
  const plate = useRef<HTMLDivElement>(null), fill = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const draw = () => {
      const v = hands.current[kind];
      if (plate.current) plate.current.style.transform = `translateY(${-v * (TRACK - 46 - NAME)}px)`;
      if (fill.current) fill.current.style.height = `${v * (TRACK - NAME)}px`;
    };
    const all = paint.current;
    all.add(draw);
    return () => void all.delete(draw);
  }, [hands, kind, paint]);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const from = kind === "clutch" ? hands.current.clutch : kind === "brake" ? 0.3 : 0.12;
    drag.current = { y: e.clientY, from, t: performance.now(), far: 0 };
    hands.current.press(kind, from);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dy = d.y - e.clientY;
    d.far = Math.max(d.far, Math.abs(dy));
    hands.current.press(kind, d.from + dy / (TRACK - 38 - NAME));
  };
  const up = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    if (kind !== "clutch") hands.current.press(kind, 0);
    // Un simple appui sur l'embrayage l'enfonce à fond.
    else if (d.far < 6 && performance.now() - d.t < 260) hands.current.press("clutch", 1);
    else if (!sticky) hands.current.press("clutch", 0);
  };
  return (
    <div
      role="slider"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={0}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative touch-none select-none overflow-hidden rounded-[14px] border ${glow ? "plateau-glow border-[#ffd24a]" : "border-white/25"} bg-black/45`}
      style={{ width: kind === "gas" ? 54 : 62, height: TRACK }}
    >
      <div ref={fill} className={`absolute inset-x-0 bottom-0 ${kind === "clutch" ? "bg-sky-400/35" : kind === "brake" ? "bg-red-500/40" : "bg-emerald-400/35"}`} />
      {zone && <div className="absolute inset-x-0 border-y border-dashed border-amber-300 bg-amber-300/25" style={{ bottom: (BITE - 0.18) * (TRACK - NAME), height: 0.18 * (TRACK - NAME) }} />}
      <div ref={plate} className="absolute inset-x-[7px] bottom-[5px] h-9 rounded-[9px] border border-white/60 bg-gradient-to-b from-[#e8ecef] to-[#9aa3aa] shadow-md">
        <div className="mx-auto mt-[8px] grid w-3/5 gap-[4px]">{[0, 1, 2].map((i) => <span key={i} className="h-[3px] rounded bg-black/45" />)}</div>
      </div>
      <span className="pointer-events-none absolute inset-x-0 top-1 text-center text-[10.5px] font-bold leading-none tracking-tight text-white [text-shadow:0_1px_2px_#000]">{label}</span>
    </div>
  );
}

const PW = 138, PH = 128, CX = 34, CY = 36, OX = 52, OY = 58;
const px = (gx: number) => OX + gx * CX, py = (gy: number) => OY - gy * CY;
const at = (gx: number, gy: number): Gear => {
  const c = Math.round(gx);
  if (Math.abs(gy) < 0.5) return 0;
  if (c < 0) return -1;
  return (gy > 0 ? c * 2 + 1 : c * 2 + 2) as Gear;
};

/**
 * Levier à six rapports. Pour la marche arrière, saisir la bague dorée sous le pommeau, puis à gauche et en avant.
 * `target` : rapport conseillé, son chemin est dessiné depuis `gear`, le rapport en place.
 */
export function GearGate({ car, hands, label, glow, target, gear, paint, onShift }: { car: RefObject<Car | null>; hands: RefObject<Hands>; label: string; glow: boolean; target?: Gear; gear: Gear; paint: Paint; onShift: () => void }) {
  const pad = useRef<HTMLDivElement>(null), knob = useRef<SVGGElement>(null), ring = useRef<SVGRectElement>(null);
  const drag = useRef<{ x: number; y: number; gx: number; gy: number; ring: boolean; stuck: boolean; told: boolean } | null>(null);
  useEffect(() => {
    let gx = 1, gy = 0;
    const draw = () => {
      const [tx, ty] = hands.current.knob ?? GATE[car.current?.gear ?? 0];
      gx += (tx - gx) * 0.45;
      gy += (ty - gy) * 0.45;
      knob.current?.setAttribute("transform", `translate(${px(gx)} ${py(gy)})`);
      ring.current?.setAttribute("fill", hands.current.ringUp ? "#ffd24a" : "#c9a24a");
      ring.current?.setAttribute("y", hands.current.ringUp ? "13" : "16");
    };
    const all = paint.current;
    all.add(draw);
    return () => void all.delete(draw);
  }, [car, hands, paint]);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const b = pad.current!.getBoundingClientRect(), [gx, gy] = GATE[car.current?.gear ?? 0];
    const x = ((e.clientX - b.left) / b.width) * PW, y = ((e.clientY - b.top) / b.height) * PH;
    const onRing = Math.abs(x - px(gx)) < 30 && y > py(gy) + 11 && y < py(gy) + 46;
    drag.current = { x: e.clientX, y: e.clientY, gx, gy, ring: onRing || gx < 0, stuck: false, told: false };
    hands.current.hold([gx, gy], drag.current.ring);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current, c = car.current;
    if (!d || !c) return;
    const k = hands.current.knob!;
    const far = d.gx + (e.clientX - d.x) / CX;
    let gx = clamp(far, d.ring ? -1 : 0, 2), gy = clamp(d.gy - (e.clientY - d.y) / CY, -1, 1);
    // La grille : on change de colonne au point mort, et on avance ou recule seulement dans une colonne.
    if (Math.abs(k[1]) > 0.3) gx = Math.round(k[0]);
    else if (Math.abs(gx - Math.round(gx)) > 0.2) gy = clamp(gy, -0.25, 0.25);
    else if (Math.abs(gy) > 0.3) gx = Math.round(gx);
    if (c.gear === 0 && gy > 0.25) {
      // Bague levée, le doigt vise R : une glissade en diagonale n'accroche pas la première au passage.
      if (d.ring && far < -0.15) {
        gx = far < -0.5 ? -1 : 0;
        if (gx === 0) gy = Math.min(gy, 0.6);
      }
      // Le doigt est sur R sans la bague : le levier bute, et on dit pourquoi au lieu de passer la première.
      if (!d.ring && far < -0.6) {
        gy = 0.25;
        if (!d.told) c.shift(-1, false);
        d.told = true;
      }
    }
    if (gx < -0.5 && gy < 0) gy = 0;
    if (d.stuck) {
      if (Math.abs(gy) < 0.35) d.stuck = false;
      else gy = Math.sign(gy) * 0.42;
    }
    const want = Math.abs(gy) > 0.7 ? at(gx, gy) : Math.abs(gy) < 0.4 ? 0 : c.gear;
    if (want !== c.gear && !d.stuck) {
      if (c.shift(want, d.ring)) onShift();
      else {
        d.stuck = true;
        gy = Math.sign(gy) * 0.42;
      }
    }
    hands.current.hold([gx, gy], d.ring);
  };
  const up = () => {
    drag.current = null;
    hands.current.release();
  };
  const [fx, fy] = GATE[gear], [tx, ty] = GATE[target ?? gear], way = target !== undefined && target !== gear;
  return (
    <div
      ref={pad}
      role="group"
      aria-label={label}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
      className={`touch-none select-none rounded-[18px] border ${glow ? "plateau-glow border-[#ffd24a]" : "border-white/25"} bg-black/45`}
      style={{ width: PW, height: PH }}
    >
      <svg viewBox={`0 0 ${PW} ${PH}`} width={PW} height={PH} aria-hidden>
        <g stroke="#ffffff" strokeOpacity=".5" strokeWidth="5" strokeLinecap="round" fill="none">
          <path d={`M${px(-1)} ${py(1)}V${py(0)}H${px(2)}M${px(0)} ${py(1)}V${py(-1)}M${px(1)} ${py(1)}V${py(-1)}M${px(2)} ${py(1)}V${py(-1)}`} />
        </g>
        {way && <path className="plateau-way" d={`M${px(fx)} ${py(fy)}V${py(0)}H${px(tx)}V${py(ty)}`} fill="none" stroke="#ffd24a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />}
        <g fill="#fff" fontSize="13" fontWeight="800" textAnchor="middle">
          {([[-1, 1, "R"], [0, 1, "1"], [1, 1, "3"], [2, 1, "5"], [0, -1, "2"], [1, -1, "4"], [2, -1, "6"]] as const).map(([x, y, n]) => (
            <text key={n} x={px(x)} y={py(y) + (y > 0 ? -7 : 17)} fill={way && x === tx && y === ty ? "#ffd24a" : undefined}>{n}</text>
          ))}
        </g>
        <g ref={knob} transform={`translate(${px(1)} ${py(0)})`}>
          {way && target === -1 && <rect className="plateau-way" x="-17" y="12" width="34" height="17" rx="8" fill="none" stroke="#ffd24a" strokeWidth="2.5" />}
          <rect ref={ring} x="-12" y="16" width="24" height="9" rx="4" fill="#c9a24a" stroke="#00000066" />
          <circle r="17" fill="#17191c" stroke="#d9dee2" strokeWidth="2" />
          <path d="M-7 5V-5M0 5V-5M7 5V-5M-7 0H7" stroke="#d9dee2" strokeWidth="1.6" fill="none" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Appui sur un bouton, même quand un autre doigt est déjà posé (frein tenu, main au volant) : dans ce cas le
 * téléphone n'envoie pas de « click ». On agit au lever du doigt ; le clic qui suit parfois est ignoré, et celui du
 * clavier ou d'un lecteur d'écran, qui vient seul, compte.
 */
export function useTap(act: () => void) {
  const id = useRef<number | null>(null), at = useRef(-1e9);
  return {
    onPointerDown: (e: PointerEvent) => { if (e.button === 0) id.current = e.pointerId; },
    onPointerCancel: () => { id.current = null; },
    onPointerUp: (e: PointerEvent) => {
      if (id.current !== e.pointerId) return;
      id.current = null;
      const b = e.currentTarget.getBoundingClientRect(), far = 16;
      if (e.clientX < b.left - far || e.clientX > b.right + far || e.clientY < b.top - far || e.clientY > b.bottom + far) return;
      at.current = e.timeStamp;
      act();
    },
    onClick: (e: MouseEvent) => { if (e.timeStamp - at.current > 700) act(); },
  };
}

/** Bouton rond du poste de conduite. */
export function RoundButton({ label, children, onClick, active, glow, size = 46, tone = "bg-black/50" }: { label: string; children: ReactNode; onClick: () => void; active?: boolean; glow?: boolean; size?: number; tone?: string }) {
  const tap = useTap(onClick);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      {...tap}
      onContextMenu={(e) => e.preventDefault()}
      className={`grid shrink-0 touch-none select-none place-items-center rounded-full border text-white ${glow ? "plateau-glow border-[#ffd24a]" : "border-white/30"} ${active ? "bg-white/90 !text-[#17191c]" : tone}`}
      style={{ width: size, height: size }}
    >
      {children}
    </button>
  );
}
