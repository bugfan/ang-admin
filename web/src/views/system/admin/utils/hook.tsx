import "./reset.css";
import dayjs from "dayjs";
import editForm from "../form/index.vue";
import { message } from "@/utils/message";
import { addDialog } from "@/components/ReDialog";
import type { PaginationProps } from "@pureadmin/table";
import { getKeyList, deviceDetection } from "@pureadmin/utils";
import { createPaginationConfig, setStoredPageSize } from "@/utils/pagination";
import {
  getUserList,
  registerUser,
  updateUser,
  deleteUser
} from "@/api/system";
import { ElMessageBox } from "element-plus";
import { type Ref, h, ref, toRaw, computed, reactive, onMounted } from "vue";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";
import { useUserStoreHook } from "@/store/modules/user";
import EditPen from "~icons/ep/edit-pen";
import Delete from "~icons/ep/delete";

export function useAdmin(t: any, tableRef: Ref) {
  const form = reactive({
    username: ""
  });
  const formRef = ref();
  const dataList = ref([]);
  const loading = ref(true);
  const selectedNum = ref(0);
  let latestRequestId = 0;
  const PAGE_SIZE_KEY = "admin";
  const pagination = reactive<PaginationProps>(
    createPaginationConfig(PAGE_SIZE_KEY)
  );
  const columns = computed<TableColumnList>(() => [
    {
      label: t("admin.selectionColumn"),
      type: "selection",
      fixed: "left",
      reserveSelection: true,
      hide: !useUserStoreHook().is_super_admin
    },
    {
      label: t("admin.id"),
      prop: "Id",
      width: 90
    },
    {
      label: t("admin.username"),
      prop: "Username",
      minWidth: 130
    },
    {
      label: t("admin.isSuperAdmin"),
      prop: "is_super_admin",
      minWidth: 100,
      cellRenderer: scope => {
        const isSuper =
          scope.row.is_super_admin ?? scope.row.IsSuperAdmin ?? false;
        return (
          <el-tag type={isSuper ? "success" : "info"} effect="plain">
            {isSuper ? t("admin.isSuperAdmin") : t("admin.commonAdmin")}
          </el-tag>
        );
      }
    },
    {
      label: t("admin.createTime"),
      minWidth: 160,
      prop: "CreatedAt",
      formatter: row => {
        const timeVal = row.CreatedAt || row.created_at;
        return timeVal && dayjs(timeVal).isValid() && dayjs(timeVal).year() > 1
          ? dayjs(timeVal).format("YYYY-MM-DD HH:mm:ss")
          : "-";
      }
    },
    {
      label: t("admin.operation"),
      fixed: "right",
      width: 180,
      slot: "operation"
    }
  ]);

  async function handleDelete(row) {
    const targetId = row.Id || row.id;
    const { code, message: msg } = await deleteUser({ id: targetId });
    if (code === 0) {
      message(`${t("admin.delete")} ID: ${targetId} success`, {
        type: "success"
      });
      onSearch();
    } else {
      message(msg, { type: "error" });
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

  function handleSelectionChange(val) {
    selectedNum.value = val.length;
    tableRef.value.setAdaptive();
  }

  function onSelectionCancel() {
    selectedNum.value = 0;
    tableRef.value.getTableRef().clearSelection();
  }

  async function onbatchDel() {
    const curSelected = tableRef.value.getTableRef().getSelectionRows();
    const ids = curSelected.map(item => item.Id || item.id);
    const { code, message: msg } = await deleteUser({ ids });
    if (code === 0) {
      message(`${t("admin.batchDelete")} ID: ${ids.join(",")} success`, {
        type: "success"
      });
      tableRef.value.getTableRef().clearSelection();
      onSearch();
    } else {
      message(msg, { type: "error" });
    }
  }

  async function onSearch() {
    const reqId = ++latestRequestId;
    loading.value = true;
    try {
      const { code, data } = await getUserList({
        ...toRaw(form),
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

  const resetForm = formEl => {
    if (!formEl) return;
    formEl.resetFields();
    pagination.currentPage = 1;
    onSearch();
  };

  function openDialog(title = "", row?: any) {
    addDialog({
      title: `${title}`,
      props: {
        formInline: {
          title,
          id: row?.Id ?? row?.id ?? undefined,
          username: row?.Username ?? row?.username ?? "",
          password: row?.Password ?? row?.password ?? "",
          repeatPassword: "",
          is_super_admin: row?.is_super_admin ?? row?.IsSuperAdmin ?? false,
          description: row?.Description ?? row?.description ?? ""
        }
      },
      width: "46%",
      draggable: true,
      fullscreen: deviceDetection(),
      fullscreenIcon: true,
      closeOnClickModal: false,
      contentRenderer: () => h(editForm, { ref: formRef, formInline: null }),
      beforeSure: (done, { options }) => {
        const FormRef = formRef.value.getRef();
        const curData = options.props.formInline;
        FormRef.validate(async valid => {
          if (valid) {
            if (title === t("admin.addAdmin")) {
              const { code, message: msg } = await registerUser(curData);
              if (code !== 0) {
                message(msg, { type: "error" });
                return;
              }
            } else {
              const { code, message: msg } = await updateUser(curData);
              if (code !== 0) {
                message(msg, { type: "error" });
                return;
              }
            }
            message(`${title} ${curData.username} success`, {
              type: "success"
            });
            done();
            onSearch();
          }
        });
      }
    });
  }

  onMounted(async () => {
    onSearch();
  });

  return {
    form,
    loading,
    columns,
    dataList,
    selectedNum,
    pagination,
    deviceDetection,
    onSearch,
    handleSearch,
    resetForm,
    onbatchDel,
    openDialog,
    handleDelete,
    handleSizeChange,
    onSelectionCancel,
    handleCurrentChange,
    handleSelectionChange
  };
}
