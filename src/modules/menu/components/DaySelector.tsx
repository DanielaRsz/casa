"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { addDays, formatShortDate } from "@/core/dates";
import { MENU_DAYS } from "../schemas";

type Props = {
  startDate: string;
  selected: number;
  /** Ruta base; el día se agrega como `?dia=N`. */
  basePath: string;
  today?: string;
};

/** Tira horizontal deslizable de los 15 días, con el día activo centrado (scroll-snap). */
export function DaySelector({ startDate, selected, basePath, today }: Props) {
  const activeRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [selected]);

  return (
    <nav aria-label="Días del menú" className="overflow-x-auto overscroll-x-contain [scrollbar-width:none]">
      <ol className="flex snap-x snap-mandatory gap-2 px-4 py-3">
        {Array.from({ length: MENU_DAYS }, (_, day) => {
          const date = addDays(startDate, day);
          const [weekday = "", dayNumber = "", month = ""] = formatShortDate(date).replace(",", "").split(" ");
          const active = day === selected;
          return (
            <li key={day} className="snap-center">
              <Link
                ref={active ? activeRef : undefined}
                href={`${basePath}?dia=${day}`}
                scroll={false}
                replace
                aria-current={active ? "date" : undefined}
                aria-label={`Día ${day + 1}, ${formatShortDate(date)}`}
                className={`pressable flex min-h-16 w-14 flex-col items-center justify-center rounded-2xl text-xs ${
                  active ? "bg-brand-gradient text-white shadow-lg shadow-green-700/30" : "bg-white text-neutral-700 shadow-sm ring-1 ring-black/5"
                } ${date === today && !active ? "ring-2 ring-brand/50" : ""}`}
              >
                <span className="capitalize">{weekday.replace(".", "")}</span>
                <span className="text-lg font-semibold leading-tight">{dayNumber}</span>
                <span>{month.replace(".", "")}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
