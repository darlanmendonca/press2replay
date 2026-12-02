import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

// Numeros a mostrar: primeira, ultima e uma janela a volta da atual, com "..." nos buracos.
function visiblePages(page: number, pages: number): (number | "gap-left" | "gap-right")[] {
  const keep = new Set([1, pages, page - 1, page, page + 1]);
  const sorted = [...keep].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const out: (number | "gap-left" | "gap-right")[] = [];
  sorted.forEach((n, i) => {
    const prev = sorted[i - 1];
    if (prev !== undefined && n - prev > 1) out.push(i < sorted.length / 2 ? "gap-left" : "gap-right");
    out.push(n);
  });
  return out;
}

export function ListPagination({
  basePath,
  page,
  pages,
  params = {},
}: {
  basePath: string;
  page: number;
  pages: number;
  params?: Record<string, string | undefined>; // q, status... mantidos entre paginas
}) {
  if (pages <= 1) return null;

  function href(target: number) {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
    if (target > 1) search.set("page", String(target));
    const qs = search.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  }

  return (
    <Pagination className="mt-6">
      <PaginationContent>
        <PaginationItem>
          {page > 1 ? (
            <PaginationPrevious href={href(page - 1)} />
          ) : (
            <PaginationPrevious href={href(1)} aria-disabled tabIndex={-1} className="pointer-events-none opacity-50" />
          )}
        </PaginationItem>
        {visiblePages(page, pages).map((item) =>
          typeof item === "number" ? (
            <PaginationItem key={item}>
              <PaginationLink href={href(item)} isActive={item === page}>
                {item}
              </PaginationLink>
            </PaginationItem>
          ) : (
            <PaginationItem key={item}>
              <PaginationEllipsis />
            </PaginationItem>
          ),
        )}
        <PaginationItem>
          {page < pages ? (
            <PaginationNext href={href(page + 1)} />
          ) : (
            <PaginationNext href={href(pages)} aria-disabled tabIndex={-1} className="pointer-events-none opacity-50" />
          )}
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
