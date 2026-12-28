export const PAGE_SIZE = 25;

/** Cuts one page out of `items`. A page that does not exist becomes the nearest one that does. */
export function paginate<Item>(items: Item[], wanted: number) {
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Math.trunc(wanted) || 1));
  const start = (page - 1) * PAGE_SIZE;
  const visible = items.slice(start, start + PAGE_SIZE);
  return {
    page,
    pages,
    items: visible,
    from: visible.length ? start + 1 : 0,
    to: start + visible.length,
  };
}
