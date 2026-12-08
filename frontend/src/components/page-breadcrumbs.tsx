"use client";

import Link from "next/link";

export type BreadcrumbItem = {
  label: string;
  href?: string;
};

export default function PageBreadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm">
      <ol className="flex flex-wrap items-center gap-2 text-slate-500 dark:text-slate-400">
        {items.map((item, index) => {
          const current = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-2">
              {index > 0 ? <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">/</span> : null}
              {item.href && !current ? (
                <Link href={item.href} className="font-semibold transition hover:text-emerald-700 dark:hover:text-emerald-300">
                  {item.label}
                </Link>
              ) : (
                <span aria-current="page" className={current ? "font-semibold text-slate-900 dark:text-white" : ""}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
