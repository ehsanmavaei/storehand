import Link from "next/link";

function pageItems(page: number, pageCount: number): Array<number | "gap"> {
  if (pageCount <= 7) {
    return Array.from({ length: pageCount }, (_, index) => index + 1);
  }

  const items: Array<number | "gap"> = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(pageCount - 1, page + 1);

  if (start > 2) {
    items.push("gap");
  }
  for (let pageNumber = start; pageNumber <= end; pageNumber += 1) {
    items.push(pageNumber);
  }
  if (end < pageCount - 1) {
    items.push("gap");
  }
  items.push(pageCount);
  return items;
}

export function Pagination({
  page,
  pageCount,
  hrefForPage,
}: {
  page: number;
  pageCount: number;
  hrefForPage: (page: number) => string;
}) {
  if (pageCount <= 1) {
    return null;
  }

  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center gap-2">
      {page > 1 ? (
        <Link
          href={hrefForPage(page - 1)}
          className="inline-flex h-11 min-h-11 items-center rounded-[10px] border border-border bg-surface px-3 text-sm font-medium"
        >
          Previous
        </Link>
      ) : null}
      {pageItems(page, pageCount).map((item, index) =>
        item === "gap" ? (
          <span
            key={`gap-${index}`}
            className="inline-flex h-11 min-w-8 items-center justify-center text-sm text-secondary-text"
          >
            …
          </span>
        ) : (
          <Link
            key={item}
            href={hrefForPage(item)}
            aria-current={item === page ? "page" : undefined}
            className={`inline-flex h-11 min-w-11 items-center justify-center rounded-[10px] border px-3 text-sm font-medium ${
              item === page
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-surface"
            }`}
          >
            {item}
          </Link>
        ),
      )}
      {page < pageCount ? (
        <Link
          href={hrefForPage(page + 1)}
          className="inline-flex h-11 min-h-11 items-center rounded-[10px] border border-border bg-surface px-3 text-sm font-medium"
        >
          Next
        </Link>
      ) : null}
    </nav>
  );
}
