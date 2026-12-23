import { reactive, ref, onMounted } from "vue";
import type { PaginationProps } from "@pureadmin/table";
import { message } from "@/utils/message";
import { createPaginationConfig, setStoredPageSize } from "@/utils/pagination";
import { getUserList, deleteUser, updateUser, type UserItem } from "@/api/user";
import { getUserGroupList, type UserGroupItem } from "@/api/user-group";

export function useUser(t: Function, tableRef: any) {
  const form = reactive({
    query: "",
    source_type: "",
    status: ""
  });
  const dataList = ref<UserItem[]>([]);
  const groupList = ref<UserGroupItem[]>([]);
  const groupMap = ref<Record<number, string>>({});
  const loading = ref(true);
  let latestRequestId = 0;

  const PAGE_SIZE_KEY = "user";
  const pagination = reactive<PaginationProps>(
    createPaginationConfig(PAGE_SIZE_KEY)
  );

  async function fetchGroups() {
    try {
      const res = await getUserGroupList();
      groupList.value = res.data.list;
      const gMap: Record<number, string> = {};
      res.data.list.forEach((g: any) => {
        const id = g.Id || g.id;
        gMap[id] = g.Name || g.name;
      });
      groupMap.value = gMap;
    } catch (e) {}
  }

  const columns: TableColumnList = [
    {
      label: "ID",
      align: "center",
      prop: "Id",
      width: 70,
      formatter: row => row.Id || row.id
    },
    {
      label: t("identity.username", "用户名"),
      align: "center",
      prop: "Username",
      minWidth: 130,
      cellRenderer: scope => {
        const row = scope.row;
        return (
          <span class="font-semibold text-sm text-(--el-text-color-primary)">
            {row.Username || row.username}
          </span>
        );
      }
    },
    {
      label: t("identity.fullName", "姓名/昵称"),
      align: "center",
      prop: "FullName",
      minWidth: 120,
      formatter: row => row.FullName || row.full_name || "-"
    },
    {
      label: t("identity.boundAccounts", "身份绑定"),
      align: "center",
      minWidth: 140,
      cellRenderer: scope => {
        const row = scope.row;
        const rad = row.RadiusUsername || row.radius_username;
        const cas = row.CasUsername || row.cas_username;
        const oauth = row.OAuthOpenID || row.oauth_openid;
        if (!rad && !cas && !oauth) {
          return <span class="text-gray-400 text-xs">-</span>;
        }
        return (
          <div class="flex flex-col items-center gap-1">
            {rad && (
              <el-tag size="small" type="primary" effect="plain">
                RADIUS: {rad}
              </el-tag>
            )}
            {cas && (
              <el-tag size="small" type="success" effect="plain">
                CAS: {cas}
              </el-tag>
            )}
            {oauth && (
              <el-tag size="small" type="warning" effect="plain">
                OAuth: {oauth}
              </el-tag>
            )}
          </div>
        );
      }
    },
    {
      label: t("identity.belongGroups", "所属用户组"),
      align: "center",
      prop: "GroupIds",
      minWidth: 160,
      cellRenderer: scope => {
        const row = scope.row;
        const gIdsRaw = row.GroupIds || row.group_ids || "[]";
        let gIds: number[] = [];
        try {
          gIds = typeof gIdsRaw === "string" ? JSON.parse(gIdsRaw) : gIdsRaw;
        } catch (e) {}

        if (!Array.isArray(gIds) || gIds.length === 0) {
          return <span class="text-gray-400 text-xs">-</span>;
        }

        return (
          <div class="flex flex-wrap justify-center gap-1">
            {gIds.map(gid => {
              const name = groupMap.value[gid] || `Group #${gid}`;
              return (
                <el-tag size="small" type="info" effect="light">
                  {name}
                </el-tag>
              );
            })}
          </div>
        );
      }
    },

    {
      label: t("identity.mobile", "手机号"),
      align: "center",
      prop: "Mobile",
      minWidth: 120,
      formatter: row => row.Mobile || row.mobile || "-"
    },
    {
      label: t("identity.status", "状态"),
      align: "center",
      prop: "Status",
      width: 90,
      align: "center",
      cellRenderer: scope => {
        const row = scope.row;
        const id = row.Id || row.id;
        return (
          <el-switch
            v-model={row.status}
            active-value={1}
            inactive-value={0}
            onChange={async (val: number) => {
              try {
                const res = await updateUser(id, {
                  id,
                  status: val,
                  username: row.Username || row.username
                });
                if (res && res.code === 0) {
                  message(t("common.operationSuccess", "操作成功"), {
                    type: "success"
                  });
                } else {
                  row.status = val === 1 ? 0 : 1;
                  message(
                    res?.message || t("common.operationFailed", "操作失败"),
                    { type: "error" }
                  );
                }
              } catch (e) {
                row.status = val === 1 ? 0 : 1;
              }
            }}
          />
        );
      }
    },
    {
      label: t("identity.expireAt", "有效期"),
      align: "center",
      prop: "ExpireAt",
      minWidth: 150,
      formatter: row => {
        const val = row.ExpireAt || row.expire_at;
        return val ? val : "永久有效";
      }
    },
    {
      label: t("identity.operation", "操作"),
      align: "center",
      fixed: "right",
      width: 190,
      slot: "operation"
    }
  ];

  async function onSearch() {
    const reqId = ++latestRequestId;
    loading.value = true;
    try {
      const { code, data } = await getUserList({
        query: form.query,
        source_type: form.source_type,
        status: form.status,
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
    form.query = "";
    form.source_type = "";
    form.status = "";
    pagination.currentPage = 1;
    onSearch();
  }

  async function handleDelete(row: any) {
    const id = row.Id || row.id;
    try {
      const res = await deleteUser(id);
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

  onMounted(async () => {
    await fetchGroups();
    onSearch();
  });

  return {
    form,
    loading,
    columns,
    dataList,
    groupList,
    groupMap,
    pagination,
    onSearch,
    handleSearch,
    handleSizeChange,
    handleCurrentChange,
    resetForm,
    handleDelete
  };
}
