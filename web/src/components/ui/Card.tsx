import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "./cx";

/** Carte blanche standard (.surface : bordure 2 px, arrondi 20 px, relief). `interactive` = se soulève au survol. */
export function Card({
  children, className, interactive, padded = true,
}: { children: ReactNode; className?: string; interactive?: boolean; padded?: boolean }) {
  return (
    <div
      className={cx(
        "surface",
        padded && "p-5",
        interactive && "surface-link",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Panneau bleu-gris contenant une liste de cartes (ex. « Les plus populaires → »). */
export function Panel({
  title, href, children, className, action,
}: { title: ReactNode; href?: string; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={cx("surface p-3", className)}>
      <header className="flex items-center justify-between px-2 pb-3 pt-1">
        {href ? (
          <Link href={href} className="group inline-flex items-center gap-1.5 text-base font-[800] text-ink hover:text-brand">
            {title}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        ) : (
          <h3 className="text-base font-[800]">{title}</h3>
        )}
        {action}
      </header>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}

/** Ligne de catalogue compacte : vignette + éditeur + titre + méta. */
export function ListItem({
  href, thumb, eyebrow, title, meta, trailing,
}: { href: string; thumb: ReactNode; eyebrow?: ReactNode; title: ReactNode; meta?: ReactNode; trailing?: ReactNode }) {
  return (
    <Link href={href} className="group flex items-center gap-3 rounded-[16px] p-2 transition-colors hover:bg-panel">
      <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-[12px] bg-panel">{thumb}</span>
      <span className="min-w-0 flex-1">
        {eyebrow && <span className="block truncate text-xs text-muted">{eyebrow}</span>}
        <span className="block truncate text-[15px] font-[800] text-ink">{title}</span>
        {meta && <span className="block truncate text-xs text-muted">{meta}</span>}
      </span>
      {trailing}
    </Link>
  );
}

/** Carte produit verticale : visuel 16:9, éditeur, titre, méta. */
export function ProductCard({
  href, media, eyebrow, title, subtitle, meta, footer, className, tall,
}: {
  href: string;
  media: ReactNode;
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  meta?: ReactNode;
  footer?: ReactNode;
  className?: string;
  /** Visuel 3:2, plus haut que 16:9 : pour les panneaux, qui y restent lisibles. */
  tall?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cx("surface surface-link group flex flex-col overflow-hidden", className)}
    >
      <div className={cx("relative overflow-hidden bg-panel", tall ? "aspect-[3/2]" : "aspect-[16/9]")}>{media}</div>
      <div className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
        {eyebrow && <div className="flex items-center gap-2 text-xs text-muted">{eyebrow}</div>}
        <h3 className="line-clamp-2 text-[15px] font-[800] leading-snug text-ink sm:text-base">{title}</h3>
        {subtitle && <div className="line-clamp-3 text-[13px] leading-snug text-muted sm:text-sm">{subtitle}</div>}
        {meta && <div className="mt-auto pt-2 text-xs text-muted">{meta}</div>}
        {footer}
      </div>
    </Link>
  );
}

/** Grande carte d'action horizontale (« Lancer une nouvelle carrière »). */
export function ActionCard({ href, title, icon, desc }: { href: string; title: ReactNode; icon: ReactNode; desc?: ReactNode }) {
  return (
    <Link
      href={href}
      className="surface surface-link group flex items-center justify-between gap-4 px-5 py-5"
    >
      <span>
        <span className="block text-base font-[800] text-ink">{title}</span>
        {desc && <span className="mt-0.5 block text-sm text-muted">{desc}</span>}
      </span>
      <span className="text-brand">{icon}</span>
    </Link>
  );
}

/** Tuile de chiffre clé. */
export function Stat({ label, value, hint, tone = "ink" }: { label: ReactNode; value: ReactNode; hint?: ReactNode; tone?: "ink" | "brand" | "ok" | "ko" }) {
  const c = { ink: "text-ink", brand: "text-brand", ok: "text-ok", ko: "text-ko" }[tone];
  return (
    <div className="surface p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className={cx("mt-1 text-2xl font-[800] leading-tight", c)}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}
