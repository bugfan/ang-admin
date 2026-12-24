<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { useWebvpnBase } from "./utils/hook";
import editForm from "./form/index.vue";
import PageHeader from "@/components/PageHeader/index.vue";
import { PureTableBar } from "@/components/RePureTableBar";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";
import { message } from "@/utils/message";
import { ElMessageBox } from "element-plus";
import { createWebvpnBase, updateWebvpnBase } from "@/api/webvpn";

import Delete from "~icons/ep/delete";
import EditPen from "~icons/ep/edit-pen";
import AddFill from "~icons/ri/add-circle-line";
import CheckIcon from "~icons/ep/check";
import CloseIcon from "~icons/ep/close";
import Refresh from "~icons/ep/refresh";
import Search from "~icons/ep/search";

defineOptions({
  name: "AppWebvpnBase"
});

const { t } = useI18n();
const searchFormRef = ref();
const tableRef = ref();
const createEditFormRef = ref();

// View Mode: 'list' | 'new' | 'edit'
const showView = ref<"list" | "new" | "edit">("list");
const formInline = ref<any>({});
const saving = ref(false);

const {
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
} = useWebvpnBase(t, tableRef);

function getDefaultFormInline() {
  return {
    title: t("webvpnBase.addTitle", "添加基础域"),
    id: undefined,
    name: "",
    hostname: "",
    port: "443",
    tls: true,
    h2: true,
    certificate: "",
    auth_id: null,
    rules: "[]",
    fallback: "404",
    tls_fingerprint: "mirror",
    status: 1,
    site_count: 0,
    protected_site_count: 0,
    remark: ""
  };
}

function getFormInlineFromRow(row: any) {
  return {
    title: `${t("webvpnBase.editTitle", "编辑基础域")} (${row.Name || row.name})`,
    id: row.Id || row.id,
    name: row.Name || row.name || "",
    hostname: row.Hostname || row.hostname || "",
    port: String(row.Port || row.port || "443"),
    tls: (row.TLS ?? row.tls ?? true) !== false,
    h2: (row.H2 ?? row.h2 ?? true) !== false,
    certificate: row.Certificate || row.certificate || "",
    auth_id: row.auth_id || null,
    rules: row.Rules || row.rules || "[]",
    fallback: row.Fallback || row.fallback || "404",
    tls_fingerprint: row.TLSFingerprint || row.tls_fingerprint || "mirror",
    status: row.Status ?? row.status ?? 1,
    site_count: Number(row.SiteCount ?? row.site_count ?? 0),
    protected_site_count: Number(row.ProtectedSiteCount ?? row.protected_site_count ?? 0),
    remark: row.Remark || row.remark || ""
  };
}

function handleAddPage() {
  formInline.value = getDefaultFormInline();
  showView.value = "new";
}

function handleEditPage(row: any) {
  formInline.value = getFormInlineFromRow(row);
  showView.value = "edit";
}

function handleCancelPage() {
  showView.value = "list";
}

async function handleSaveSubmit() {
  if (!createEditFormRef.value) return;
  const FormRef = createEditFormRef.value.getRef();
  if (!FormRef) return;

  FormRef.validate(async (valid: boolean) => {
    if (valid) {
      const formData = createEditFormRef.value.newFormInline;
      const hasAuth = !!formData.auth_id;
      const pCount = Number(formData.protected_site_count || 0);
      if (!hasAuth && pCount > 0) {
        try {
          await ElMessageBox.confirm(
            t("webvpnBase.noAuthConfirmMsg", { count: pCount }),
            t("webvpnBase.noAuthConfirmTitle", "未配置认证流预警"),
            {
              confirmButtonText: t("webvpnBase.continueSave", "仍要保存"),
              cancelButtonText: t("common.cancel", "取消"),
              type: "warning"
            }
          );
        } catch {
          return;
        }
      }

      saving.value = true;
      try {
        const payload = {
          name: formData.name,
          hostname: formData.hostname,
          port: String(formData.port),
          tls: formData.tls,
          h2: formData.h2,
          certificate: formData.certificate,
          auth_id: formData.auth_id,
          rules: formData.rules || "[]",
          fallback: formData.fallback,
          tls_fingerprint: formData.tls_fingerprint || "mirror",
          status: formData.status,
          remark: formData.remark
        };

        let res;
        if (showView.value === "edit") {
          res = await updateWebvpnBase(formData.id, payload);
        } else {
          res = await createWebvpnBase(payload);
        }

        if (res.code === 0) {
          message(
            showView.value === "edit"
              ? t("webvpnBase.updateSuccess", "更新基础域成功")
              : t("webvpnBase.addSuccess", "创建基础域成功"),
            { type: "success" }
          );
          showView.value = "list";
          onSearch();
        } else {
          message(res.message || t("common.failed", "操作失败"), {
            type: "error"
          });
        }
      } catch (err: any) {
        message(err.message || t("common.failed", "操作失败"), {
          type: "error"
        });
      } finally {
        saving.value = false;
      }
    }
  });
}
</script>

<template>
  <div class="main">
    <!-- List View -->
    <div v-if="showView === 'list'">
      <el-form
        ref="searchFormRef"
        :inline="true"
        :model="form"
        class="search-form bg-bg_color w-full px-3 sm:px-6 pt-3 pb-1 overflow-auto mb-3 rounded-xl border border-(--el-border-color-lighter) shadow-2xs"
      >
        <el-form-item :label="t('webvpnBase.name', '名称')" prop="name">
          <el-input
            v-model="form.name"
            :placeholder="t('webvpnBase.namePlaceholder', '请输入名称')"
            clearable
            class="w-full sm:w-50!"
            @keyup.enter="handleSearch"
            @clear="handleSearch"
          />
        </el-form-item>

        <el-form-item
          :label="t('webvpnBase.hostname', '泛域名')"
          prop="hostname"
        >
          <el-input
            v-model="form.hostname"
            :placeholder="t('webvpnBase.hostnamePlaceholder', '请输入泛域名')"
            clearable
            class="w-full sm:w-50!"
            @keyup.enter="handleSearch"
            @clear="handleSearch"
          />
        </el-form-item>

        <el-form-item>
          <el-button
            type="primary"
            :icon="useRenderIcon(Search)"
            :loading="loading"
            @click="handleSearch"
          >
            {{ t("buttons.pureSearch", "搜索") }}
          </el-button>
          <el-button
            :icon="useRenderIcon(Refresh)"
            @click="resetForm(searchFormRef)"
          >
            {{ t("buttons.pureReset", "重置") }}
          </el-button>
        </el-form-item>
      </el-form>

      <PureTableBar
        :title="t('webvpnBase.title', '基础域')"
        :columns="columns"
        @refresh="onSearch"
      >
        <template #buttons>
          <el-button
            type="primary"
            :icon="useRenderIcon(AddFill)"
            @click="handleAddPage"
          >
            {{ t("buttons.pureAdd", "添加") }}
          </el-button>
        </template>
        <template v-slot="{ size, dynamicColumns }">
          <pure-table
            ref="tableRef"
            row-key="id"
            align-whole="center"
            table-layout="auto"
            :loading="loading"
            :size="size"
            :adaptive="true"
            :data="dataList"
            :columns="dynamicColumns"
            :pagination="pagination"
            :paginationSmall="size === 'small'"
            :header-cell-style="{
              background: 'var(--el-fill-color-light)',
              color: 'var(--el-text-color-primary)',
              fontWeight: 'bold'
            }"
            @page-size-change="handleSizeChange"
            @page-current-change="handleCurrentChange"
          >
            <template #operation="{ row }">
              <div class="flex-c space-x-2 whitespace-nowrap">
                <el-button
                  class="reset-margin"
                  link
                  type="primary"
                  :size="size"
                  :icon="useRenderIcon(EditPen)"
                  @click="handleEditPage(row)"
                >
                  {{ t("common.edit", "编辑") }}
                </el-button>
                <el-popconfirm
                  :title="
                    t('webvpnBase.deleteConfirm', {
                      name: row.Name || row.name
                    })
                  "
                  @confirm="handleDelete(row)"
                >
                  <template #reference>
                    <el-button
                      class="reset-margin"
                      link
                      type="danger"
                      :size="size"
                      :icon="useRenderIcon(Delete)"
                    >
                      {{ t("common.delete", "删除") }}
                    </el-button>
                  </template>
                </el-popconfirm>
              </div>
            </template>
          </pure-table>
        </template>
      </PureTableBar>
    </div>

    <!-- Create / Edit Full Page Mode -->
    <div
      v-else-if="showView === 'new' || showView === 'edit'"
      class="p-3 sm:p-5 bg-bg_color rounded-xl border border-(--el-border-color-lighter) shadow-2xs"
    >
      <PageHeader
        :title="formInline.title"
        :description="
          t(
            'webvpnBase.headerDesc',
            '配置 WebVPN 底座泛域名网关、监听端口、SSL 证书及安全策略'
          )
        "
        :backTitle="t('webvpnBase.backToList', '返回基础域列表')"
        @back="handleCancelPage"
      >
        <template #actions>
          <el-button :icon="useRenderIcon(CloseIcon)" @click="handleCancelPage">
            {{ t("common.cancel", "取消") }}
          </el-button>
          <el-button
            type="primary"
            :loading="saving"
            :icon="useRenderIcon(CheckIcon)"
            @click="handleSaveSubmit"
          >
            {{ t("common.save", "保存") }}
          </el-button>
        </template>
      </PageHeader>

      <!-- Full-width form view -->
      <editForm ref="createEditFormRef" :formInline="formInline" />

      <!-- Bottom Actions -->
      <div
        class="flex items-center justify-end space-x-3 pt-4 mt-4 border-t border-(--el-border-color-lighter)"
      >
        <el-button :icon="useRenderIcon(CloseIcon)" @click="handleCancelPage">
          {{ t("common.cancel", "取消") }}
        </el-button>
        <el-button
          type="primary"
          :loading="saving"
          :icon="useRenderIcon(CheckIcon)"
          @click="handleSaveSubmit"
        >
          {{ t("common.save", "保存") }}
        </el-button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.search-form :deep(.el-form-item) {
  margin-bottom: 12px;
}

:deep(.el-table .el-table__header th.el-table__cell .cell) {
  white-space: nowrap !important;
  word-break: keep-all !important;
}

@media (max-width: 640px) {
  .search-form :deep(.el-form-item) {
    margin-right: 0;
    width: 100%;
  }
}
</style>
