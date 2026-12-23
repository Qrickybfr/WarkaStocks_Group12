export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export const BACKEND_MAX_PAGE_SIZE = 500;

export async function fetchAllPages<T>(
  fetchPage: (page: number, pageSize: number) => Promise<PaginatedResponse<T>>,
  pageSize: number = BACKEND_MAX_PAGE_SIZE,
): Promise<T[]> {
  const safePageSize = Math.min(Math.max(1, pageSize), BACKEND_MAX_PAGE_SIZE);
  const all: T[] = [];
  let page = 1;

  while (true) {
    const res = await fetchPage(page, safePageSize);
    const items = Array.isArray(res.items) ? res.items : [];
    all.push(...items);

    const total = typeof res.total === "number" ? res.total : all.length;
    if (items.length === 0 || all.length >= total || items.length < safePageSize) {
      break;
    }
    page += 1;
  }

  return all;
}
