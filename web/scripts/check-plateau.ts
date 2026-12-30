/**
 * Contrôle de la simulation du plateau, sans affichage :
 *   cd web && node scripts/check-plateau.ts
 *
 *  1. mécanique : calage, redémarrage, point de patinage, rapports refusés, frein de stationnement ;
 *  2. règles : barre renversée, trottoir monté, arrêt en marche arrière, deux essais, trois calages ;
 *  3. petite vitre : au créneau, la barre y passe juste avant le moment de braquer ;
 *  4. conduite : un pilote automatique fait les deux parcours en entier avec les pédales, le levier et le volant.
 */
import { Car, CLUTCH_DOWN, MIN_RADIUS, STEER_MAX, WHEEL_MAX, type Gear } from "../src/components/plateau/car.ts";
import { Coach, SIDE_GLASS } from "../src/components/plateau/coach.ts";
import { getPlan, type PlanId, type Sample } from "../src/components/plateau/plan.ts";
import { Exam, type RuleEvent } from "../src/components/plateau/rules.ts";

let bad = 0;
const ok = (name: string, cond: boolean, info = "") => {
  if (!cond) bad++;
  console.log(`${cond ? "ok  " : "NON "} ${name}${info ? ` (${info})` : ""}`);
};
type Pedals = [clutch: number, brake: number, gas: number];
const DT = 1 / 60;
const run = (c: Car, s: number, f: (t: number) => Pedals) => {
  for (let t = 0; t < s; t += DT) {
    const [clutch, brake, gas] = f(t);
    c.update(DT, { clutch, brake, gas });
  }
};
const started = (gear: Gear = 1) => {
  const c = new Car({ x: 0, y: 0, a: 0 });
  run(c, 0.4, () => [1, 1, 0]);
  c.startStop();
  run(c, 2, () => [1, 1, 0]);
  c.shift(gear);
  c.toggleEpb();
  c.takeEvents();
  return c;
};
const release = (c: Car, s: number, gas = 0, total = s + 2) => run(c, total, (t) => [Math.max(0, 1 - t / s), 0, gas]);

/* ───── 1. mécanique ───── */
console.log("Mécanique");
{
  let c = new Car();
  c.startStop();
  ok("ne démarre pas sans embrayage", !c.cranking && c.takeEvents().includes("needClutch"));
  c = new Car({ x: 1, y: 2, a: 0 });
  c.update(0, { clutch: 0, brake: 0, gas: 0 });
  ok("image de durée nulle : rien ne casse", [c.x, c.y, c.a, c.v, c.acc, c.w].every(Number.isFinite));
  c = started();
  ok("ralenti stable", Math.abs(c.rpm - 800) < 15 && c.v === 0, `${Math.round(c.rpm)} tr/min`);
  release(c, 0.3);
  ok("embrayage lâché d'un coup : calage", c.stalls === 1 && !c.running && c.stopped);
  run(c, 1, () => [1, 1, 0]);
  ok("après calage : embrayage enfoncé, le moteur repart", c.running, `${Math.round(c.rpm)} tr/min`);
  c = started();
  release(c, 2.5);
  ok("embrayage relâché doucement sans gaz : la voiture part", c.running && c.kmh > 6 && c.kmh < 8, `${c.kmh.toFixed(1)} km/h`);
  run(c, 2, () => [0, 0.6, 0]);
  ok("freiner sans débrayer : calage", c.stalls === 1);
  c = started();
  release(c, 1, 0.35, 3);
  ok("départ en 1 s avec un peu de gaz", c.running && c.kmh > 7, `${c.kmh.toFixed(1)} km/h`);
  c = started();
  run(c, 6, () => [0.57, 0, 0]);
  ok("au point de patinage : marche très lente", c.running && c.kmh > 2 && c.kmh < 7.2, `${c.kmh.toFixed(1)} km/h`);
  run(c, 2, () => [1, 0.5, 0]);
  ok("débrayé et freiné : arrêt sans caler", c.stopped && c.running);
  c = started(-1);
  release(c, 2.5);
  ok("marche arrière au ralenti", c.v < -1.5 && c.v > -2.3, `${(c.v * 3.6).toFixed(1)} km/h`);
  c = started();
  c.shift(0);
  run(c, 1, () => [0, 0, 0]);
  ok("point mort, embrayage relâché : rien ne bouge", c.v === 0 && c.running);
  ok("1re sans embrayage : refusée", !c.shift(1) && c.gear === 0);
  run(c, 0.5, () => [1, 0, 0]);
  ok("marche arrière sans lever la bague : refusée", !c.shift(-1, false));
  c = started();
  c.epb = true;
  release(c, 2.5, 0.25);
  ok("frein de stationnement : se desserre seul au départ", !c.epb && c.kmh > 4, `${c.kmh.toFixed(1)} km/h`);
  c = new Car();
  run(c, 1, () => [1, 0, 0]);
  c.toggleEpb();
  ok("frein de stationnement : pied sur le frein exigé", c.epb && c.takeEvents().includes("needBrake"));
  run(c, 0.4, () => [1, 0.6, 0]);
  run(c, 1, () => [1, 0, 0]);
  c.toggleEpb();
  ok("frein de stationnement : à un doigt, frein puis P dans la foulée", !c.epb);
  c.toggleEpb();
  run(c, 2.5, () => [1, 0, 0]);
  c.toggleEpb();
  ok("frein de stationnement : frein lâché depuis longtemps, refusé", c.epb);
  c = started();
  release(c, 1.5, 0.4, 4);
  run(c, 0.4, () => [1, 0, 0]);
  c.shift(2);
  run(c, 4, (t) => [Math.max(0, 1 - t / 0.7), 0, 0.4]);
  ok("passage en 2e", c.gear === 2 && c.running && c.kmh > 15, `${c.kmh.toFixed(0)} km/h, ${Math.round(c.rpm)} tr/min`);
  c = started();
  c.wheel = WHEEL_MAX;
  const y0: number[] = [];
  run(c, 30, () => [0.5, 0, 0]);
  for (let t = 0; t < 14; t += DT) { c.update(DT, { clutch: 0.5, brake: 0, gas: 0 }); y0.push(c.y); }
  const d = Math.max(...y0) - Math.min(...y0);
  ok("braquage à fond : rayon de la 308", Math.abs(d / 2 - MIN_RADIUS) < 0.05, `${(d / 2).toFixed(2)} m à l'essieu arrière`);
}

/* ───── 2. règles ───── */
console.log("Règles");
/** Glisse la voiture le long d'un tracé, sans mécanique : seules les règles travaillent. */
function slide(e: Exam, c: Car, path: Sample[], v = 1.5) {
  const ev: RuleEvent[] = [];
  for (let i = 0; i < path.length; i++) {
    Object.assign(c, { x: path[i].x, y: path[i].y, a: path[i].a, v: path[i].dir * v });
    ev.push(...e.update(0.05 / v, c));
  }
  c.v = 0;
  for (let i = 0; i < 30; i++) ev.push(...e.update(DT, c));
  return ev;
}
for (const id of ["examen", "entrainement"] as PlanId[]) {
  const plan = getPlan(id), c = new Car(plan.steps[0].path[0]), e = new Exam(plan, "examen", c);
  for (const s of plan.steps) slide(e, c, s.path);
  ok(`tracé ${id} : réussi sans faute`, e.over === "passed" && !e.faults.length, `étape ${e.index + 1}/${plan.steps.length} ${e.faults.map((f) => f.fault)}`);
}
{
  const plan = getPlan("examen");
  const at = (id: string) => plan.steps.findIndex((s) => s.id === id);
  let c = new Car(plan.steps[at("garage")].path[0]), e = new Exam(plan, "examen", c, at("garage"));
  slide(e, c, plan.steps[at("garage")].path.map((p) => ({ ...p, y: p.y + 0.6 })));
  ok("barre du garage touchée : éliminé", e.over === "failed" && e.faults[0].fault === "bar");
  c = new Car(plan.steps[1].path[0]);
  e = new Exam(plan, "guide", c, 1);
  const ev = slide(e, c, plan.steps[1].path.map((p) => ({ ...p, x: p.x + 1.3 })));
  ok("trottoir monté : faute, l'entraînement continue", ev.some((x) => x.type === "fault" && x.fault === "kerb") && !e.over);
  c = new Car(plan.steps[1].path[0]);
  e = new Exam(plan, "examen", c, 1);
  slide(e, c, plan.steps[1].path.slice(0, 200));
  for (let i = 0; i < 60; i++) e.update(DT, c);
  ok("arrêt en marche arrière : premier essai raté", e.fault === "stopped" && !e.over);
  e.retry(c);
  slide(e, c, plan.steps[1].path.slice(0, 200));
  for (let i = 0; i < 60; i++) e.update(DT, c);
  ok("second essai raté : éliminé", e.over === "failed");
  c = new Car(plan.steps[0].path[0]);
  e = new Exam(plan, "examen", c);
  c.stalls += 3;
  e.update(DT, c);
  ok("trois calages : inapte", e.over === "failed" && e.faults[0].fault === "stalls");
}

/* ───── 3. conduite ───── */
console.log("Conduite");
/** Suit un tracé avec les vraies commandes : volant à 1,2 tour/s au plus, départs et arrêts à l'embrayage. */
function pilot(id: PlanId) {
  const plan = getPlan(id), c = new Car(plan.steps[0].path[0]), e = new Exam(plan, "examen", c);
  let clutch = 1, time = 0, worst = 0, stopIn = "";
  const log: string[] = [];
  const tick = (cl: number, br: number, gas = 0) => {
    clutch = cl;
    c.update(DT, { clutch: cl, brake: br, gas });
    for (const x of e.update(DT, c)) if (x.type === "fault") log.push(`${plan.steps[e.index].id}:${x.fault}`);
    time += DT;
  };
  for (let i = 0; i < 30; i++) tick(1, 1);
  c.startStop();
  for (let i = 0; i < 90; i++) tick(1, 1);
  for (const [n, s] of plan.steps.entries()) {
    const runs: Sample[][] = [];
    for (const p of s.path) (runs.length && runs[runs.length - 1][0].dir === p.dir ? runs[runs.length - 1] : (runs.push([]), runs[runs.length - 1])).push(p);
    for (const r of runs) {
      const dir = r[0].dir;
      while (!c.stopped) tick(1, 0.6);
      c.shift(dir as Gear);
      if (c.epb) c.toggleEpb();
      let i = 0;
      const t0 = time;
      for (;;) {
        while (i < r.length - 1 && Math.hypot(r[i + 1].x - c.x, r[i + 1].y - c.y) <= Math.hypot(r[i].x - c.x, r[i].y - c.y)) i++;
        const left = (r.length - 1 - i) * 0.05, p = r[i], q = r[Math.min(r.length - 1, i + 3)];
        const ex = c.x - p.x, ey = c.y - p.y, off = -ex * Math.sin(p.a) + ey * Math.cos(p.a), th = Math.atan2(Math.sin(c.a - p.a), Math.cos(c.a - p.a));
        worst = Math.max(worst, Math.abs(off));
        const k = q.k - 0.5 * off - 1.1 * dir * th, target = (Math.atan(k * 2.675) / STEER_MAX) * WHEEL_MAX;
        const dw = Math.max(-WHEEL_MAX, Math.min(WHEEL_MAX, target)) - c.wheel;
        c.turn(Math.sign(dw) * Math.min(Math.abs(dw), 7.5 * DT));
        const wait = Math.abs(dw) > 1.2;
        if (left < 0.06 || time - t0 > 90) break;
        const v = Math.abs(c.v), want = wait ? 0 : Math.min(1.5, Math.sqrt(2 * 0.5 * left));
        if (want === 0) tick(1, 0.6);
        else if (v > want + 0.15) tick(0.8, Math.min(0.5, (v - want) * 0.8));
        else tick(Math.max(0.5, Math.min(0.66, 0.6 - (want - v) * 0.12)), 0);
      }
      if (time - t0 > 90) stopIn ||= s.id;
      while (!c.stopped) tick(1, 0.7);
    }
    while (Math.abs(c.wheel) > 0.05 && s.id === "creneau") { c.turn(-Math.sign(c.wheel) * Math.min(Math.abs(c.wheel), 7.5 * DT)); tick(1, 1); }
    for (let i = 0; i < 40; i++) tick(1, 1);
    if (!e.over && e.index <= n) stopIn ||= s.id;
    if (e.over || stopIn) break;
  }
  ok(`parcours ${id} conduit en entier`, e.over === "passed" && !stopIn, `${Math.floor(time / 60)} min ${Math.round(time % 60)} s, ${c.stalls} calage, écart maxi ${(worst * 100).toFixed(0)} cm${stopIn ? `, bloqué à ${stopIn} x=${c.x.toFixed(2)} y=${c.y.toFixed(2)} a=${((c.a * 180) / Math.PI).toFixed(0)}` : ""}${log.length ? `, ${log}` : ""}`);
  void clutch;
}
/* ───── repère du créneau : vitres arrière droites ───── */
{
  const plan = getPlan("examen"), n = plan.steps.findIndex((s) => s.id === "creneau"), p0 = plan.steps[n].path[0], { small, middle } = SIDE_GLASS;
  const at = (ahead: number) => {
    const c = new Car({ x: p0.x + ahead, y: p0.y, a: p0.a }), e = new Exam(plan, "guide", c, n), h = new Coach();
    return { s: h.sight(c, e)!, steer: h.steer(c, e)[0], text: h.measure(c, e)?.text[0] ?? "", hit: !!h.measure(c, e)?.hit };
  };
  const now = at(0), soon = at(1.2), far = at(2.2);
  ok("créneau : au moment de braquer, la barre est au milieu de la vitre arrière", now.s > middle[0] && now.s < middle[1] && now.hit && now.steer === "à fond à droite", `x = ${now.s.toFixed(2)} m, « ${now.text} »`);
  ok("créneau : 1,2 m plus tôt, elle est dans la petite vitre, volant droit", soon.s > small[0] && soon.s < small[1] && !soon.hit && soon.steer === "droit", `x = ${soon.s.toFixed(2)} m, « ${soon.text} »`);
  ok("créneau : encore plus loin, elle n'y est pas encore", far.s < small[0] && far.steer === "droit", `x = ${far.s.toFixed(2)} m`);
  const path = plan.steps[n].path, turn = path.findIndex((s) => Math.sign(s.k) !== Math.sign(p0.k)), on = (i: number) => {
    const c = new Car(path[i]), e = new Exam(plan, "guide", c, n);
    const h = new Coach();
    return `${h.measure(c, e)?.text[0]} / ${h.steer(c, e)[0]}`;
  };
  ok("créneau : contre-braquage annoncé au bon moment, pas avant", /^Maintenant tout à gauche.* à fond à gauche$/.test(on(turn)) && /^Garde tout à droite.* à fond à droite$/.test(on(Math.round(turn * 0.8))), `« ${on(turn)} »`);
  ok("créneau : à la fin, la voiture est alignée sur la ligne jaune", /^Aligné sur la ligne jaune.* droit$/.test(on(path.length - 1)));
  const c = new Car({ x: p0.x - 1, y: p0.y - 0.6, a: 0.4 });
  ok("créneau : une fois la voiture tournée, le conseil s'efface", new Coach().sight(c, new Exam(plan, "guide", c, n)) === null);
}
pilot("examen");
pilot("entrainement");
void CLUTCH_DOWN;

console.log(bad ? `${bad} contrôle(s) en échec` : "Tout est bon");
process.exit(bad ? 1 : 0);
