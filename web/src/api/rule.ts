import { http } from "@/utils/http";
import { formatApiError } from "@/utils/apiError";
import { normalizePaginatedResponse } from "@/utils/pagination";

export type RuleItem = {
  id?: number;
  Id?: number;
  name?: string;
  Name?: string;
  items?: string; // JSON string e.g. [{"Matcher":{...},"Action":{...}}]
  Items?: string;
  remark?: string;
  Remark?: string;
  created_at?: string;
  updated_at?: string;
};

export type RuleResult = {
  code: number;
  message: string;
  data?: {
    list: Array<RuleItem>;
    total: number;
    pageSize: number;
    currentPage: number;
  };
};

/** 获取 Rule 列表 (GET /api/rule) */
export const getRuleList = async (params?: Record<string, any>) => {
  try {
    const res = await http.request<any>("get", "/api/rule", { params });
    return normalizePaginatedResponse<RuleItem>(res, params);
  } catch (err: any) {
    return {
      code: 1,
      message: formatApiError(err, "rule", "获取规则列表失败"),
      data: { list: [], total: 0, pageSize: 10, currentPage: 1 }
    };
  }
};

/** 新增 Rule (POST /api/rule) */
export const createRule = async (data?: object) => {
  try {
    const res = await http.request<any>("post", "/api/rule", { data });
    if (
      res &&
      typeof res === "object" &&
      res.code !== undefined &&
      res.code !== 0
    ) {
      return {
        code: res.code,
        message: formatApiError(res, "rule", "创建规则失败")
      };
    }
    return { code: 0, message: "success", data: res };
  } catch (err: any) {
    return { code: 1, message: formatApiError(err, "rule", "创建规则失败") };
  }
};

/** 修改 Rule (PUT /api/rule/:id) */
export const updateRule = async (data: any) => {
  try {
    const id = data?.id || data?.Id;
    const res = await http.request<any>("put", `/api/rule/${id}`, { data });
    if (
      res &&
      typeof res === "object" &&
      res.code !== undefined &&
      res.code !== 0
    ) {
      return {
        code: res.code,
        message: formatApiError(res, "rule", "更新规则失败")
      };
    }
    return { code: 0, message: "success", data: res };
  } catch (err: any) {
    return { code: 1, message: formatApiError(err, "rule", "更新规则失败") };
  }
};

/** 删除 Rule (DELETE /api/rule/:id) */
export const deleteRule = async (param: any) => {
  try {
    if (param?.ids && Array.isArray(param.ids)) {
      for (const id of param.ids) {
        await http.request<any>("delete", `/api/rule/${id}`);
      }
    } else {
      const id = typeof param === "object" ? param.id || param.Id : param;
      await http.request<any>("delete", `/api/rule/${id}`);
    }
    return { code: 0, message: "success" };
  } catch (err: any) {
    return { code: 1, message: formatApiError(err, "rule", "删除规则失败") };
  }
};
