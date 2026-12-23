import dayjs from "dayjs";
import { message } from "@/utils/message";
import type { PaginationProps } from "@pureadmin/table";
import { createPaginationConfig, setStoredPageSize } from "@/utils/pagination";
import {
  getTcpList,
  createTcp,
  updateTcp,
  deleteTcp,
  type TcpProxyItem
} from "@/api/tcp";
import { getTunnelClientList } from "@/api/tunnel-client";
import { type Ref, ref, computed, reactive, onMounted } from "vue";

export function useTcpProxy(t: any, tableRef: Ref) {
  const form = reactive({
    name: "",
    port: ""
  });
  const formRef = ref();
  const dataList = ref([]);
  const loading = ref(true);
  const selectedNum = ref(0);
  let latestRequestId = 0;
  const PAGE_SIZE_KEY = "tcp-proxy";
  const pagination = reactive<PaginationProps>(
    createPaginationConfig(PAGE_SIZE_KEY)
  );

  const tunnelMap = ref<Record<string, any>>({});

  const columns = computed<TableColumnList>(() => [
    {
      label: t("tcp.selectionColumn", "勾选列"),
      type: "selection",
      fixed: "left",
      reserveSelection: true
    },
    {
      label: "ID",
      prop: "Id",
      width: 80,
      formatter: row => row.Id || row.id
    },
    {
      label: t("tcp.name", "名称"),
      prop: "Name",
      minWidth: 140,
      headerRenderer: () => (
        <span class="whitespace-nowrap">{t("tcp.name", "名称")}</span>
      ),
      cellRenderer: scope => {
        const name = scope.row.Name || scope.row.name || "-";
        return (
          <span class="font-semibold text-sm/snug text-(--el-text-color-primary) wrap-break-word inline-block py-1">
            {name}
          </span>
        );
      }
    },
    {
      label: t("tcp.listenAddressPort", "监听地址 / 端口"),
      minWidth: 170,
      cellRenderer: scope => {
        const addr = scope.row.Address || scope.row.address || "0.0.0.0";
        const port = scope.row.Port || scope.row.port || "";
        return (
          <el-tag
            type="primary"
            effect="light"
            class="font-mono font-bold whitespace-nowrap"
          >
            {addr}:{port}
          </el-tag>
        );
      }
    },
    {
      label: t("tcp.rules", "规则"),
      align: "center",
      minWidth: 160,
      cellRenderer: scope => {
        const rulesStr = scope.row.Rules || scope.row.rules || "";
        let ruleList: string[] = [];
        try {
          if (rulesStr) ruleList = JSON.parse(rulesStr);
        } catch (e) {
          ruleList = [];
        }
        if (!ruleList || ruleList.length === 0) {
          return <span class="text-gray-400 text-xs">-</span>;
        }
        return (
          <div class="flex flex-wrap justify-center gap-1">
            {ruleList.map(r => (
              <el-tag
                key={r}
                size="small"
                type="info"
                effect="plain"
                class="font-mono"
              >
                {r}
              </el-tag>
            ))}
          </div>
        );
      }
    },
    {
      label: t("tcp.tunnel", "Tunnel"),
      minWidth: 150,
      align: "center",
      headerRenderer: () => (
        <span class="whitespace-nowrap">{t("tcp.tunnel", "Tunnel")}</span>
      ),
      cellRenderer: scope => {
        const row = scope.row;
        const tunnelId = String(row.TunnelId ?? row.tunnel_id ?? "").trim();
        const tunnelToken = String(
          row.TunnelToken ?? row.tunnel_token ?? ""
        ).trim();
        const tunnelType = String(
          row.TunnelType ?? row.tunnel_type ?? "TLS"
        ).toUpperCase();

        if (!tunnelId && !tunnelToken) {
          return (
            <div class="flex-c   size-full  py-1">
              <span class="text-(--el-text-color-placeholder) text-xs">-</span>
            </div>
          );
        }

        const mapKey = `${tunnelId}|${tunnelToken}`;
        const tInfo =
          tunnelMap.value[tunnelToken] ||
          tunnelMap.value[mapKey] ||
          tunnelMap.value[tunnelId];

        const displayName =
          tInfo?.name || `${tunnelType} ${tunnelId || tunnelToken}`;
        const isOnline = Boolean(tInfo?.isOnline);

        return (
          <div class="flex-c   size-full  py-1">
            <span
              class={[
                "font-mono font-bold text-sm whitespace-nowrap",
                isOnline ? "text-(--el-color-success)" : "text-gray-400"
              ]}
            >
              {displayName}
            </span>
          </div>
        );
      }
    },
    {
      label: t("tcp.backend", "上游"),
      minWidth: 200,
      cellRenderer: scope => {
        const row = scope.row;
        const serversStr = row.UpstreamServers || row.upstream_servers || "";
        let servers: Array<{ target: string; weight: number }> = [];
        try {
          if (serversStr) {
            const parsed =
              typeof serversStr === "string"
                ? JSON.parse(serversStr)
                : serversStr;
            if (Array.isArray(parsed)) {
              servers = parsed
                .map((item: any) => ({
                  target: item.target || item.Target || "",
                  weight: Number(item.weight || item.Weight || 1)
                }))
                .filter((item: any) => item.target);
            }
          }
        } catch (e) {}

        if (!servers || servers.length === 0) {
          return (
            <span class="text-(--el-text-color-placeholder) text-xs">-</span>
          );
        }

        const method =
          row.UpstreamMethod || row.upstream_method || "round_robin";

        const serverChunks: any[][] = [];
        for (let i = 0; i < servers.length; i += 2) {
          serverChunks.push(servers.slice(i, i + 2));
        }

        return (
          <div class="p-1.5 rounded-lg border border-(--el-border-color-lighter) bg-(--el-fill-color-light) space-y-1 py-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <el-tag
                size="small"
                type="info"
                effect="plain"
                class="text-[11px] font-mono font-bold"
              >
                {method}
              </el-tag>
              <span class="text-xs text-gray-400">({servers.length})</span>
            </div>
            <div class="space-y-1 pt-0.5">
              {serverChunks.map((chunk, cIdx) => (
                <div key={cIdx} class="flex items-center gap-1.5 flex-wrap">
                  {chunk.map((srv, sIdx) => (
                    <span
                      key={sIdx}
                      class="inline-flex items-center gap-1 font-mono text-[11px] bg-(--el-bg-color) px-1.5 py-0.5 rounded border border-(--el-border-color-lighter) shrink-0"
                    >
                      <span class="font-medium text-(--el-text-color-primary)">
                        {srv.target}
                      </span>
                      <span class="text-[10px] text-gray-400 font-normal">
                        ({srv.weight})
                      </span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        );
      }
    },
    {
      label: t("tcp.remark", "备注"),
      prop: "Remark",
      minWidth: 120,
      align: "center",
      headerRenderer: () => (
        <span class="whitespace-nowrap">{t("tcp.remark", "备注")}</span>
      ),
      cellRenderer: scope => {
        const remark = scope.row.Remark || scope.row.remark || "-";
        if (!remark || remark === "-") {
          return (
            <span class="text-xs text-(--el-text-color-placeholder)">-</span>
          );
        }
        return (
          <span class="text-xs/snug text-(--el-text-color-regular) wrap-break-word inline-block py-1">
            {remark}
          </span>
        );
      }
    },
    {
      label: t("tcp.createTime", "创建时间"),
      prop: "CreatedAt",
      minWidth: 160,
      formatter: ({ CreatedAt, created_at }) =>
        CreatedAt || created_at
          ? dayjs(CreatedAt || created_at).format("YYYY-MM-DD HH:mm:ss")
          : "-"
    },
    {
      label: t("tcp.operation", "操作"),
      fixed: "right",
      width: 160,
      slot: "operation"
    }
  ]);

  async function onSearch() {
    const reqId = ++latestRequestId;
    loading.value = true;
    try {
      const { code, data } = await getTcpList({
        name: form.name,
        port: form.port,
        page: pagination.currentPage,
        pageSize: pagination.pageSize
      });
      if (reqId !== latestRequestId) return;
      if (code === 0 && data) {
        dataList.value = data.list || [];
        pagination.total = data.total ?? dataList.value.length;
        pagination.pageSize = data.pageSize || pagination.pageSize;
        pagination.currentPage = data.currentPage || pagination.currentPage;
      }
    } catch (e: any) {
      if (reqId === latestRequestId) {
        message(e.message || "获取 TCP 列表失败", { type: "error" });
      }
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

  const resetForm = (formEl: any) => {
    if (!formEl) return;
    formEl.resetFields();
    form.name = "";
    form.port = "";
    pagination.currentPage = 1;
    onSearch();
  };

  async function handleDelete(row: any) {
    try {
      const targetId = row.Id || row.id;
      const { code, message: msg } = await deleteTcp(targetId);
      if (code === 0) {
        message(t("common.deleteSuccess", "删除成功"), { type: "success" });
        onSearch();
      } else {
        message(msg || "删除失败", { type: "error" });
      }
    } catch (e: any) {
      message(e.message || "删除失败", { type: "error" });
    }
  }

  function handleSelectionChange(val: any[]) {
    selectedNum.value = val.length;
  }

  function onSelectionCancel() {
    selectedNum.value = 0;
    tableRef.value?.getTableRef()?.clearSelection();
  }

  async function onbatchDel() {
    const rows = tableRef.value.getTableRef().getSelectionRows();
    if (!rows || rows.length === 0) return;
    const ids = rows.map((r: any) => r.Id || r.id);
    try {
      const { code, message: msg } = await deleteTcp({ ids });
      if (code === 0) {
        message(t("common.batchDeleteSuccess", "批量删除成功"), {
          type: "success"
        });
        tableRef.value?.getTableRef()?.clearSelection();
        selectedNum.value = 0;
        onSearch();
      } else {
        message(msg || "批量删除失败", { type: "error" });
      }
    } catch (e: any) {
      message(e.message || "批量删除失败", { type: "error" });
    }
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

  async function fetchTunnelNames() {
    try {
      const clientRes: any = await getTunnelClientList();
      let cList: any[] = [];
      if (Array.isArray(clientRes?.data?.list)) cList = clientRes.data.list;
      else if (Array.isArray(clientRes?.data)) cList = clientRes.data;
      else if (Array.isArray(clientRes?.list)) cList = clientRes.list;
      else if (Array.isArray(clientRes)) cList = clientRes;

      const map: Record<string, { name: string; isOnline: boolean }> = {};
      cList.forEach((c: any) => {
        const tid = String(c.TunnelId ?? c.tunnel_id ?? "").trim();
        const tkn = String(c.Token ?? c.token ?? "").trim();
        const cName = String(c.Name ?? c.name ?? "").trim();
        const isOnline = Boolean(c.IsOnline ?? c.is_online);

        if (cName) {
          const info = { name: cName, isOnline };
          if (tkn) {
            map[tkn] = info;
            if (tid) {
              map[`${tid}|${tkn}`] = info;
            }
          }
          if (tid && !map[tid]) {
            map[tid] = info;
          }
        }
      });

      tunnelMap.value = map;
      if (Array.isArray(dataList.value)) {
        dataList.value = [...dataList.value];
      }
    } catch (e) {
      console.error("fetchTunnelNames failed:", e);
    }
  }

  onMounted(async () => {
    await fetchTunnelNames();
    onSearch();
  });

  return {
    form,
    loading,
    columns,
    dataList,
    selectedNum,
    pagination,
    onSearch,
    handleSearch,
    resetForm,
    onbatchDel,
    handleDelete,
    handleSizeChange,
    onSelectionCancel,
    handleCurrentChange,
    handleSelectionChange
  };
}
