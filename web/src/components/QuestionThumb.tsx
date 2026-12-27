import type { Question } from "@/lib/types";
import { coverOf, getChapter } from "@/lib/courses";
import { ChapterCover } from "@/components/ui";

/** Vignette d'une question dans une liste : son image, ou la couverture de son cours quand elle n'en a pas. */
export function QuestionThumb({ q }: { q: Question }) {
  const ch = getChapter(q.chapter);
  return (
    <span className="relative block size-16 shrink-0 sm:w-24 overflow-hidden rounded-[12px] border-2 border-line bg-white">
      {q.img ? (
        <img src={q.img} alt="" loading="lazy" className={q.kind === "official" ? "absolute inset-0 size-full object-cover" : "absolute inset-1 size-[calc(100%-0.5rem)] object-contain"} />
      ) : (
        <ChapterCover compact module={ch?.module ?? "01"} img={ch && coverOf(ch)} className="!absolute inset-0" />
      )}
    </span>
  );
}
