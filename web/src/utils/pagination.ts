import type { PaginationProps } from "@pureadmin/table";
import { deviceDetection, storageLocal } from "@pureadmin/utils";
import { responsiveStorageNameSpace } from "@/config";

export const DEFAULT_PAGE_SIZES = [10, 20, 50, 100];

export interface PaginatedData<T = any> {
  list: T[];
  total: number;
  pageSize: number;
  currentPage: number;
}

export interface PaginatedApiResult<T = any> {
  code: number;
  message: string;
  data: PaginatedData<T>;
}

function getPageSizeStorageKey(): string {
  const ns = responsiveStorageNameSpace();
  return `${ns || "responsive-"}table-page-size`;
}

/**
 * Read persisted page size for a given menu key from localStorage.
 */
export function getStoredPageSize(
  menuKey: string,
  fallback = 10,
  allowedSizes: number[] = DEFAULT_PAGE_SIZES
): number {
  if (!menuKey) return fallback;
  try {
    const map = storageLocal().getItem<Record<string, number>>(
      getPageSizeStorageKey()
    );
    const saved = Number(map?.[menuKey]);
    if (Number.isFinite(saved) && saved > 0 && allowedSizes.includes(saved)) {
      return saved;
    }
  } catch {
    // ignore storage access errors
  }
  return fallback;
}

/**
 * Persist page size for a given menu key in localStorage.
 */
export function setStoredPageSize(menuKey: string, pageSize: number): void {
  if (!menuKey || !Number.isFinite(pageSize) || pageSize <= 0) return;
  try {
    const key = getPageSizeStorageKey();
    const existing = storageLocal().getItem<Record<string, number>>(key);
    const next: Record<string, number> =
      existing && typeof existing === "object" && !Array.isArray(existing)
        ? { ...existing }
        : {};
    next[menuKey] = Math.floor(pageSize);
    storageLocal().setItem(key, next);
  } catch {
    // ignore storage access errors
  }
}

/**
 * Create a consistent reactive-ready pagination configuration across all list views,
 * restoring the user's persisted page size for the given menu key when provided.
 */
export function createPaginationConfig(
  menuKey?: string,
  defaultPageSize = 10
): PaginationProps {
  const pageSizes = [...DEFAULT_PAGE_SIZES];
  if (!pageSizes.includes(defaultPageSize)) {
    pageSizes.unshift(defaultPageSize);
  }
  const pageSize = menuKey
    ? getStoredPageSize(menuKey, defaultPageSize, pageSizes)
    : defaultPageSize;

  return {
    total: 0,
    pageSize,
    pageSizes,
    currentPage: 1,
    background: true,
    size: deviceDetection() ? "small" : "default",
    layout: deviceDetection()
      ? "prev, pager, next"
      : "total, sizes, prev, pager, next, jumper"
  };
}

/**
 * Check whether the caller explicitly requested pagination via query params.
 */
export function hasPaginationParams(params?: Record<string, any>): boolean {
  if (!params || typeof params !== "object") return false;
  const reqPage = Number(params.page ?? params.currentPage);
  const reqPageSize = Number(params.pageSize ?? params.page_size);
  return (
    (Number.isFinite(reqPage) && reqPage > 0) ||
    (Number.isFinite(reqPageSize) && reqPageSize > 0)
  );
}

/**
 * Normalize backend list response into a unified PaginatedApiResult.
 * - Supports server-side paginated payloads:
 *   `{ code: 0, data: { list, total, pageSize, currentPage } }`
 *   or `{ list, total, pageSize, currentPage }`.
 * - Supports legacy unpaginated array payloads (`[...]` or `{ code: 0, data: [...] }`):
 *   - When pagination params were requested, automatically slices client-side as a fallback.
 *   - When pagination params were omitted (e.g., dropdown selectors), returns all items unsliced.
 */
export function normalizePaginatedResponse<T = any>(
  res: any,
  params?: Record<string, any>
): PaginatedApiResult<T> {
  const reqPage = Number(params?.page ?? params?.currentPage);
  const reqPageSize = Number(params?.pageSize ?? params?.page_size);
  const paginatedRequest = hasPaginationParams(params);

  const targetPage =
    Number.isFinite(reqPage) && reqPage > 0 ? Math.floor(reqPage) : 1;
  const targetPageSize =
    Number.isFinite(reqPageSize) && reqPageSize > 0
      ? Math.floor(reqPageSize)
      : 10;

  // 1. Standard backend error response: { code: non-zero, message }
  if (
    res &&
    typeof res === "object" &&
    !Array.isArray(res) &&
    typeof res.code === "number" &&
    res.code !== 0
  ) {
    return {
      code: res.code,
      message: res.message || "请求失败",
      data: {
        list: [],
        total: 0,
        pageSize: targetPageSize,
        currentPage: targetPage
      }
    };
  }

  // 2. Server-side paginated response: { code: 0, data: { list, total, pageSize, currentPage } }
  if (
    res &&
    typeof res === "object" &&
    res.data &&
    typeof res.data === "object" &&
    !Array.isArray(res.data) &&
    Array.isArray(res.data.list)
  ) {
    const d = res.data;
    return {
      code: res.code ?? 0,
      message: res.message || "success",
      data: {
        list: d.list,
        total: typeof d.total === "number" ? d.total : d.list.length,
        pageSize:
          typeof d.pageSize === "number" && d.pageSize > 0
            ? d.pageSize
            : targetPageSize,
        currentPage:
          typeof d.currentPage === "number" && d.currentPage > 0
            ? d.currentPage
            : targetPage
      }
    };
  }

  // 3. Direct paginated object: { list, total, pageSize, currentPage }
  if (res && typeof res === "object" && Array.isArray(res.list)) {
    return {
      code: 0,
      message: "success",
      data: {
        list: res.list,
        total: typeof res.total === "number" ? res.total : res.list.length,
        pageSize:
          typeof res.pageSize === "number" && res.pageSize > 0
            ? res.pageSize
            : targetPageSize,
        currentPage:
          typeof res.currentPage === "number" && res.currentPage > 0
            ? res.currentPage
            : targetPage
      }
    };
  }

  // 4. Unpaginated array payload: [...] or { code: 0, data: [...] }
  let fullList: T[] = [];
  if (Array.isArray(res)) {
    fullList = res;
  } else if (res && Array.isArray(res.data)) {
    fullList = res.data;
  }

  if (paginatedRequest) {
    const total = fullList.length;
    const maxPage = Math.max(1, Math.ceil(total / targetPageSize));
    const safePage = Math.min(targetPage, maxPage);
    const start = (safePage - 1) * targetPageSize;
    return {
      code: 0,
      message: "success",
      data: {
        list: fullList.slice(start, start + targetPageSize),
        total,
        pageSize: targetPageSize,
        currentPage: safePage
      }
    };
  }

  return {
    code: 0,
    message: "success",
    data: {
      list: fullList,
      total: fullList.length,
      pageSize: fullList.length || targetPageSize,
      currentPage: 1
    }
  };
}
