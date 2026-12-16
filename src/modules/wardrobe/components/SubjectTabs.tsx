import Link from "next/link";
import type { WardrobeSubject } from "../schemas";

/** Selector de guardarropa: el propio y el de cada tutelado (nunca el de otro adulto). */
export function SubjectTabs({ subjects, activeId }: { subjects: WardrobeSubject[]; activeId: string }) {
  if (subjects.length < 2) {
    return null;
  }
  return (
    <nav aria-label="Guardarropa de" className="-mx-4 overflow-x-auto px-4">
      <ul className="flex gap-2">
        {subjects.map((subject) => {
          const active = subject.id === activeId;
          return (
            <li key={subject.id} className="shrink-0">
              <Link href={`/ropa?sujeto=${subject.id}`} aria-current={active ? "page" : undefined}
                className={`pressable inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold ${
                  active ? "bg-brand text-white shadow" : "bg-white text-neutral-700 ring-1 ring-black/10"
                }`}>
                {subject.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
