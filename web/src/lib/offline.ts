"use client";

import { useSyncExternalStore } from "react";
import { asset } from "./base";

/**
 * Mode hors ligne (app installée sur l'écran d'accueil) : service worker public/sw.js,
 * généré au build par scripts/offline-build.mjs à partir de scripts/sw-template.js.
 */

/* ───────────── Réseau ───────────── */

function subscribeOnline(l: () => void) {
  window.addEventListener("online", l);
  window.addEventListener("offline", l);
  return () => {
    window.removeEventListener("online", l);
    window.removeEventListener("offline", l);
  };
}

/** false quand le téléphone n'a plus de réseau. */
export function useOnline() {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

/* ───────────── Installation sur l'écran d'accueil ───────────── */

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let installPrompt: InstallPrompt | null = null;
const installListeners = new Set<() => void>();
const emitInstall = () => installListeners.forEach((l) => l());

/** Ouverte depuis l'icône de l'écran d'accueil (et non dans un onglet du navigateur). */
export function isStandalone() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function isIOS() {
  if (typeof navigator === "undefined") return false;
  // iPadOS se présente comme un Mac : on le reconnaît à l'écran tactile.
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** Bouton « Installer » d'Android / Chrome (absent sur iPhone : l'installation passe par le menu Partager). */
export function useInstallPrompt() {
  return useSyncExternalStore(
    (l) => {
      installListeners.add(l);
      return () => installListeners.delete(l);
    },
    () => installPrompt,
    () => null,
  );
}

export async function promptInstall() {
  const p = installPrompt;
  if (!p) return false;
  await p.prompt();
  const { outcome } = await p.userChoice;
  installPrompt = null;
  emitInstall();
  return outcome === "accepted";
}

/* ───────────── Service worker ───────────── */

let registered = false;

/** À appeler une fois au chargement de l'app (AppShell). Désactivé en développement. */
export function setupOffline() {
  if (registered || typeof window === "undefined") return;
  registered = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installPrompt = e as InstallPrompt;
    emitInstall();
  });
  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    emitInstall();
  });
  if (!("serviceWorker" in navigator)) return;
  if (process.env.NODE_ENV !== "production") {
    // Un service worker laissé par un build de test servirait des pages périmées pendant le développement.
    void navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => void r.unregister()));
    return;
  }
  const register = () => void navigator.serviceWorker.register(asset("/sw.js"), { scope: asset("/") }).catch(() => {});
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}

/** Le service worker est actif : les pages principales sont disponibles sans réseau. */
export function offlineSupported() {
  return typeof navigator !== "undefined" && "serviceWorker" in navigator && process.env.NODE_ENV === "production";
}

async function ask<T>(message: Record<string, unknown>): Promise<T> {
  const reg = await navigator.serviceWorker.ready;
  const worker = navigator.serviceWorker.controller ?? reg.active;
  if (!worker) throw new Error("no-sw");
  return new Promise<T>((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (e) => resolve(e.data as T);
    worker.postMessage(message, [channel.port2]);
  });
}

/* ───────────── Téléchargement complet (Profil → Utiliser sans réseau) ───────────── */

/** [chemin, taille en octets, « ar » si utile seulement en arabe]. */
type Entry = [string, number, "ar"?];
export interface OfflinePlan {
  entries: Entry[];
  saved: boolean[];
  total: number;
  done: number;
}

/** Ce qui peut être téléchargé pour la langue choisie, et ce qui l'est déjà. */
export async function offlinePlan(lang: "fr" | "ar"): Promise<OfflinePlan> {
  const res = await fetch(asset("/offline-files.json"));
  if (!res.ok) throw new Error(String(res.status));
  const { files } = (await res.json()) as { files: Entry[] };
  const entries = files.filter((e) => e[2] !== "ar" || lang === "ar");
  const { flags } = await ask<{ flags: boolean[] }>({ type: "status", paths: entries.map((e) => e[0]) });
  let total = 0;
  let done = 0;
  entries.forEach(([, size], i) => {
    total += size;
    if (flags[i]) done += size;
  });
  return { entries, saved: flags, total, done };
}

/**
 * Télécharge ce qui manque, par petits lots (reprend là où il s'était arrêté si la page a été fermée).
 * onProgress reçoit les octets déjà présents sur le téléphone.
 */
export async function downloadOffline(plan: OfflinePlan, onProgress: (done: number) => void, signal: AbortSignal) {
  // Demande au navigateur de ne pas effacer ces fichiers quand la place manque (accepté ou non selon l'appareil).
  void navigator.storage?.persist?.().catch(() => false);
  const todo = plan.entries.filter((_, i) => !plan.saved[i]);
  let done = plan.done;
  let failed = 0;
  const BATCH = 12;
  for (let i = 0; i < todo.length; i += BATCH) {
    if (signal.aborted) break;
    const batch = todo.slice(i, i + BATCH);
    const r = await ask<{ failed: number }>({ type: "save", paths: batch.map((e) => e[0]) });
    failed += r.failed;
    done += batch.reduce((n, e) => n + e[1], 0);
    onProgress(done);
  }
  return { failed };
}

/** Libère la place : supprime les fiches et fichiers téléchargés (les pages principales restent). */
export async function clearOffline(plan: OfflinePlan) {
  await ask({ type: "clear", paths: plan.entries.map((e) => e[0]) });
}

export const formatMB = (bytes: number) => `${Math.max(0, Math.round(bytes / 1e6))}`;
