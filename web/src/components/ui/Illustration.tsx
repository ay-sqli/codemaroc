import { asset } from "@/lib/base";
import { cx } from "./cx";

/**
 * Scène illustrée avec le petit taxi (public/illus, 16:9). Une seule famille d'images pour les modes
 * d'entraînement, les axes, les schémas et les couvertures sans panneau.
 */
export function Illustration({ name, className }: { name: string; className?: string }) {
  return <img src={asset(`/illus/${name}.webp`)} alt="" loading="lazy" className={cx("absolute inset-0 size-full object-cover", className)} />;
}

/** Scène de chaque axe de formation. */
export const AXIS_ILLUS: Record<string, string> = {
  "01": "axe-route",
  "02": "axe-regles",
  "03": "axe-conducteur",
  "04": "axe-vehicule",
  "05": "axe-sanctions",
  "06": "axe-securite",
};
