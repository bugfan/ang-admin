import { reactive, ref, onMounted, computed } from "vue";
import type { PaginationProps } from "@pureadmin/table";
import { message } from "@/utils/message";
import { createPaginationConfig, setStoredPageSize } from "@/utils/pagination";
import { getAuthList, deleteAuth } from "@/api/auth-config";

export function useAuthMethod(t: Function, tableRef: any) {
  const form = reactive({
    name: ""
  });
  const loading = ref(true);
  const selectedNum = ref(0);
  const dataList = ref<any[]>([]);
  let latestRequestId = 0;

  const PAGE_SIZE_KEY = "auth";
  const pagination = reactive<PaginationProps>(
    createPaginationConfig(PAGE_SIZE_KEY)
  );

  const columns = computed<TableColumnList>(() => [
    {
      label: "ID",
      prop: "Id",
      width: 80,
      align: "center",
      cellRenderer: scope => scope.row.Id || scope.row.id
    },
    {
      label: t("identity.authConfigName", "名称"),
      align: "center",
      prop: "Name",
      minWidth: 150,
      cellRenderer: scope => (
        <span class="font-semibold text-sm text-(--el-text-color-primary)">
          {scope.row.Name || scope.row.name}
        </span>
      )
    },
    {
      label: t("identity.portalTitle", "门户标题"),
      align: "center",
      prop: "Title",
      minWidth: 150,
      cellRenderer: scope => (
        <span class="text-sm text-(--el-text-color-regular)">
          {scope.row.Title || scope.row.title || "-"}
        </span>
      )
    },
    {
      label: t("identity.portalUrl", "登录入口(Portal)"),
      align: "center",
      prop: "PortalUrl",
      minWidth: 200,
      cellRenderer: scope => scope.row.PortalUrl || scope.row.portal_url || "-"
    },
    {
      label: t("identity.remark", "备注"),
      align: "center",
      prop: "Remark",
      minWidth: 150,
      cellRenderer: scope => scope.row.Remark || scope.row.remark || "-"
    },
    {
      label: t("common.createdAt", "创建时间"),
      align: "center",
      prop: "CreatedAt",
      minWidth: 160,
      cellRenderer: scope => {
        const time = scope.row.CreatedAt || scope.row.created_at;
        return time ? time.replace("T", " ").split("+")[0] : "-";
      }
    },
    {
      label: t("common.operation", "操作"),
      align: "center",
      fixed: "right",
      width: 160,
      headerRenderer: () => (
        <span class="whitespace-nowrap">{t("common.operation", "操作")}</span>
      ),
      slot: "operation"
    }
  ]);

  async function onSearch() {
    const reqId = ++latestRequestId;
    loading.value = true;
    try {
      const { code, data } = await getAuthList({
        name: form.name,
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
    } catch (e) {
      // ignore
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
    form.name = "";
    pagination.currentPage = 1;
    onSearch();
  }

  async function handleDelete(row: any) {
    const id = row.Id || row.id;
    try {
      const res = await deleteAuth(id);
      if (res && res.code === 0) {
        message(t("common.deleteSuccess", "删除成功"), { type: "success" });
        onSearch();
      } else {
        message(res?.message || t("common.operationFailed", "删除失败"), {
          type: "error"
        });
      }
    } catch (e) {
      // ignore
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
    selectedNum,
    pagination,
    onSearch,
    handleSearch,
    handleSizeChange,
    handleCurrentChange,
    resetForm,
    handleDelete
  };
}
