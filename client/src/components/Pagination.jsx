const ITEMS_PER_PAGE = 7;

function pageItems(currentPage, totalPages) {
  if (totalPages <= 7)
    return Array.from({ length: totalPages }, (_, index) => index + 1);

  const visible = new Set([
    1,
    totalPages,
    currentPage - 1,
    currentPage,
    currentPage + 1,
  ]);
  if (currentPage <= 3) [2, 3].forEach((page) => visible.add(page));
  if (currentPage >= totalPages - 2)
    [totalPages - 2, totalPages - 1].forEach((page) => visible.add(page));

  const pages = [...visible]
    .filter((page) => page >= 1 && page <= totalPages)
    .sort((a, b) => a - b);
  const result = [];
  pages.forEach((page, index) => {
    if (index > 0 && page - pages[index - 1] > 1)
      result.push(`ellipsis-${page}`);
    result.push(page);
  });
  return result;
}

export { ITEMS_PER_PAGE };

export default function Pagination({
  currentPage,
  totalItems,
  onPageChange,
  itemLabel = "records",
  itemsPerPage = ITEMS_PER_PAGE,
  card = false,
  disabled = false,
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const page = Math.min(Math.max(currentPage, 1), totalPages);
  const start = totalItems === 0 ? 0 : (page - 1) * itemsPerPage + 1;
  const end = Math.min(page * itemsPerPage, totalItems);
  const changePage = (nextPage) => {
    if (nextPage === page || nextPage < 1 || nextPage > totalPages) return;
    onPageChange(nextPage);
  };

  return (
    <div className={`flex min-w-0 flex-col gap-2.5 border-line bg-white px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4 ${card ? "rounded-[10px] border" : "border-t"}`}>
      <p className="text-center text-xs text-stone-500 sm:text-left">
        Showing {start}–{end} of {totalItems} {itemLabel}
      </p>
      <nav
        aria-label="Pagination"
        className="flex min-w-0 flex-wrap items-center justify-center gap-1"
      >
        <button
          type="button"
          onClick={() => changePage(page - 1)}
          disabled={disabled || page === 1}
          className="btn-action-sm disabled:border-line disabled:bg-cream disabled:text-stone-400 disabled:opacity-100"
        >
          Previous
        </button>
        {pageItems(page, totalPages).map((item) =>
          typeof item === "string" ? (
            <span
              key={item}
              aria-hidden="true"
              className="px-1 text-xs text-stone-500"
            >
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              disabled={disabled}
              onClick={() => changePage(item)}
              aria-label={`Page ${item}`}
              aria-current={item === page ? "page" : undefined}
              className={`grid h-8 min-w-8 place-items-center rounded-md border px-2 text-xs font-semibold transition-colors max-md:h-11 max-md:min-w-11 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-w-11 ${item === page ? "border-maroon-800 bg-maroon-800 text-white" : "border-line bg-white text-ink hover:border-maroon-200 hover:text-maroon-800"}`}
            >
              {item}
            </button>
          ),
        )}
        <button
          type="button"
          onClick={() => changePage(page + 1)}
          disabled={disabled || page === totalPages}
          className="btn-action-sm disabled:border-line disabled:bg-cream disabled:text-stone-400 disabled:opacity-100"
        >
          Next
        </button>
      </nav>
    </div>
  );
}
