import { http } from "@/utils/http";
import { formatApiError } from "@/utils/apiError";
import {
  hasPaginationParams,
  normalizePaginatedResponse
} from "@/utils/pagination";

/** 获取 ACME 签发账号列表 */
export const getAcmeAccounts = async (params?: Record<string, any>) => {
  const res = await http.request<any>("get", "/api/acme-account", { params });
  if (hasPaginationParams(params)) {
    return normalizePaginatedResponse(res, params);
  }
  if (!res) return { code: 0, data: [] };
  if (Array.isArray(res)) {
    return { code: 0, data: res };
  }
  if (res?.data && Array.isArray(res.data.list)) {
    return { code: res.code ?? 0, data: res.data.list };
  }
  return res;
};

/** 保存/更新 ACME 签发账号 */
export const saveAcmeAccount = async (data: any) => {
  try {
    if (data.id) {
      const res = await http.request<any>(
        "put",
        `/api/acme-account/${data.id}`,
        { data }
      );
      if (res && res.code !== undefined && res.code !== 0) {
        return {
          code: res.code,
          message: formatApiError(res, "acmeAccount", "保存失败")
        };
      }
      return { code: 0, data: res };
    } else {
      const res = await http.request<any>("post", "/api/acme-account", {
        data
      });
      if (res && res.code !== undefined && res.code !== 0) {
        return {
          code: res.code,
          message: formatApiError(res, "acmeAccount", "保存失败")
        };
      }
      return { code: 0, data: res };
    }
  } catch (err: any) {
    return { code: 1, message: formatApiError(err, "acmeAccount", "保存失败") };
  }
};

/** 删除 ACME 签发账号 */
export const deleteAcmeAccount = async (id: number | string) => {
  try {
    await http.request<any>("delete", `/api/acme-account/${id}`);
    return { code: 0 };
  } catch (err: any) {
    return { code: 1, message: formatApiError(err, "acmeAccount", "删除失败") };
  }
};
