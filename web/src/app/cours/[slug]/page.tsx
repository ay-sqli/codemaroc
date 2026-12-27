import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BookText, Clock, Download, Signpost } from "lucide-react";
import { CHAPTERS, chapterIndex, coverOf, ficheStats, getChapter, moduleOf, neighbours, stripEmoji } from "@/lib/courses";
import { Fiche, ficheOutline } from "@/components/Fiche";
import { ChapterTabs } from "@/components/ChapterTabs";
import { ChapterActions, ChapterScore } from "@/components/CourseStatus";
import { SCHEMA_META, schemasForChapter } from "@/lib/schemaMeta";
import { T, TNav } from "@/lib/i18n";
import { ficheFr } from "@/lib/coursesFr";
import { ChapterCover, MODULE_ICONS } from "@/components/ui";
import { BackBar } from "@/components/BackButton";
import { asset } from "@/lib/base";

export function generateStaticParams() {
  return CHAPTERS.map((c) => ({ slug: c.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = getChapter(slug);
  return { title: c ? `${c.fr} — Code Maroc` : "Cours — Code Maroc" };
}

/** Nombre accordé en arabe pour les compteurs de l'en-tête. */
function arCount(n: number, one: string, two: string, few: string, many: string) {
  if (n === 1) return `1 ${one}`;
  if (n === 2) return two;
  return n <= 10 ? `${n} ${few}` : `${n} ${many}`;
}

export default async function ChapterPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = getChapter(slug);
  const m = moduleOf(slug);
  if (!c || !m || !c.md) notFound();
  const { prev, next } = neighbours(slug);
  const idx = chapterIndex(slug);
  const st = ficheStats(c);
  const mdFr = ficheFr(slug) ?? c.md;
  const outlineFr = ficheOutline(mdFr);
  const outline = ficheOutline(c.md).map((o, i) => ({ ...o, fr: outlineFr[i]?.title ?? o.title, ar: o.title }));
  const schemas = schemasForChapter(slug).filter((id) => SCHEMA_META[id]);
  const arTitle = stripEmoji(c.ar);
  const facts = [
    { Icon: BookText, fr: `${st.sections} parties`, ar: arCount(st.sections, "جزء", "جزءان", "أجزاء", "جزءا") },
    ...(c.nCards ? [{ Icon: Signpost, fr: `${c.nCards} panneaux`, ar: arCount(c.nCards, "علامة", "علامتان", "علامات", "علامة") }] : []),
    { Icon: Clock, fr: `${st.minutes} min`, ar: arCount(st.minutes, "دقيقة", "دقيقتان", "دقائق", "دقيقة") },
  ];

  return (
    <div className="space-y-6">
      {/* En-tête de cours : court, pour que la fiche commence dès le premier écran */}
      <div className="space-y-4">
        <BackBar
          href="/cours/"
          items={[
            { label: <T fr="Cours" ar="الدروس" />, href: "/cours/" },
            { label: <T fr={m.fr} ar={stripEmoji(m.ar)} />, href: `/cours/?axe=${m.id}` },
            { label: <T fr={`Chapitre ${idx}`} ar={`الدرس ${idx}`} /> },
          ]}
        />
        <header className="surface overflow-hidden">
          <div className="flex items-center gap-4 p-4 sm:gap-6 sm:p-6">
            <div className="size-20 shrink-0 overflow-hidden rounded-[16px] sm:size-32">
              <ChapterCover module={m.id} img={coverOf(c)} />
            </div>
            <div className="min-w-0 flex-1">
              <p className={`text-[13px] font-[800] sm:text-sm ${MODULE_ICONS[m.id].ink}`}>
                <T fr={m.fr} ar={stripEmoji(m.ar)} />
              </p>
              <h1 className="t-h1 mt-0.5">
                <T fr={c.fr} ar={arTitle} />
              </h1>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-[700] text-muted sm:text-sm">
                {facts.map(({ Icon, fr, ar }) => (
                  <li key={fr} className="inline-flex items-center gap-1.5">
                    <Icon className="size-4 shrink-0" strokeWidth={2.4} aria-hidden="true" /> <T fr={fr} ar={ar} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="flex flex-col gap-3 border-t-2 border-line bg-surface-soft p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6">
            <ChapterScore slug={slug} />
            <ChapterActions slug={slug} />
          </div>
        </header>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px] lg:gap-8">
        <div className="min-w-0">
          <ChapterTabs md={c.md} mdFr={mdFr} title={c.fr} titleAr={arTitle} slug={slug} hasCards={!!c.nCards}>
            {/* Sommaire en puces défilantes (téléphone / tablette ; sur grand écran il est dans la colonne de droite) */}
            <TNav labelFr="Sommaire" labelAr="محتوى الدرس" className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden">
              {outline.map((o) => (
                <a
                  key={o.id}
                  href={`#${o.id}`}
                  className="flex shrink-0 items-center gap-2 rounded-full border-2 border-line bg-white py-1 pe-3.5 ps-1 text-[13px] font-[700] text-ink-2 shadow-[0_2px_0_var(--c-grey-200)]"
                >
                  <span
                    className="grid size-6 place-items-center rounded-full text-[12px] font-[800] text-white"
                    style={{ background: o.kind === "tips" ? "#f5b041" : o.kind === "traps" ? "#e74c3c" : o.kind === "video" ? "#2980b9" : o.tone }}
                  >
                    {o.kind === "normal" ? o.n : o.kind === "tips" ? "!" : o.kind === "traps" ? "×" : "▸"}
                  </span>
                  <span className="max-w-[11rem] truncate">
                    <T fr={o.fr} ar={o.ar} />
                  </span>
                </a>
              ))}
            </TNav>
            <T fr={<Fiche md={mdFr} lang="fr" />} ar={<Fiche md={c.md} lang="ar" />} />
          </ChapterTabs>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <TNav labelFr="Sommaire" labelAr="محتوى الدرس" className="surface p-4 max-lg:hidden">
            <p className="mb-2 px-1 text-[15px] font-[800]">
              <T fr="Au programme" ar="محتوى الدرس" />
            </p>
            <ol className="space-y-1">
              {outline.map((o) => (
                <li key={o.id}>
                  <a href={`#${o.id}`} className="flex items-center gap-2.5 rounded-[12px] px-2 py-1.5 text-[14px] font-[600] text-ink-2 hover:bg-panel">
                    <span
                      className="grid size-7 shrink-0 place-items-center rounded-[8px] text-[13px] font-[800] text-white"
                      style={{ background: o.kind === "tips" ? "#f5b041" : o.kind === "traps" ? "#e74c3c" : o.kind === "video" ? "#2980b9" : o.tone }}
                      aria-hidden="true"
                    >
                      {o.kind === "normal" ? o.n : o.kind === "tips" ? "!" : o.kind === "traps" ? "×" : "▸"}
                    </span>
                    <span className="min-w-0 flex-1 leading-snug">
                      <T fr={o.fr} ar={o.ar} />
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </TNav>
          {schemas.map((id) => (
            <Link key={id} href={`/schemas/#${id}`} className="surface surface-link block p-5">
              <p className="t-overline mb-1">
                <T fr="Schéma animé" ar="رسم متحرك" />
              </p>
              <p className="text-base font-[800] text-ink">
                <T fr={SCHEMA_META[id].title} ar={SCHEMA_META[id].titleAr} />
              </p>
              <p className="mt-1 text-sm text-muted">
                <T fr={SCHEMA_META[id].desc} ar={SCHEMA_META[id].descAr} />
              </p>
              <span className="link mt-3 inline-flex items-center gap-1 text-sm">
                <T fr="Ouvrir le schéma" ar="فتح الرسم" /> <ArrowRight className="size-4" />
              </span>
            </Link>
          ))}
          {c.nCards ? (
            <T
              fr={
                <a href={asset(`/anki/${slug}.fr.csv`)} download className="surface surface-link flex items-center gap-3 p-4 text-sm">
                  <Download className="size-5 text-brand" />
                  <span>
                    <span className="block font-semibold text-ink">Cartes Anki (CSV)</span>
                    <span className="text-muted">Pour réviser sur ton téléphone</span>
                  </span>
                </a>
              }
              ar={
                <a href={asset(`/anki/${slug}.csv`)} download className="surface surface-link flex items-center gap-3 p-4 text-sm">
                  <Download className="size-5 text-brand" />
                  <span>
                    <span className="block font-semibold text-ink">بطاقات Anki (CSV)</span>
                    <span className="text-muted">للمراجعة على هاتفك</span>
                  </span>
                </a>
              }
            />
          ) : null}
        </aside>
      </div>

      <nav className="grid grid-cols-2 gap-3 pt-2">
        {prev ? (
          <Link href={`/cours/${prev.slug}/`} className="surface surface-link group p-4">
            <span className="flex items-center gap-1 text-sm text-muted">
              <ArrowLeft className="size-4" /> <T fr="Chapitre précédent" ar="الدرس السابق" />
            </span>
            <span className="mt-1 block font-semibold text-ink group-hover:underline">
              <T fr={prev.fr} ar={stripEmoji(prev.ar)} />
            </span>
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={`/cours/${next.slug}/`} className="surface surface-link group p-4 text-end">
            <span className="flex items-center justify-end gap-1 text-sm text-muted">
              <T fr="Chapitre suivant" ar="الدرس الموالي" /> <ArrowRight className="size-4" />
            </span>
            <span className="mt-1 block font-semibold text-ink group-hover:underline">
              <T fr={next.fr} ar={stripEmoji(next.ar)} />
            </span>
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </div>
  );
}
