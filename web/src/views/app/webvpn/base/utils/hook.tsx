import { reactive, ref, onMounted } from "vue";
import type { PaginationProps } from "@pureadmin/table";
import { message } from "@/utils/message";
import { createPaginationConfig, setStoredPageSize } from "@/utils/pagination";
import {
  getWebvpnBaseList,
  createWebvpnBase,
  updateWebvpnBase,
  deleteWebvpnBase,
  type WebvpnBaseItem
} from "@/api/webvpn";

export function useWebvpnBase(t: Function, tableRef: any) {
  const form = reactive({
    name: "",
    hostname: ""
  });
  const dataList = ref<WebvpnBaseItem[]>([]);
  const loading = ref(true);
  let latestRequestId = 0;

  const PAGE_SIZE_KEY = "webvpn-base";
  const pagination = reactive<PaginationProps>(
    createPaginationConfig(PAGE_SIZE_KEY)
  );

  const columns: TableColumnList = [
    {
      label: "ID",
      align: "center",
      prop: "Id",
      width: 70,
      formatter: row => row.Id || row.id
    },
    {
      label: t("webvpnBase.name", "名称"),
      align: "center",
      prop: "Name",
      minWidth: 140,
      headerRenderer: () => (
        <span class="whitespace-nowrap">
          {t("webvpnBase.name", "名称")}
        </span>
      ),
      cellRenderer: scope => {
        const row = scope.row;
        return (
          <span class="font-semibold text-sm text-(--el-text-color-primary)">
            {row.Name || row.name}
          </span>
        );
      }
    },
    {
      label: t("webvpnBase.hostname", "泛域名"),
      align: "center",
      prop: "Hostname",
      minWidth: 180,
      headerRenderer: () => (
        <span class="whitespace-nowrap">
          {t("webvpnBase.hostname", "泛域名")}
        </span>
      ),
      cellRenderer: scope => {
        const row = scope.row;
        const host = row.Hostname || row.hostname || "-";
        return (
          <el-tag
            type="primary"
            effect="light"
            class="font-mono font-bold whitespace-nowrap"
          >
            {host}
          </el-tag>
        );
      }
    },
    {
      label: t("webvpnBase.port", "端口"),
      align: "center",
      prop: "Port",
      width: 85,
      headerRenderer: () => (
        <span class="whitespace-nowrap">{t("webvpnBase.port", "端口")}</span>
      ),
      formatter: row => row.Port || row.port || "443"
    },
    {
      label: t("webvpnBase.protocol", "安全协议"),
      align: "center",
      width: 130,
      headerRenderer: () => (
        <span class="whitespace-nowrap">
          {t("webvpnBase.protocol", "安全协议")}
        </span>
      ),
      cellRenderer: scope => {
        const row = scope.row;
        const tls = row.TLS ?? row.tls;
        const h2 = row.H2 ?? row.h2;
        return (
          <div class="flex-c   gap-1">
            <el-tag size="small" type={tls ? "success" : "info"} effect="light">
              {tls ? "TLS" : "No-TLS"}
            </el-tag>
            {h2 ? (
              <el-tag size="small" type="warning" effect="light">
                H2
              </el-tag>
            ) : null}
          </div>
        );
      }
    },
    {
      label: t("webvpnBase.certificate", "SSL 证书"),
      align: "center",
      prop: "Certificate",
      minWidth: 140,
      headerRenderer: () => (
        <span class="whitespace-nowrap">
          {t("webvpnBase.certificate", "SSL 证书")}
        </span>
      ),
      cellRenderer: scope => {
        const row = scope.row;
        const cert = row.Certificate || row.certificate;
        return cert ? (
          <span class="text-xs text-gray-600 dark:text-gray-300">{cert}</span>
        ) : (
          <span class="text-xs text-gray-400">
            {t("common.auto", "自动匹配")}
          </span>
        );
      }
    },
    {
      label: t("webvpnBase.fallback", "未命中策略"),
      align: "center",
      prop: "Fallback",
      width: 120,
      headerRenderer: () => (
        <span class="whitespace-nowrap">
          {t("webvpnBase.fallback", "未命中策略")}
        </span>
      ),
      cellRenderer: scope => {
        const row = scope.row;
        const fb = row.Fallback || row.fallback;
        return fb === "login" ? (
          <el-tag size="small" type="warning">
            {t("webvpnBase.fallbackLoginShort", "重定向登录")}
          </el-tag>
        ) : (
          <el-tag size="small" type="danger">
            {t("webvpnBase.fallback404Short", "404 阻断")}
          </el-tag>
        );
      }
    },
    {
      label: t("webvpnBase.siteCount", "站点数"),
      align: "center",
      width: 90,
      headerRenderer: () => (
        <span class="whitespace-nowrap">
          {t("webvpnBase.siteCount", "站点数")}
        </span>
      ),
      cellRenderer: scope => {
        const count = scope.row.site_count ?? 0;
        return (
          <el-tag size="small" effect="plain" round>
            {count}
          </el-tag>
        );
      }
    },
    {
      label: t("webvpnBase.status", "状态"),
      align: "center",
      prop: "Status",
      width: 90,
      headerRenderer: () => (
        <span class="whitespace-nowrap">
          {t("webvpnBase.status", "状态")}
        </span>
      ),
      cellRenderer: scope => {
        const row = scope.row;
        const id = row.Id || row.id;
        const isEnabled = (row.Status ?? row.status) === 1;
        return (
          <el-switch
            modelValue={isEnabled}
            active-value={true}
            inactive-value={false}
            onChange={(val: boolean) => handleStatusChange(row, val ? 1 : 0)}
          />
        );
      }
    },
    {
      label: t("webvpnBase.remark", "备注"),
      align: "center",
      prop: "Remark",
      minWidth: 120,
      headerRenderer: () => (
        <span class="whitespace-nowrap">
          {t("webvpnBase.remark", "备注")}
        </span>
      ),
      formatter: row => row.Remark || row.remark || "-"
    },
    {
      label: t("common.operations", "操作"),
      fixed: "right",
      width: 160,
      align: "center",
      headerRenderer: () => (
        <span class="whitespace-nowrap">{t("common.operations", "操作")}</span>
      ),
      slot: "operation"
    }
  ];

  async function onSearch() {
    const reqId = ++latestRequestId;
    loading.value = true;
    try {
      const res = await getWebvpnBaseList({
        name: form.name,
        hostname: form.hostname,
        page: pagination.currentPage,
        pageSize: pagination.pageSize
      });
      if (reqId !== latestRequestId) return;
      if (res?.code === 0 && res?.data) {
        dataList.value = res.data.list || [];
        pagination.total = res.data.total ?? dataList.value.length;
        pagination.pageSize = res.data.pageSize || pagination.pageSize;
        pagination.currentPage = res.data.currentPage || pagination.currentPage;
      }
    } catch (e) {
    } finally {
      if (reqId === latestRequestId) {
        loading.value = false;
      }
    }
  }

  function handleSearch() {
    pagination.currentPage = 1;
    onSearch();
  }

  function handleSizeChange(val: number) {
    pagination.pageSize = val;
    setStoredPageSize(PAGE_SIZE_KEY, val);
    pagination.currentPage = 1;
    onSearch();
  }

  function handleCurrentChange(val: number) {
    pagination.currentPage = val;
    onSearch();
  }

  function resetForm(formEl: any) {
    if (!formEl) return;
    formEl.resetFields();
    pagination.currentPage = 1;
    onSearch();
  }

  async function handleStatusChange(row: any, status: number) {
    const id = row.Id || row.id;
    try {
      const res = await updateWebvpnBase(id, { ...row, status });
      if (res.code === 0) {
        message(t("common.updateSuccess", "状态更新成功"), { type: "success" });
        onSearch();
      } else {
        message(res.message || t("common.updateFailed", "更新失败"), {
          type: "error"
        });
      }
    } catch (err: any) {
      message(err.message || t("common.updateFailed", "更新失败"), {
        type: "error"
      });
    }
  }

  async function handleDelete(row: any) {
    const id = row.Id || row.id;
    try {
      const res = await deleteWebvpnBase(id);
      if (res.code === 0) {
        message(t("webvpnBase.delSuccess", "删除基础域成功"), {
          type: "success"
        });
        onSearch();
      } else {
        message(res.message || t("common.deleteFailed", "删除失败"), {
          type: "error"
        });
      }
    } catch (err: any) {
      message(err.message || t("common.deleteFailed", "删除失败"), {
        type: "error"
      });
    }
  }

  onMounted(() => {
    onSearch();
  });

  return {
    form,
    loading,
    columns,
    dataList,
    pagination,
    onSearch,
    handleSearch,
    handleSizeChange,
    handleCurrentChange,
    resetForm,
    handleDelete
  };
}
