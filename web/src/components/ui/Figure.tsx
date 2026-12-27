import type { ReactNode } from "react";
import { cx } from "./cx";

/**
 * Cadres d'image. Règle unique de l'application : dans une galerie, toutes les images ont le même
 * cadre et la même hauteur. L'image y est entière et centrée, jamais coupée ni étirée.
 *   sign  : panneaux et pictogrammes (presque carrés)
 *   wide  : panneaux de direction, plaques (allongés)
 *   scene : schémas de route, documents
 *   strip : schémas très allongés (vue de profil)
 *   tall  : schémas en hauteur
 */
export type FrameShape = "sign" | "wide" | "scene" | "strip" | "tall";

const ASPECT: Record<FrameShape, string> = {
  sign: "aspect-[5/4]",
  wide: "aspect-[2/1]",
  scene: "aspect-[16/10]",
  strip: "aspect-[5/2]",
  tall: "aspect-[4/5]",
};

/** Forme du cadre d'une galerie d'après les proportions (largeur / hauteur) de ses images. */
export function shapeOf(ratios: number[], big = false): FrameShape {
  const r = [...ratios].sort((a, b) => a - b)[Math.floor(ratios.length / 2)] ?? 1;
  if (big) return r > 2.2 ? "strip" : r < 0.9 ? "tall" : "scene";
  return r >= 1.7 ? "wide" : "sign";
}

/** Zone d'image : proportion fixe, fond blanc, image entière et centrée. */
export function Frame({
  src, caption, shape = "sign", className,
}: { src: string; caption?: string; shape?: FrameShape; className?: string }) {
  return (
    <span className={cx("relative block w-full overflow-hidden bg-white", ASPECT[shape], className)}>
      {/* Position absolue : la taille naturelle de l'image ne peut pas changer celle du cadre. */}
      <img
        src={src}
        alt=""
        data-zoom
        data-caption={caption}
        loading="lazy"
        className={cx("absolute object-contain", shape === "sign" || shape === "wide" ? "inset-3 size-[calc(100%-1.5rem)]" : "inset-2 size-[calc(100%-1rem)]")}
      />
    </span>
  );
}

const COLS: Record<FrameShape, string> = {
  sign: "grid-cols-2 sm:grid-cols-3",
  wide: "grid-cols-2 sm:grid-cols-3",
  scene: "sm:grid-cols-2",
  strip: "sm:grid-cols-2",
  tall: "grid-cols-2",
};

/** Grille régulière de cartes-images. `wideScreen` : une colonne de plus sur grand écran. */
export function FigureGrid({
  shape = "sign", children, className, wideScreen = false,
}: { shape?: FrameShape; children: ReactNode; className?: string; wideScreen?: boolean }) {
  return <ul className={cx("grid gap-3", COLS[shape], wideScreen && "lg:grid-cols-4", className)}>{children}</ul>;
}

/** Contenu d'une carte-image : cadre en haut, légende centrée dessous. */
export function FigureBody({
  src, caption, shape = "sign", children, className,
}: { src: string; caption?: string; shape?: FrameShape; children?: ReactNode; className?: string }) {
  return (
    <>
      <Frame src={src} caption={caption} shape={shape} />
      {children != null && (
        <span className={cx("flex flex-1 items-center justify-center border-t-2 border-line bg-surface-soft px-2.5 py-2 text-center text-[14px] font-[700] leading-snug text-ink", className)}>
          {children}
        </span>
      )}
    </>
  );
}

/** Classe de la carte-image (même modèle que les autres cartes). */
export const figureCard = "surface flex h-full w-full flex-col overflow-hidden";
