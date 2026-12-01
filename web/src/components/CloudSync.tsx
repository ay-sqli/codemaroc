"use client";

import { useEffect, useSyncExternalStore } from "react";
import { asset } from "@/lib/base";
import { api, useSession } from "@/lib/session";
import { getState, mergeStates, normalizeState, onStateChange, replaceState, resetState, type State } from "@/lib/store";

/**
 * Synchronisation de la progression avec le compte (MongoDB) :
 * 1. à la connexion, fusion de la progression de l'appareil avec celle du compte ;
 * 2. ensuite, sauvegarde automatique après chaque modification (regroupée toutes les 1,5 s) ;
 * 3. sauvegarde immédiate quand la page passe en arrière-plan ou se ferme.
 * À la déconnexion, la progression locale est effacée (appareil partagé).
 */

const OWNER = "codemaroc-owner";
type SyncStatus = "idle" | "syncing" | "saved" | "error" | "offline";
let status: { s: SyncStatus; at: number | null } = { s: "idle", at: null };
const listeners = new Set<() => void>();
function setStatus(s: SyncStatus, at: number | null = status.at) {
  status = { s, at };
  listeners.forEach((l) => l());
}
export function useSyncStatus() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
    () => status,
  );
}

const readOwner = () => {
  try {
    return localStorage.getItem(OWNER);
  } catch {
    return null;
  }
};
const writeOwner = (id: string | null) => {
  try {
    if (id) localStorage.setItem(OWNER, id);
    else localStorage.removeItem(OWNER);
  } catch {}
};

async function push(keepalive = false) {
  setStatus("syncing");
  try {
    const res = await fetch(asset("/api/progress/"), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ state: getState() }),
      credentials: "same-origin",
      keepalive,
    });
    if (!res.ok) throw new Error(String(res.status));
    setStatus("saved", Date.now());
  } catch {
    setStatus(navigator.onLine ? "error" : "offline");
  }
}

/** Sauvegarde immédiate (avant une déconnexion, par exemple). */
export const flushProgress = () => push();

export function CloudSync() {
  const { status: auth, user, signedOut } = useSession();
  const uid = user?.id ?? null;

  useEffect(() => {
    if (auth === "guest") {
      // Déconnexion demandée sur cet appareil : on efface la progression de ce compte.
      // (Session simplement expirée : on la garde, elle sera fusionnée si le même compte se reconnecte.)
      if (signedOut && readOwner()) {
        writeOwner(null);
        resetState();
      }
      setStatus("idle", null);
      return;
    }
    if (auth !== "user" || !uid) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let ready = false;

    const pull = async () => {
      setStatus("syncing");
      try {
        const { state: remote } = await api<{ state: State | null }>("/api/progress/");
        if (cancelled) return;
        const owner = readOwner();
        // Progression d'invité (ou du même compte) : on la fusionne. Progression d'un AUTRE compte : jamais reprise.
        const foreign = !!owner && owner !== uid;
        if (foreign) resetState();
        const local = getState();
        const merged = remote ? (foreign ? normalizeState(remote) : mergeStates(normalizeState(remote), local)) : local;
        replaceState(merged);
        writeOwner(uid);
        ready = true;
        await push();
      } catch {
        setStatus(navigator.onLine ? "error" : "offline");
      }
    };
    void pull();

    // Retour du réseau : on récupère le compte si ce n'était pas fait, sinon on envoie ce qui a été fait hors ligne.
    const onOnline = () => void (ready ? push() : pull());
    window.addEventListener("online", onOnline);

    const off = onStateChange(() => {
      if (!ready) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void push(), 1500);
    });
    const flush = () => {
      if (ready && timer) {
        clearTimeout(timer);
        timer = null;
        void push(true);
      }
    };
    const onVis = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", flush);
    return () => {
      cancelled = true;
      off();
      flush();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("online", onOnline);
    };
  }, [auth, uid, signedOut]);

  return null;
}
