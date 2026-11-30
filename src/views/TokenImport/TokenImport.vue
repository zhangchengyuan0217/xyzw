<template>
  <div class="token-import-page">
    <div class="container">
      <!-- 页面头部 -->
      <div class="page-header">
        <div class="header-content">
          <div class="header-top">
            <BackButton class="page-back" />
            <img src="/icons/xiaoyugan.png" alt="XYZW" class="brand-logo" />
            <!-- 主题切换按钮 -->
            <ThemeToggle />
          </div>
          <h1>账号管理</h1>
        </div>
      </div>

      <!-- 限流等待提示 -->
      <NAlert
        v-if="rateLimitWaiting"
        type="warning"
        style="margin-bottom: 16px"
      >
        {{ rateLimitMessage }}
      </NAlert>

      <!-- Token导入区域 -->
      <a-modal
        class="token-import-modal"
        v-model:visible="showImportForm"
        width="52rem"
        :footer="false"
        :default-visible="!tokenStore.hasTokens"
      >
        <template #title>
          <h2>添加账号</h2>
        </template>
        <div v-show="!rolePicking" class="card-header">
          <!-- 导入方式选择：前两项常显，其余收进下拉 -->
          <div class="import-method-tabs">
            <n-radio-group v-model:value="importMethod" size="small">
              <n-radio-button value="wxQrcode"> 微信扫码获取 </n-radio-button>
              <n-radio-button value="mobile"> 手机号验证码 </n-radio-button>
            </n-radio-group>
            <n-dropdown
              trigger="click"
              :options="moreImportOptions"
              @select="selectMoreImportMethod"
            >
              <n-button
                size="small"
                class="more-import-btn"
                :type="moreImportActive ? 'primary' : 'default'"
              >
                {{ moreImportLabel }}
                <NIcon size="14" class="more-import-caret">
                  <ChevronDown />
                </NIcon>
              </n-button>
            </n-dropdown>
          </div>
        </div>
        <div class="card-body import-modal-body">
          <ManualTokenForm
            @cancel="() => (showImportForm = false)"
            @ok="() => (showImportForm = false)"
            v-if="importMethod === 'manual'"
          />
          <UrlTokenForm
            @cancel="() => (showImportForm = false)"
            @ok="() => (showImportForm = false)"
            v-if="importMethod === 'url'"
          />
          <WxQrcodeForm
            @cancel="() => (showImportForm = false)"
            @ok="() => (showImportForm = false)"
            @picking="rolePicking = $event"
            v-if="importMethod === 'wxQrcode'"
          />
          <MobileTokenForm
            @cancel="() => (showImportForm = false)"
            @ok="() => (showImportForm = false)"
            @picking="rolePicking = $event"
            v-if="importMethod === 'mobile'"
          />
          <BinTokenForm
            @cancel="() => (showImportForm = false)"
            @ok="() => (showImportForm = false)"
            v-if="importMethod === 'bin'"
          />
          <SingleBinTokenForm
            @cancel="() => (showImportForm = false)"
            @ok="() => (showImportForm = false)"
            v-if="importMethod === 'singlebin'"
          />
        </div>
      </a-modal>

      <!-- Token列表 -->
      <div v-if="tokenStore.hasTokens" class="tokens-section">
        <div class="section-header">
          <div class="section-main">
            <div class="section-title-row">
              <h2>我的账号列表 ({{ tokenStore.gameTokens.length }}个)</h2>
            </div>
          </div>
          <div class="account-toolbar">
            <n-button
              v-if="!showImportForm"
              type="primary"
              size="small"
              @click="showImportForm = true"
            >
              <template #icon>
                <NIcon><Add /></NIcon>
              </template>
              添加账号
            </n-button>
            <n-dropdown :options="pageMenuOptions" @select="handlePageMenu">
              <n-button size="small">更多功能</n-button>
            </n-dropdown>
          </div>
          <div
            v-if="multiGameSelectedTokenIds.size > 0"
            class="selection-bar"
          >
            <span>已选 {{ multiGameSelectedTokenIds.size }} 个</span>
            <n-button
              text
              size="small"
              :disabled="isOpeningMultiGame"
              @click="selectAllMultiGameTokens"
            >
              {{ allMultiGameTokensSelected ? "已全选" : "全选" }}
            </n-button>
            <n-button
              text
              size="small"
              :disabled="isOpeningMultiGame"
              @click="clearMultiGameTokenSelection"
            >
              清空
            </n-button>
            <n-button
              size="small"
              type="primary"
              :disabled="isOpeningMultiGame"
              :loading="isOpeningMultiGame"
              @click="openSelectedGames"
            >
              进入游戏
            </n-button>
          </div>
        </div>

        <div class="tokens-list">
          <n-card
            v-for="gameToken in sortedTokens"
            :key="gameToken.id"
            size="small"
            class="account-card"
          >
            <div class="account-card__top">
              <span class="multi-game-token-checkbox" @click.stop>
                <n-checkbox
                  :checked="multiGameSelectedTokenIds.has(gameToken.id)"
                  :disabled="isOpeningMultiGame"
                  :aria-label="`选择 ${gameToken.name}`"
                  @update:checked="
                    (checked) =>
                      setMultiGameTokenSelected(gameToken.id, checked)
                  "
                />
              </span>
              <n-avatar
                v-if="gameToken.avatar"
                :src="gameToken.avatar"
                round
                size="small"
                fallback-src="/icons/xiaoyugan.png"
              />
              <div class="account-card__info">
                <div class="account-card__name">{{ gameToken.name }}</div>
                <div class="account-card__line">
                  <div class="account-card__meta">
                    <span v-if="gameToken.server">{{ gameToken.server }}</span>
                    <span>{{
                      isPermanentToken(gameToken) ? "长期" : "临时"
                    }}</span>
                  </div>
                  <n-button
                    size="small"
                    type="primary"
                    secondary
                    class="account-card__enter"
                    :loading="connectingTokens.has(gameToken.id)"
                    @click.stop="startTaskManagement(gameToken)"
                  >
                    进入
                  </n-button>
                  <n-dropdown
                    :options="getTokenActions(gameToken)"
                    @select="(key) => handleTokenAction(key, gameToken)"
                  >
                    <n-button size="small" circle @click.stop>
                      <template #icon>
                        <NIcon><EllipsisHorizontal /></NIcon>
                      </template>
                    </n-button>
                  </n-dropdown>
                </div>
                <div
                  v-if="editingRemark === gameToken.id"
                  class="account-card__remark"
                  @click.stop
                >
                  <n-input
                    v-model:value="tempRemarks[gameToken.id]"
                    size="small"
                    placeholder="添加备注..."
                    autofocus
                    @blur="saveRemark(gameToken)"
                    @keyup.enter="saveRemark(gameToken)"
                    @keyup.esc="cancelEditRemark()"
                  />
                </div>
                <div v-else-if="gameToken.remark" class="account-card__remark">
                  {{ gameToken.remark }}
                </div>
              </div>
            </div>
          </n-card>
        </div>
      </div>

      <!-- 空状态 -->
      <a-empty v-if="!tokenStore.hasTokens && !showImportForm">
        <template #image>
          <i class="mdi:bed-empty"></i>
        </template>
        暂无账号
        <a-button type="link" @click="openshowImportForm">添加账号</a-button>
      </a-empty>
    </div>

    <!-- 编辑Token模态框 -->
    <n-modal
      v-model:show="showEditModal"
      preset="card"
      title="编辑Token"
      style="width: 500px"
    >
      <n-form
        ref="editFormRef"
        :model="editForm"
        :rules="editRules"
        label-placement="left"
        label-width="80px"
      >
        <n-form-item label="名称" path="name">
          <n-input v-model:value="editForm.name" />
        </n-form-item>
        <n-form-item label="Token字符串" path="token">
          <n-input
            v-model:value="editForm.token"
            type="textarea"
            :rows="3"
            placeholder="粘贴Token字符串..."
            clearable
          />
        </n-form-item>
        <n-form-item label="服务器">
          <n-input v-model:value="editForm.server" />
        </n-form-item>
        <n-form-item label="WebSocket地址">
          <n-input v-model:value="editForm.wsUrl" />
        </n-form-item>
        <n-form-item label="备注">
          <n-input
            v-model:value="editForm.remark"
            type="textarea"
            :rows="2"
            placeholder="添加备注信息..."
          />
        </n-form-item>
      </n-form>

      <template #footer>
        <div class="modal-actions">
          <n-button @click="showEditModal = false"> 取消 </n-button>
          <n-button type="primary" @click="saveEdit"> 保存 </n-button>
        </div>
      </template>
    </n-modal>
  </div>
</template>

<script setup>
import {
  Add,
  ChevronDown,
  Copy,
  Create,
  DownloadOutline,
  EllipsisHorizontal,
  GameController,
  Home,
  List,
  Menu,
  Refresh,
  Rocket,
  Star,
  SyncCircle,
  TrashBin,
} from "@vicons/ionicons5";
import lz4 from "lz4js";
import { NAlert, NIcon, useDialog, useMessage } from "naive-ui";
import { computed, h, onMounted, onUnmounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import useIndexedDB from "@/hooks/useIndexedDB";

import { $emit } from "@/stores/events/index.ts";
import { useTokenStore } from "@/stores/tokenStore";
import {
  buildRoleBin,
  downloadBinFile,
  getBinPayload,
  getRoleBinFileName,
} from "@/utils/binFile";
import { prepareMultiGameLaunch } from "@/utils/gameLauncher";
import {
  pruneTokenSelection,
  selectAllTokenIds,
  toggleTokenSelection,
} from "@/utils/gameSelection";
import { scheduleAuthUserRequest, transformToken } from "@/utils/token";
import {
  generateBinFromCombUser,
  refreshTokenFromCombUser,
  roleIndexFromServerId,
} from "@/utils/wechatForceLogout";
import BinTokenForm from "./BinTokenForm.vue";
import ManualTokenForm from "./ManualTokenForm.vue";
import MobileTokenForm from "./MobileTokenForm.vue";
import SingleBinTokenForm from "./SingleBinTokenForm.vue";
import UrlTokenForm from "./UrlTokenForm.vue";
import WxQrcodeForm from "./WxQrcodeForm.vue";
// 接收路由参数
const props = defineProps({
  token: String,
  name: String,
  server: String,
  wsUrl: String,
  api: String,
  auto: Boolean,
});
const { getArrayBuffer, storeArrayBuffer, deleteArrayBuffer } = useIndexedDB();
const route = useRoute();
const router = useRouter();
const message = useMessage();
const dialog = useDialog();
const tokenStore = useTokenStore();

// 限流等待状态
const rateLimitWaiting = ref(false);
const rateLimitMessage = ref("");

// 响应式数据
const showImportForm = ref(false);
const isImporting = ref(false);
const showEditModal = ref(false);

const editFormRef = ref(null);
const editingToken = ref(null);
const importMethod = ref("wxQrcode");
const rolePicking = ref(false);
watch(importMethod, () => {
  rolePicking.value = false;
});
const moreImportMethods = [
  { key: "manual", label: "手动输入" },
  { key: "url", label: "URL获取" },
  { key: "bin", label: "BIN多角色获取" },
  { key: "singlebin", label: "BIN单角色获取" },
];
const moreImportActive = computed(() =>
  moreImportMethods.some((item) => item.key === importMethod.value),
);
const moreImportLabel = computed(() => {
  const current = moreImportMethods.find(
    (item) => item.key === importMethod.value,
  );
  return current ? current.label : "更多方式";
});
const moreImportOptions = computed(() =>
  moreImportMethods.map((item) => ({
    key: item.key,
    label: item.label,
    props: {
      class:
        item.key === importMethod.value ? "import-method-option-active" : "",
    },
  })),
);
const selectMoreImportMethod = (key) => {
  importMethod.value = key;
};
const refreshingTokens = ref(new Set());
const connectingTokens = ref(new Set());
const dragIndex = ref(null);
const multiGameSelectedTokenIds = ref(new Set());
const isOpeningMultiGame = ref(false);

// 备注编辑状态管理
const editingRemark = ref(null); // 当前正在编辑备注的tokenId
const tempRemarks = ref({}); // 临时保存编辑中的备注内容

const sortedTokens = computed(() => {
  return [...tokenStore.gameTokens].sort((tokenA, tokenB) =>
    (tokenA.name || "").localeCompare(tokenB.name || "", "zh"),
  );
});

const selectedMultiGameTokens = computed(() =>
  sortedTokens.value.filter((token) =>
    multiGameSelectedTokenIds.value.has(token.id),
  ),
);
const allMultiGameTokensSelected = computed(
  () =>
    sortedTokens.value.length > 0 &&
    selectedMultiGameTokens.value.length === sortedTokens.value.length,
);

function setMultiGameTokenSelected(tokenId, checked) {
  multiGameSelectedTokenIds.value = toggleTokenSelection(
    multiGameSelectedTokenIds.value,
    tokenId,
    checked,
  );
}

function selectAllMultiGameTokens() {
  multiGameSelectedTokenIds.value = selectAllTokenIds(sortedTokens.value);
}

function clearMultiGameTokenSelection() {
  multiGameSelectedTokenIds.value = new Set();
}

watch(
  () => tokenStore.gameTokens.map((token) => token.id),
  () => {
    multiGameSelectedTokenIds.value = pruneTokenSelection(
      multiGameSelectedTokenIds.value,
      tokenStore.gameTokens,
    );
  },
);

const handleDragStart = (index, event) => {
  dragIndex.value = index;
  event.dataTransfer.effectAllowed = "move";
  // 可以在这里设置拖拽时的预览图等
};

const handleDragOver = (event) => {
  event.preventDefault(); // 允许放置
  event.dataTransfer.dropEffect = "move";
};

const handleDrop = (index, event) => {
  event.preventDefault();
  if (dragIndex.value === null || dragIndex.value === index) return;

  // 使用当前显示的列表（sortedTokens）来进行重新排序
  // 这样可以确保用户看到的顺序就是最终保存的顺序
  const currentTokens = [...sortedTokens.value];
  const draggedItem = currentTokens[dragIndex.value];

  // 移动元素
  currentTokens.splice(dragIndex.value, 1);
  currentTokens.splice(index, 0, draggedItem);

  // 更新 store
  tokenStore.gameTokens = currentTokens;

  dragIndex.value = null;
};

// 编辑表单
const editForm = reactive({
  name: "",
  token: "",
  server: "",
  wsUrl: "",
  remark: "",
});

const editRules = {
  name: [{ required: true, message: "请输入Token名称", trigger: "blur" }],
  token: [{ required: true, message: "请输入Token字符串", trigger: "blur" }],
};

const bulkOptions = [
  { label: "刷新所有Token", key: "refreshAll" },
  { label: "更新token信息", key: "updateInfo" },
  { label: "导出所有Token", key: "export" },
  { label: "导入Token文件", key: "import" },
  { label: "清理过期Token", key: "clean" },
  { label: "断开所有连接", key: "disconnect" },
  { label: "清除所有Token", key: "clear" },
];

const pageMenuOptions = [
  { label: "打开游戏", key: "open-game" },
  { label: "批量功能", key: "dashboard" },
  { label: "主线推关", key: "pushing" },
  { type: "divider", key: "page-menu-divider" },
  ...bulkOptions,
];

const handlePageMenu = (key) => {
  if (key === "open-game") {
    openGame();
    return;
  }
  if (key === "dashboard") {
    goToDashboard();
    return;
  }
  if (key === "pushing") {
    goToPushingLevels();
    return;
  }
  handleBulkAction(key);
};

const isPermanentToken = (token) =>
  ["url", "bin", "wxQrcode", "mobile", "wxForceLogout"].includes(
    token.importMethod,
  ) || Boolean(token.upgradedToPermanent);

/**
 * 手动打开Token管理卡片
 */
const openshowImportForm = () => {
  showImportForm.value = true;
};

// 刷新Token
const refreshToken = async (token) => {
  refreshingTokens.value.add(token.id);

  try {
    if (token.importMethod === "url") {
      // 有源URL的token - 从URL重新获取（使用限流）
      const data = await scheduleAuthUserRequest(async () => {
        let response;

        const isLocalUrl =
          token.sourceUrl.startsWith(window.location.origin) ||
          token.sourceUrl.startsWith("/") ||
          token.sourceUrl.startsWith("http://localhost") ||
          token.sourceUrl.startsWith("http://127.0.0.1");

        if (isLocalUrl) {
          response = await fetch(token.sourceUrl);
        } else {
          try {
            response = await fetch(token.sourceUrl, {
              method: "GET",
              headers: {
                Accept: "application/json",
              },
              mode: "cors",
            });
          } catch (corsError) {
            throw new Error(
              `跨域请求被阻止。请确保目标服务器支持CORS。错误详情: ${corsError.message}`,
            );
          }
        }

        if (!response.ok) {
          throw new Error(
            `请求失败: ${response.status} ${response.statusText}`,
          );
        }

        const result = await response.json();

        if (!result.token) {
          throw new Error("返回数据中未找到token字段");
        }

        return result;
      });

      // 更新token信息
      tokenStore.updateToken(token.id, {
        token: data.token,
        server: data.server || token.server,
        lastRefreshed: Date.now(),
      });

      message.success("Token刷新成功");
    } else if (
      token.importMethod === "wxQrcode" ||
      token.importMethod === "bin" ||
      token.importMethod === "mobile" ||
      token.combUser ||
      token.importMethod === "wxForceLogout"
    ) {
      let refreshed = false;
      const canUseStoredBin =
        token.importMethod === "wxQrcode" ||
        token.importMethod === "bin" ||
        token.importMethod === "mobile";
      if (canUseStoredBin) {
        try {
          let userToken = await getArrayBuffer(token.id);
          let usedOldKey = false;
          if (!userToken) {
            userToken = await getArrayBuffer(token.name);
            usedOldKey = true;
          }
          if (userToken) {
            const newToken = await transformToken(userToken);
            tokenStore.updateToken(token.id, {
              token: newToken,
              lastRefreshed: Date.now(),
            });
            if (usedOldKey) {
              await storeArrayBuffer(token.id, userToken);
              await deleteArrayBuffer(token.name);
            }
            refreshed = true;
            message.success("Token刷新成功");
          }
        } catch (error) {
          console.warn("本地BIN刷新失败，改用登录凭据:", error);
        }
      }

      if (!refreshed && token.combUser) {
        const refreshedToken = await refreshTokenFromCombUser(token.combUser, {
          serverId: token.serverId,
          roleIndex: token.roleIndex,
          roleId: token.roleId,
        });
        tokenStore.updateToken(token.id, {
          token: refreshedToken.token,
          serverId: refreshedToken.role.serverId,
          roleId: refreshedToken.role.roleId,
          roleIndex: roleIndexFromServerId(refreshedToken.role.serverId),
          lastRefreshed: Date.now(),
        });
        refreshed = true;
        message.success("Token刷新成功");
      }

      if (!refreshed) {
        throw new Error(
          canUseStoredBin
            ? "未找到可用的本地BIN或登录凭据，请重新登录"
            : "该账号未保存登录凭据，无法自动刷新",
        );
      }
    } else {
      dialog.info({
        title: "重新获取Token",
        content: `Token "${token.name}" 是通过微信扫码登录导入的，没有配置自动刷新地址。

请选择以下操作：
1. 重新手动导入新的Token
2. 尝试重新连接现有Token`,
        positiveText: "重新导入",
        negativeText: "重新连接",
        onPositiveClick: () => {
          showImportForm.value = true;
          importMethod.value = "manual";
          importForm.name = token.name;
          importForm.server = token.server;
          importForm.wsUrl = token.wsUrl;
        },
        onNegativeClick: () => {
          // 断开现有连接
          if (tokenStore.getWebSocketStatus(token.id) === "connected") {
            tokenStore.closeWebSocketConnection(token.id);
          }

          // 尝试重新连接
          setTimeout(() => {
            tokenStore.createWebSocketConnection(
              token.id,
              token.token,
              token.wsUrl,
            );
            message.info("正在尝试重新连接...");
          }, 500);
        },
      });
      return;
    }

    // 如果当前token有连接，需要重新连接
    if (tokenStore.getWebSocketStatus(token.id) === "connected") {
      tokenStore.closeWebSocketConnection(token.id);
      setTimeout(() => {
        tokenStore.createWebSocketConnection(
          token.id,
          token.token,
          token.wsUrl,
        );
      }, 500);
    }
  } catch (error) {
    console.error("刷新Token失败:", error);
    message.error(error.message || "Token刷新失败");
  } finally {
    refreshingTokens.value.delete(token.id);
    // 关闭限流等待提示
    rateLimitWaiting.value = false;
  }
};

// 升级Token为长期有效
const upgradeTokenToPermanent = (token) => {
  dialog.warning({
    title: "升级为长期有效",
    content: `确认要将Token "${token.name}" 升级为长期有效吗？升级后该Token将不会因24小时未使用而被自动清理。`,
    positiveText: "确认升级",
    negativeText: "取消",
    onPositiveClick: () => {
      const success = tokenStore.upgradeTokenToPermanent(token.id);
      if (success) {
        message.success(`Token "${token.name}" 已升级为长期有效！`);
      } else {
        message.error("升级失败，该Token可能已经是长期有效状态");
      }
    },
  });
};


const getTokenActions = (token) => {
  const actions = [
    {
      label: token.remark ? "编辑备注" : "添加备注",
      key: "remark",
      icon: () => h(NIcon, null, { default: () => h(Create) }),
    },
    {
      label: "编辑",
      key: "edit",
      icon: () => h(NIcon, null, { default: () => h(Create) }),
    },
    {
      label: "复制Token",
      key: "copy",
      icon: () => h(NIcon, null, { default: () => h(Copy) }),
    },
    {
      label: "下载 BIN",
      key: "download-bin",
      icon: () => h(NIcon, null, { default: () => h(DownloadOutline) }),
    },
  ];

  // 根据Token类型添加刷新选项
  if (token.importMethod === "url" && token.sourceUrl) {
    actions.push({
      label: "从URL刷新",
      key: "refresh-url",
      icon: () => h(NIcon, null, { default: () => h(SyncCircle) }),
    });
  } else {
    actions.push({
      label: "重新获取",
      key: "refresh",
      icon: () => h(NIcon, null, { default: () => h(Refresh) }),
    });
  }

  if (!isPermanentToken(token)) {
    actions.push({
      label: "升级为长期",
      key: "upgrade",
      icon: () => h(NIcon, null, { default: () => h(Star) }),
    });
  }

  actions.push(
    { type: "divider" },
    {
      label: "删除",
      key: "delete",
      icon: () => h(NIcon, null, { default: () => h(TrashBin) }),
      props: { style: { color: "#e74c3c" } },
    },
  );

  return actions;
};

const handleTokenAction = async (key, token) => {
  switch (key) {
    case "remark":
      startEditRemark(token);
      break;
    case "edit":
      editToken(token);
      break;
    case "upgrade":
      upgradeTokenToPermanent(token);
      break;
    case "copy":
      copyToken(token);
      break;
    case "download-bin":
      downloadTokenBin(token);
      break;
    case "refresh":
      // 重新获取Token
      refreshToken(token);
      break;
    case "refresh-url":
      // URL获取的Token刷新
      refreshToken(token);
      break;
    case "delete":
      deleteToken(token);
      break;
  }
};

const editToken = (token) => {
  editingToken.value = token;
  Object.assign(editForm, {
    name: token.name,
    token: token.token,
    server: token.server || "",
    wsUrl: token.wsUrl || "",
    remark: token.remark || "",
  });
  showEditModal.value = true;
};

const saveEdit = async () => {
  if (!editFormRef.value || !editingToken.value) return;

  try {
    await editFormRef.value.validate();

    tokenStore.updateToken(editingToken.value.id, {
      name: editForm.name,
      token: editForm.token,
      server: editForm.server,
      wsUrl: editForm.wsUrl,
      remark: editForm.remark,
    });

    message.success("Token信息已更新");
    showEditModal.value = false;
    editingToken.value = null;
  } catch (error) {
    // 验证失败
  }
};

const copyToken = async (token) => {
  try {
    await navigator.clipboard.writeText(token.token);
    message.success("Token已复制到剪贴板");
  } catch (error) {
    message.error("复制失败");
  }
};

const downloadTokenBin = async (token) => {
  try {
    let sourceBin;
    if (token.combUser) {
      sourceBin = generateBinFromCombUser(token.combUser, token.serverId);
    } else {
      sourceBin = await getArrayBuffer(token.id);
      if (!sourceBin) sourceBin = await getArrayBuffer(token.name);
      if (!sourceBin) {
        throw new Error("该账号未保存 BIN 登录凭据，无法下载");
      }
    }

    const payload = getBinPayload(sourceBin);
    const serverId = token.serverId ?? payload.serverId;
    if (serverId === undefined || serverId === null || serverId === "") {
      throw new Error("BIN 登录凭据缺少区服信息");
    }

    const bin = buildRoleBin(payload, serverId);
    const fileName = getRoleBinFileName({
      serverId,
      roleId: token.roleId ?? token.id,
      name: token.name,
    });
    downloadBinFile(fileName, bin);
    message.success(`已开始下载: ${fileName}`);
  } catch (error) {
    console.error("下载 BIN 失败:", error);
    message.error(error.message || "下载 BIN 失败");
  }
};

// 快速编辑备注功能
const startEditRemark = (token) => {
  editingRemark.value = token.id;
  tempRemarks.value[token.id] = token.remark || "";
};

// 保存备注的通用函数
const saveCurrentRemark = () => {
  if (!editingRemark.value) return;

  const editingTokenId = editingRemark.value;
  const remark = tempRemarks.value[editingTokenId] || "";
  tokenStore.updateToken(editingTokenId, {
    remark,
  });
  editingRemark.value = null;
  message.success("备注已保存");
};

const saveRemark = () => {
  saveCurrentRemark();
};

const cancelEditRemark = () => {
  editingRemark.value = null;
};

const deleteToken = (token) => {
  dialog.warning({
    title: "删除Token",
    content: `确定要删除Token "${token.name}" 吗？此操作无法恢复。`,
    positiveText: "确定删除",
    negativeText: "取消",
    onPositiveClick: async () => {
      await tokenStore.removeToken(token.id);
      message.success("Token已删除");
    },
  });
};

// 批量刷新所有URLToken
const refreshAllTokens = async () => {
  if (!tokenStore.gameTokens.length) {
    message.warning("没有可刷新的Token");
    return;
  }

  const tokensToRefresh = tokenStore.gameTokens.filter(
    (token) =>
      token.importMethod === "url" ||
      token.importMethod === "wxQrcode" ||
      token.importMethod === "mobile" ||
      token.importMethod === "wxForceLogout" ||
      token.importMethod === "bin",
  );
  const manualTokens = tokenStore.gameTokens.filter(
    (token) => token.importMethod === "manual",
  );

  if (tokensToRefresh.length === 0) {
    message.warning("没有支持自动刷新的Token");
    return;
  }

  // 显示确认对话框
  dialog.warning({
    title: "批量刷新Token",
    content: "确定要刷新所有支持自动刷新的Token吗?",
    positiveText: "开始刷新",
    negativeText: "取消",
    onPositiveClick: async () => {
      try {
        let successCount = 0;
        let failCount = 0;

        // 显示进度提示
        const loadingMessage = message.loading(
          `正在批量刷新Token (0/${tokensToRefresh.length})`,
          {
            duration: 0,
          },
        );

        for (let i = 0; i < tokensToRefresh.length; i++) {
          const token = tokensToRefresh[i];

          try {
            // 更新进度显示
            loadingMessage.content = `正在刷新Token (${i + 1}/${tokensToRefresh.length}): ${token.name}`;

            // 调用单个刷新函数（限流器会自动处理等待）
            await refreshToken(token);
            successCount++;
          } catch (error) {
            console.error(`刷新Token "${token.name}" 失败:`, error);
            failCount++;
          }
        }

        // 关闭进度提示
        loadingMessage.destroy();

        // 关闭限流等待提示
        rateLimitWaiting.value = false;

        // 显示结果
        if (failCount === 0) {
          message.success(`批量刷新完成！成功刷新 ${successCount} 个Token`);
        } else {
          message.warning(
            `批量刷新完成，成功 ${successCount} 个，失败 ${failCount} 个`,
          );
        }

        // 如果有手动导入的Token，提示用户
        if (manualTokens.length > 0) {
          message.info(`${manualTokens.length} 个手动导入的Token需要手动刷新`);
        }
      } catch (error) {
        message.error(`批量刷新过程中发生错误: ${error.message}`);
      }
    },
  });
};

const handleBulkAction = (key) => {
  switch (key) {
    case "refreshAll":
      refreshAllTokens();
      break;
    case "updateInfo":
      updateAllTokenInfo();
      break;
    case "export":
      exportTokens();
      break;
    case "import":
      importTokenFile();
      break;
    case "clean":
      cleanExpiredTokens();
      break;
    case "disconnect":
      disconnectAll();
      break;
    case "clear":
      clearAllTokens();
      break;
  }
};

const exportTokens = () => {
  try {
    const data = tokenStore.exportTokens();
    const dataStr = JSON.stringify(data, null, 2);
    const dataBlob = new Blob([dataStr], { type: "application/json" });

    const link = document.createElement("a");
    link.href = URL.createObjectURL(dataBlob);
    link.download = `tokens_backup_${new Date().toISOString().split("T")[0]}.json`;
    link.click();

    message.success("Token数据已导出");
  } catch (error) {
    message.error("导出失败");
  }
};

const importTokenFile = () => {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json";
  input.onchange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = JSON.parse(e.target.result);
          const result = tokenStore.importTokens(data);
          if (result.success) {
            message.success(result.message);
          } else {
            message.error(result.message);
          }
        } catch (error) {
          message.error("文件格式错误");
        }
      };
      reader.readAsText(file);
    }
  };
  input.click();
};

const cleanExpiredTokens = async () => {
  const count = await tokenStore.cleanExpiredTokens();
  message.success(`已清理 ${count} 个过期Token`);
};

const disconnectAll = () => {
  tokenStore.gameTokens.forEach((token) => {
    tokenStore.closeWebSocketConnection(token.id);
  });
  message.success("所有连接已断开");
};

const clearAllTokens = () => {
  dialog.error({
    title: "清除所有Token",
    content: "确定要清除所有Token吗？此操作无法恢复！",
    positiveText: "确定清除",
    negativeText: "取消",
    onPositiveClick: async () => {
      await tokenStore.clearAllTokens();
      message.success("所有Token已清除");
    },
  });
};

// 一键连接更新所有token信息
const updateAllTokenInfo = async () => {
  if (tokenStore.gameTokens.length === 0) {
    message.warning("没有可更新的Token");
    return;
  }

  dialog.warning({
    title: "更新所有Token信息",
    content:
      "此操作将逐个连接所有Token，获取最新的角色名称和服务器信息，完成后自动断开连接。\n\n预计耗时：约3-5秒/个Token",
    positiveText: "开始更新",
    negativeText: "取消",
    onPositiveClick: async () => {
      try {
        let successCount = 0;
        let failCount = 0;
        const totalTokens = tokenStore.gameTokens.length;

        // 显示进度提示
        const loadingMessage = message.loading(
          `正在更新Token信息 (0/${totalTokens})`,
          {
            duration: 0,
          },
        );

        // 顺序处理每个token
        for (let i = 0; i < tokenStore.gameTokens.length; i++) {
          const token = tokenStore.gameTokens[i];

          // 更新进度显示
          loadingMessage.content = `正在更新Token信息 (${i + 1}/${totalTokens}): ${token.name}`;

          try {
            // 连接token获取角色信息
            await tokenStore.selectToken(token.id);

            // 等待1秒确保角色信息已获取（可根据实际情况调整）
            await new Promise((resolve) => setTimeout(resolve, 1000));

            // 断开连接
            tokenStore.closeWebSocketConnection(token.id);

            successCount++;
            message.success(`Token "${token.name}" 信息更新成功`);
          } catch (error) {
            console.error(`更新Token "${token.name}" 失败:`, error);
            failCount++;
            message.error(`Token "${token.name}" 信息更新失败`);
          }

          // 添加短暂延迟，避免服务器压力过大
          if (i < tokenStore.gameTokens.length - 1) {
            await new Promise((resolve) => setTimeout(resolve, 500));
          }
        }

        // 关闭进度提示
        loadingMessage.destroy();

        // 显示结果
        if (failCount === 0) {
          message.success(
            `所有Token信息更新完成！成功更新 ${successCount} 个Token`,
          );
        } else {
          message.warning(
            `Token信息更新完成，成功 ${successCount} 个，失败 ${failCount} 个`,
          );
        }
      } catch (error) {
        message.error(`更新过程中发生错误: ${error.message}`);
      }
    },
  });
};

const maskToken = (token) => {
  if (!token) return "";
  const len = token.length;
  if (len <= 8) return token;
  return `${token.substring(0, 4)}***${token.substring(len - 4)}`;
};

const formatTime = (timestamp) => {
  return new Date(timestamp).toLocaleString("zh-CN");
};

const goToDashboard = () => {
  router.push("/admin/batch-daily-tasks");
};

const goToPushingLevels = () => {
  router.push("/admin/PushingLevels");
};

// ============ BIN 格式转换（来自 convertBin.mjs） ============

function extractKey(bytes) {
  return (
    (((bytes[2] >> 6) & 1) << 7) |
    (((bytes[2] >> 4) & 1) << 6) |
    (((bytes[2] >> 2) & 1) << 5) |
    ((bytes[2] & 1) << 4) |
    (((bytes[3] >> 6) & 1) << 3) |
    (((bytes[3] >> 4) & 1) << 2) |
    (((bytes[3] >> 2) & 1) << 1) |
    (bytes[3] & 1)
  );
}

function encodeKey(bytes, r) {
  bytes[2] =
    (bytes[2] & 0b10101010) |
    (((r >> 7) & 1) << 6) |
    (((r >> 6) & 1) << 4) |
    (((r >> 5) & 1) << 2) |
    ((r >> 4) & 1);
  bytes[3] =
    (bytes[3] & 0b10101010) |
    (((r >> 3) & 1) << 6) |
    (((r >> 2) & 1) << 4) |
    (((r >> 1) & 1) << 2) |
    (r & 1);
}

function xDecrypt(buf) {
  const e = new Uint8Array(buf);
  const t = extractKey(e);
  const out = new Uint8Array(e);
  for (let n = out.length; --n >= 4;) out[n] ^= t;
  return out.subarray(4);
}

function lxEncrypt(plain) {
  const compressed = lz4.compress(plain);
  const out = new Uint8Array(compressed.length);
  out.set(compressed);
  const r = 2 + ~~(Math.random() * 248);
  for (let n = Math.min(out.length, 100); --n >= 0;) out[n] ^= r;
  out[0] = 112; // 'p'
  out[1] = 108; // 'l'
  encodeKey(out, r);
  return out;
}

function convertBinToLx(buf) {
  const e = new Uint8Array(buf);
  // 已经是 lx 格式
  if (e.length > 4 && e[0] === 112 && e[1] === 108) return e;
  // x 格式，转换为 lx
  if (e.length > 4 && e[0] === 112 && e[1] === 120) {
    const plain = xDecrypt(e);
    return lxEncrypt(plain);
  }
  // 其他格式原样返回
  return e;
}

async function openSelectedGames() {
  if (selectedMultiGameTokens.value.length === 0 || isOpeningMultiGame.value)
    return;
  const tokensToOpen = [...selectedMultiGameTokens.value];
  isOpeningMultiGame.value = true;
  try {
    const { launch, failures } = await prepareMultiGameLaunch({
      tokens: tokensToOpen,
      getArrayBuffer,
      localStorage: window.localStorage,
      sessionStorage: window.sessionStorage,
    });

    if (launch.sessions.length === 0) {
      message.error("所选账号均准备失败，请检查 BIN 数据后重试");
      return;
    }
    if (failures.length > 0) {
      const failedNames = failures.map((failure) => failure.name).join("、");
      message.warning(`已跳过 ${failures.length} 个账号：${failedNames}`);
    }
    await router.push("/multi-game");
  } catch (error) {
    console.error("Batch game launch failed:", error);
    message.error("批量进入游戏失败，请重试");
  } finally {
    isOpeningMultiGame.value = false;
  }
}

const openGame = async () => {
  const token = tokenStore.selectedToken;
  if (!token) {
    message.warning("请先选择一个Token");
    return;
  }
  // 从 IndexedDB 获取 BIN 数据，同步到 localStorage
  const binData = await getArrayBuffer(token.id);
  if (!binData) {
    message.error("未找到该Token的BIN数据");
    return;
  }
  // 转换为 lx 格式后存入 localStorage
  const converted = convertBinToLx(binData);
  const hex = Array.from(converted)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  localStorage.setItem(`bin_data_${token.id}`, hex);
  localStorage.setItem("current_bin_id", token.id);
  let binList = [];
  try {
    binList = JSON.parse(localStorage.getItem("bin_file_list") || "[]");
  } catch (e) {}
  if (!binList.find((i) => i.id === token.id)) {
    binList.push({
      id: token.id,
      name: token.name || "Token",
      byteLength: binData.byteLength,
      size: `${(binData.byteLength / 1024).toFixed(1)} KB`,
      order: binList.length,
    });
    localStorage.setItem("bin_file_list", JSON.stringify(binList));
  }
  router.push("/game");
};

// 开始任务管理 - 直接跳转到控制台
const startTaskManagement = (token) => {
  document.documentElement.classList.remove("account-page");
  tokenStore.selectToken(token.id);
  message.success(`正在进入 ${token.name} 的控制台`);
  router.push("/admin/dashboard");
};

// URL参数处理函数
const handleUrlParams = async () => {
  // 检查是否通过URL传递了token参数
  if (props.token || props.api) {
    try {
      isImporting.value = true;
      let tokenResult = null;

      if (props.api) {
        // 通过API获取token
        // 降噪
        message.info("正在从API获取token...");

        const response = await fetch(props.api, {
          method: "GET",
          headers: {
            Accept: "application/json",
          },
          mode: "cors",
        });

        if (!response.ok) {
          throw new Error(
            `API请求失败: ${response.status} ${response.statusText}`,
          );
        }

        const data = await response.json();

        if (!data.token) {
          throw new Error("API返回数据中未找到token字段");
        }

        // 使用API获取的token
        tokenResult = tokenStore.importBase64Token(
          props.name || data.name || "通过API导入的Token",
          data.token,
          {
            server: props.server || data.server,
            wsUrl: props.wsUrl,
            sourceUrl: props.api,
            importMethod: "url",
          },
        );
      } else if (props.token) {
        // 直接使用URL中的token
        // 降噪
        message.info("正在导入token...");

        tokenResult = tokenStore.importBase64Token(
          props.name || "通过URL导入的Token",
          props.token,
          {
            server: props.server,
            wsUrl: props.wsUrl,
            importMethod: "url",
          },
        );
      }

      if (tokenResult && tokenResult.success) {
        message.success(`Token "${tokenResult.tokenName}" 导入成功！`);

        // 如果auto=true，自动选择并跳转到控制台
        if (props.auto && tokenResult.token) {
          tokenStore.selectToken(tokenResult.token.id);
          message.success("正在跳转到控制台...");
          setTimeout(() => {
            router.push("/admin/dashboard");
          }, 1500);
        } else {
          // 清除URL参数，避免重复处理
          router.replace("/tokens");
        }
      } else {
        throw new Error(tokenResult?.message || "Token导入失败");
      }
    } catch (error) {
      console.error("URL参数处理失败:", error);
      message.error(`导入失败: ${error.message}`);
      // 清除URL参数
      router.replace("/tokens");
    } finally {
      isImporting.value = false;
    }
  }
};

// 监听路由参数变化
watch(() => [props.token, props.api], handleUrlParams, { immediate: false });

// 限流等待事件处理
const handleRateLimitWaiting = (data) => {
  rateLimitWaiting.value = true;
  rateLimitMessage.value = `Token刷新限流等待中，预计等待 ${data.waitSeconds} 秒（队列: ${data.queueSize}）`;
};

// 生命周期
onMounted(async () => {
  document.documentElement.classList.add("account-page");
  tokenStore.initTokenStore();

  // 监听限流等待事件
  $emit.on("token:refresh:waiting", handleRateLimitWaiting);

  // 处理URL参数
  await handleUrlParams();

  // 从控制台「添加账号」进入，或还没有任何账号时，直接打开添加窗口
  if (
    route.query.import === "1" ||
    (!tokenStore.hasTokens && !props.token && !props.api)
  ) {
    showImportForm.value = true;
  }
});

onUnmounted(() => {
  document.documentElement.classList.remove("account-page");
  // 移除限流等待事件监听
  $emit.off("token:refresh:waiting", handleRateLimitWaiting);
});
</script>

<style scoped lang="scss">
.token-import-page {
  height: 100%;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #e7f1ff 0%, #f7fbff 220px, #ffffff 480px);
  padding: var(--spacing-xl) 0;
}

/* 深色主题下的页面背景 */
[data-theme="dark"] .token-import-page {
  background: linear-gradient(135deg, #0f172a 0%, #1f2937 100%);
}

.container {
  max-width: 1200px;
  width: 100%;
  margin: 0 auto;
  padding: 0 var(--spacing-lg);
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.page-header {
  text-align: center;
  margin-bottom: var(--spacing-2xl);
  flex: none;
}

.header-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-md);
  color: #123a6f;
  text-shadow: none;
}

.header-top {
  display: flex;
  align-items: center;
  gap: var(--spacing-md);
  position: relative;
  width: 100%;
  justify-content: center;
}

.page-back {
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  color: #1677ff;
}

[data-theme="dark"] .header-content,
[data-theme="dark"] .header-content h1,
[data-theme="dark"] .page-back {
  color: #ffffff;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.3);
}

.theme-toggle {
  position: absolute;
  right: 0;
  background: rgba(255, 255, 255, 0.2);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.3);
}

.brand-logo {
  width: 64px;
  height: 64px;
  border-radius: var(--border-radius-medium);
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.2));
}

.header-content h1 {
  font-size: var(--font-size-3xl);
  font-weight: var(--font-weight-bold);
  margin: 0;
  color: #123a6f;
  text-shadow: none;
}

.header-content p {
  font-size: var(--font-size-lg);
  margin: 0;
  color: #4b6a90;
  text-shadow: none;
}

.import-section {
  margin-bottom: var(--spacing-2xl);
}

.import-card {
  background: var(--bg-primary);
  border-radius: var(--border-radius-xl);
  padding: var(--spacing-2xl);
  box-shadow: var(--shadow-large);
  max-width: 600px;
  margin: 0 auto;
}

.card-header {
  text-align: center;
  margin-bottom: 12px;

  h2 {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--spacing-sm);
    color: var(--text-primary);
    font-size: var(--font-size-xl);
    margin-bottom: var(--spacing-sm);
  }

  p {
    color: var(--text-secondary);
    margin: 0 0 var(--spacing-md) 0;
  }

  .subtitle {
    font-size: var(--font-size-md);
    color: var(--text-tertiary);
    margin: 0;
    font-weight: var(--font-weight-normal);
  }

  .import-method-tabs {
    margin-top: 0;
    display: flex;
    justify-content: center;
    align-items: center;
    flex-wrap: nowrap;
    gap: 8px;
  }

  .more-import-btn {
    display: inline-flex;
    align-items: center;
  }

  .more-import-caret {
    margin-left: 4px;
  }
}

.form-tips {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xs);
}

.form-tip {
  color: var(--text-tertiary);
  font-size: var(--font-size-sm);
}

.cors-tip {
  color: var(--warning-color);
  font-weight: var(--font-weight-medium);
}

.connection-actions {
  display: flex;
  gap: var(--spacing-xs);
  align-items: center;
}

/* 深色主题强制覆盖（与全局 data-theme 保持一致） */
[data-theme="dark"] .n-form-item-label,
[data-theme="dark"] .n-form-item-label__text {
  color: #ffffff !important;
}

[data-theme="dark"] .n-input__input,
[data-theme="dark"] .n-input__textarea {
  color: #ffffff !important;
  background-color: rgba(255, 255, 255, 0.1) !important;
}

[data-theme="dark"] .n-input__placeholder {
  color: rgba(255, 255, 255, 0.5) !important;
}

[data-theme="dark"] .n-card {
  background-color: rgba(255, 255, 255, 0.1) !important;
  color: #ffffff !important;
}

[data-theme="dark"] .import-card {
  background: rgba(45, 55, 72, 0.9) !important;
  color: #ffffff !important;
}

[data-theme="dark"] .import-card h2 {
  color: #ffffff !important;
}

[data-theme="dark"] .import-card .subtitle {
  color: rgba(255, 255, 255, 0.7) !important;
}

[data-theme="dark"] .n-collapse-item__header {
  color: #ffffff !important;
}

[data-theme="dark"] .n-collapse-item__content-wrapper {
  background-color: transparent !important;
}

[data-theme="dark"] .n-radio-button {
  color: #ffffff !important;
}

[data-theme="dark"] .n-radio-button--checked {
  background-color: rgba(16, 185, 129, 0.8) !important;
  color: #ffffff !important;
}

[data-theme="dark"] .form-tip {
  color: rgba(255, 255, 255, 0.6) !important;
}

.optional-fields {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--spacing-md);
}

.form-actions {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
  margin-top: var(--spacing-xl);
}

.tokens-section {
  background: var(--bg-primary);
  border-radius: var(--border-radius-xl);
  padding: var(--spacing-xl);
  box-shadow: var(--shadow-medium);
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

/* 深色主题下的列表区域背景 */
[data-theme="dark"] .tokens-section {
  background: rgba(45, 55, 72, 0.9);
  color: #ffffff;
}

/* 深色主题下的固定头部 */
[data-theme="dark"] .section-header {
  background: rgba(45, 55, 72, 0.9);
  border-bottom-color: rgba(255, 255, 255, 0.1);
}

.section-header {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 12px;
  margin-bottom: 12px;
}

.account-toolbar,
.selection-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.selection-bar {
  padding: 8px 10px;
  border-radius: var(--border-radius-medium);
  background: var(--bg-tertiary);
}

.account-card {
  margin-bottom: 8px;
}

.account-card__top {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.account-card__info {
  flex: 1;
  min-width: 0;
}

.account-card__name {
  font-weight: 600;
  color: var(--text-primary);
  line-height: 1.4;
}

.account-card__line {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
}

.account-card__meta,
.account-card__remark {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
}

.account-card__meta {
  flex: 1;
  min-width: 0;
}

.account-card__remark {
  margin-top: 4px;
}

.account-card__enter {
  flex: none;
  min-width: 56px;
}

.section-main {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--spacing-md);
  min-width: 0;
}

.section-title-row {
  display: flex;
  align-items: center;
  gap: var(--spacing-md);
}

.sort-buttons {
  flex-shrink: 0;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: 100%;
  flex-wrap: wrap;
  flex: 0 0 auto;
  overflow: visible;
  justify-content: flex-end;
}

.multi-game-selection-count {
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
  white-space: nowrap;
}

.multi-game-token-checkbox {
  display: inline-flex;
  align-items: center;
  cursor: default;
}

.tokens-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
  gap: var(--spacing-lg);
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-right: var(--spacing-sm);
  scrollbar-width: thin;
  scrollbar-color: var(--border-medium) var(--bg-tertiary);
  flex: 1;

  &::-webkit-scrollbar {
    width: 6px;
  }

  &::-webkit-scrollbar-track {
    background: var(--bg-tertiary);
    border-radius: 3px;
  }

  &::-webkit-scrollbar-thumb {
    background: var(--border-medium);
    border-radius: 3px;
  }

  &::-webkit-scrollbar-thumb:hover {
    background: var(--border-dark);
  }
}

.token-card {
  border: 2px solid var(--border-light);
  border-radius: var(--border-radius-large);
  padding: var(--spacing-lg);
  cursor: pointer;
  transition: all var(--transition-normal);

  &:hover {
    box-shadow: var(--shadow-medium);
    transform: translateY(-2px);
  }

  &.active {
    border-color: var(--primary-color);
    box-shadow: 0 0 0 4px rgba(102, 126, 234, 0.1);
  }

  &.connected {
    border-left: 4px solid var(--success-color);
  }
}

.tokens-list {
  overflow-y: auto;
  padding-right: var(--spacing-sm);
  scrollbar-width: thin;
  scrollbar-color: var(--border-medium) var(--bg-tertiary);
  flex: 1;
  min-height: 0;

  &::-webkit-scrollbar {
    width: 6px;
  }

  &::-webkit-scrollbar-track {
    background: var(--bg-tertiary);
    border-radius: 3px;
  }

  &::-webkit-scrollbar-thumb {
    background: var(--border-medium);
    border-radius: 3px;
  }

  &::-webkit-scrollbar-thumb:hover {
    background: var(--border-dark);
  }
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: var(--spacing-md);
}

.token-info {
  flex: 1;
}

.token-name {
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-semibold);
  color: var(--text-primary);
  margin: 0 0 var(--spacing-xs) 0;
}

.token-meta {
  display: flex;
  gap: var(--spacing-sm);
  flex-wrap: wrap;
}

.meta-item {
  background: var(--bg-tertiary);
  color: var(--text-secondary);
  font-size: var(--font-size-xs);
  padding: var(--spacing-xs) var(--spacing-sm);
  border-radius: var(--border-radius-small);
}

.card-body {
  margin-bottom: var(--spacing-md);
}

.import-modal-body {
  margin-bottom: 0;
}

.token-display {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  margin-bottom: var(--spacing-md);
  padding: var(--spacing-sm);
  background: var(--bg-tertiary);
  border-radius: var(--border-radius-medium);
}

.token-label {
  color: var(--text-secondary);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.token-value {
  font-family: monospace;
  font-size: var(--font-size-sm);
  color: var(--text-primary);
  flex: 1;
}

.connection-status {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--spacing-md);
}

.status-indicator {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--text-tertiary);

  &.connected {
    background: var(--success-color);
  }

  &.connecting {
    background: var(--warning-color);
  }

  &.error {
    background: var(--error-color);
  }
}

.status-text {
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}

.token-remark {
  margin: var(--spacing-sm) 0;
  padding: var(--spacing-sm);
  background: var(--bg-tertiary);
  border-radius: var(--border-radius-small);
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
  cursor: pointer;
  transition: all var(--transition-fast);
  display: flex;
  align-items: flex-start;
  gap: var(--spacing-xs);

  &:hover {
    background: var(--bg-secondary);
  }
}

.token-remark-edit {
  cursor: default;
  background: var(--bg-primary);
  border: 1px solid var(--border-medium);

  &:hover {
    background: var(--bg-primary);
  }
}

.remark-label {
  font-weight: var(--font-weight-medium);
  margin-right: var(--spacing-xs);
  color: var(--text-primary);
  flex-shrink: 0;
}

.remark-value {
  font-style: italic;
  flex: 1;
}

.token-timestamps {
  display: flex;
  justify-content: space-between;
  gap: var(--spacing-sm);
}

.timestamp-item {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xs);
}

.timestamp-label {
  font-size: var(--font-size-xs);
  color: var(--text-tertiary);
}

.timestamp-value {
  font-size: var(--font-size-xs);
  color: var(--text-secondary);
}

.card-footer {
  border-top: 1px solid var(--border-light);
  padding-top: var(--spacing-md);
}

/* 连接状态指示器样式 */
.connection-indicator {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-left: var(--spacing-xs);
  position: relative;

  &.connected {
    background-color: #10b981;
    /* 绿色 - 已连接 */
    animation: pulse-green 2s infinite;
  }

  &.connecting {
    background-color: #f59e0b;
    /* 黄色 - 连接中 */
    animation: pulse-yellow 1s infinite;
  }

  &.disconnected {
    background-color: #6b7280;
    /* 灰色 - 已断开 */
  }

  &.error {
    background-color: #ef4444;
    /* 红色 - 连接错误 */
    animation: pulse-red 1s infinite;
  }
}

.connection-status {
  font-size: var(--font-size-xs);
  font-weight: 500;
  padding: 2px 6px;
  border-radius: 4px;

  &.connected {
    color: #10b981;
    background-color: rgba(16, 185, 129, 0.1);
  }

  &.connecting {
    color: #f59e0b;
    background-color: rgba(245, 158, 11, 0.1);
  }

  &.disconnected {
    color: #6b7280;
    background-color: rgba(107, 114, 128, 0.1);
  }

  &.error {
    color: #ef4444;
    background-color: rgba(239, 68, 68, 0.1);
  }
}

@keyframes pulse-green {
  0%,
  100% {
    opacity: 1;
  }

  50% {
    opacity: 0.5;
  }
}

@keyframes pulse-yellow {
  0%,
  100% {
    opacity: 1;
  }

  50% {
    opacity: 0.3;
  }
}

@keyframes pulse-red {
  0%,
  100% {
    opacity: 1;
  }

  50% {
    opacity: 0.6;
  }
}

.empty-state {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 400px;
  background: var(--bg-primary);
  border-radius: var(--border-radius-xl);
  box-shadow: var(--shadow-medium);
}

:deep(.arco-empty-description) {
  color: #4b6a90;
}

:deep(.arco-empty .arco-btn-link) {
  color: #1677ff;
}

.modal-actions {
  display: flex;
  gap: var(--spacing-md);
  justify-content: flex-end;
}

@media (max-width: 768px) {
  .container {
    padding: 0 var(--spacing-md);
  }

  .tokens-grid {
    grid-template-columns: 1fr;
  }

  .optional-fields {
    grid-template-columns: 1fr;
  }

  .section-header {
    flex-direction: column;
    gap: var(--spacing-md);
    align-items: stretch;
  }

  .section-main {
    width: 100%;
  }

  .section-title-row {
    flex-wrap: wrap;
  }

  .header-actions {
    justify-content: flex-start;
    flex-wrap: wrap;
  }

  .token-timestamps {
    flex-direction: column;
  }

  .storage-info {
    flex-direction: column;
    gap: var(--spacing-sm);
  }
}

/* 存储信息样式 */
.storage-info {
  margin-top: var(--spacing-md);
  padding-top: var(--spacing-md);
  border-top: 1px solid var(--border-light);
}

.storage-item {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  margin-bottom: var(--spacing-sm);
}

.storage-label {
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
  font-weight: var(--font-weight-medium);
  min-width: 70px;
}

.storage-upgrade {
  margin-top: var(--spacing-xs);
}

:global(.import-method-option-active) {
  color: var(--primary-color);
  font-weight: 600;
}

:global(html.account-page),
:global(html.account-page body),
:global(html.account-page #app) {
  height: 100%;
  height: 100dvh;
  min-height: 0;
  overflow: hidden;
}

:global([data-theme="dark"] .token-import-modal .arco-modal) {
  background: linear-gradient(135deg, #0958d9 0%, #1677ff 100%) !important;
}

[data-theme="dark"] .token-card {
  background: linear-gradient(135deg, #0958d9 0%, #1677ff 100%);
}
</style>

<route lang="json">
{
  "name": "/TokenImport/",
  "path": "/TokenImport"
}
</route>
