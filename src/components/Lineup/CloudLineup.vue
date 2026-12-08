<template>
  <div class="cloud-lineup">
    <header class="page-bar">
      <button type="button" class="back" aria-label="返回" @click="goBack">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 5 8 12l7 7" />
        </svg>
      </button>
      <h2>云端阵容</h2>
      <button
        type="button"
        class="conn"
        :class="connState"
        :disabled="connState === 'connected' || connState === 'connecting'"
        @click="connectNow"
      >
        {{ connLabel }}
      </button>
      <button type="button" class="add-lineup" :disabled="busy" @click="openSave">
        新增阵容
      </button>
    </header>

    <div v-if="lineups.length === 0" class="empty">
      还没有阵容。连接后点右上角「新增阵容」，选择一套阵容并保存。
    </div>

    <article v-for="(lineup, index) in lineups" :key="lineup.id" class="lineup-card">
      <span class="index-badge">#{{ index + 1 }}</span>
      <div class="card-top">
        <h3>{{ lineup.teamName || lineup.name }}</h3>
        <button type="button" class="rename" :disabled="busy" @click="rename(lineup)">
          修改名称
        </button>
      </div>

      <div class="formation-head">
        <button
          type="button"
          class="pet"
          :title="petName(lineup.petId)"
          @click="editPet(lineup)"
        >
          <img v-if="petIcon(lineup.petId)" :src="petIcon(lineup.petId)" :alt="petName(lineup.petId)" />
          <span v-else>无</span>
        </button>
        <span class="team-tag">第{{ lineup.useTeamId || lineup.teamId }}阵容</span>
      </div>

      <div class="heroes">
        <div
          v-for="cell in lineupSlots(lineup.heroes)"
          :key="cell.slot"
          class="hero"
        >
          <div class="avatar-wrap">
            <span class="slot-label">{{ cell.label }}</span>
            <img
              v-if="cell.hero && heroAvatar(cell.hero.heroId)"
              :src="heroAvatar(cell.hero.heroId)"
              :alt="heroName(cell.hero.heroId)"
            />
            <div v-else class="avatar-empty">{{ cell.hero ? heroName(cell.hero.heroId).slice(0, 1) : "" }}</div>
            <span v-if="cell.hero" class="level">{{ cell.hero.level || 0 }}</span>
          </div>
          <div class="hero-name">{{ cell.hero ? heroName(cell.hero.heroId) : "空位" }}</div>
          <div v-if="cell.hero" class="hero-meta">速:{{ cell.hero.speed || 0 }}</div>
          <div v-if="cell.hero" class="hero-meta">
            鱼珠:{{ cell.hero.skillName || "无" }}
          </div>
          <div v-if="cell.hero" class="quench">
            <span class="red">{{ cell.hero.redQuench || 0 }}红</span>
            <span class="orange">{{ cell.hero.orangeQuench || 0 }}橙</span>
          </div>
          <div v-if="cell.hero" class="dots">
            <i
              v-for="dot in quenchDots(cell.hero)"
              :key="dot.id"
              :class="dot.color"
            />
          </div>
        </div>
      </div>

      <div class="card-actions">
        <button type="button" class="danger" :disabled="busy" @click="remove(lineup)">删除</button>
        <button type="button" class="link" :disabled="busy" @click="editPet(lineup)">修改宠物</button>
        <button
          type="button"
          class="sync"
          :disabled="busy"
          @click="sync(lineup)"
        >
          {{ syncingId === lineup.id ? "同步中" : "同步" }}
        </button>
      </div>
    </article>

    <div v-if="saveVisible" class="sheet-mask" @click="saveVisible = false">
      <section class="save-sheet" @click.stop>
        <h3>保存阵容</h3>
        <label>
          <span>阵容槽</span>
          <select v-model="saveTeamId">
            <option v-for="item in saveChoices" :key="item.id" :value="item.id">
              {{ item.teamName }}
            </option>
          </select>
        </label>
        <label>
          <span>阵容名称</span>
          <input v-model="saveName" type="text" maxlength="20" placeholder="请输入阵容名称" />
        </label>
        <div class="save-actions">
          <button type="button" @click="saveVisible = false">取消</button>
          <button type="button" class="primary" :disabled="saving" @click="confirmSave">
            {{ saving ? "保存中" : "保存" }}
          </button>
        </div>
      </section>
    </div>

    <div v-if="progress" class="sheet-mask progress-mask">
      <section class="progress-sheet" role="dialog" aria-modal="true" aria-labelledby="lineup-sync-title">
        <div class="progress-head">
          <div class="progress-icon" :class="progress.status">
            <svg v-if="progress.status === 'success'" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m5 12 5 5L20 7" />
            </svg>
            <svg v-else-if="progress.status === 'error'" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 8v5" />
              <path d="M12 17h.01" />
            </svg>
            <svg v-else viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3v10" />
              <path d="m8 11 4 4 4-4" />
              <path d="M4 21h16" />
            </svg>
          </div>
          <div>
            <h2 id="lineup-sync-title">
              {{ progress.status === "success" ? "阵容同步完成" : progress.status === "error" ? "阵容同步中断" : "阵容同步中" }}
            </h2>
            <p>{{ progress.teamName }} · 第 {{ progress.useTeamId }} 套阵容</p>
          </div>
        </div>
        <div class="progress-meter">
          <span>已完成 {{ doneSteps }} / {{ syncSteps.length }} 步</span>
          <strong>{{ progress.percent }}<small>%</small></strong>
        </div>
        <div class="progress-bar" aria-label="阵容同步大致进度">
          <i :style="{ width: `${progress.percent}%` }" :class="progress.status" />
        </div>
        <div class="progress-detail" role="status">
          <div>{{ progress.status === "success" ? "同步结果" : progress.status === "error" ? "中断原因" : "当前正在进行" }}</div>
          <p id="lineup-sync-detail">{{ progress.detail }}</p>
        </div>
        <ol class="progress-steps" aria-label="阵容同步步骤">
          <li
            v-for="(step, index) in syncSteps"
            :key="step.title"
            :class="stepState(index)"
            :aria-current="stepState(index) === 'current' ? 'step' : undefined"
          >
            <span>{{ stepState(index) === "done" ? "✓" : index + 1 }}</span>
            <em>{{ step.title }}</em>
            <b>{{ stepLabel(index) }}</b>
          </li>
        </ol>
        <p v-if="progress.status === 'running'" class="progress-footnote">
          进度按实际步骤估算，请保持页面打开<br />
          科技逐级同步时可能需要更长时间
        </p>
        <div v-else class="progress-footer">
          <button v-if="progress.status === 'error'" type="button" @click="closeProgress">关闭</button>
          <button v-if="progress.status === 'error'" type="button" class="primary" @click="retrySync">重新同步</button>
          <button v-if="progress.status === 'success'" type="button" class="primary" @click="closeProgress">完成</button>
        </div>
      </section>
    </div>

    <n-modal
      v-model:show="petVisible"
      preset="card"
      title="修改宠物"
      style="width: 520px; max-width: 92vw"
    >
      <div class="pet-grid">
        <button
          v-for="item in petOptions"
          :key="item.id"
          type="button"
          class="pet-option"
          :class="{ active: editingPetId === item.id }"
          @click="choosePet(item.id)"
        >
          <img :src="item.icon" :alt="item.name" />
          <span :style="{ color: item.color }">{{ item.name }}</span>
        </button>
      </div>
    </n-modal>
  </div>
</template>

<script setup>
import { NInput, NModal, useDialog, useMessage } from "naive-ui";
import { computed, h, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useTokenStore } from "@/stores/tokenStore";
import { HERO_DICT } from "@/utils/HeroList.js";
import { getPetQuality, PET_DICT } from "@/utils/PetList.js";
import {
  applyCloudLineup,
  buildCloudLineup,
  lineupSlots,
  loadCloudLineups,
  presetTeamChoices,
  saveCloudLineups,
  storageKeyFor,
  SYNC_STEPS,
} from "@/utils/lineup/cloudLineup.js";
import { createLineup, deleteLineup, listLineups, updateLineup } from "@/utils/lineup/lineupApi.js";

const tokenStore = useTokenStore();
const router = useRouter();
const message = useMessage();
const dialog = useDialog();
const roleMemoryKey = (tokenId) => `cloud_lineup_role_${tokenId}`;

const lineups = ref([]);
const roleId = ref("");
const saving = ref(false);
const syncingId = ref("");
const progress = ref(null);
const retryLineup = ref(null);
const saveVisible = ref(false);
const saveChoices = ref([]);
const saveTeamId = ref(1);
const saveName = ref("");
const presetSnapshot = ref(null);
const roleSnapshot = ref(null);
const petVisible = ref(false);
const editingLineupId = ref("");
const editingPetId = ref(null);
const connecting = ref(false);
const syncSteps = SYNC_STEPS;
let refreshTicket = 0;
let lineupServer = true;

const busy = computed(() => saving.value || syncingId.value !== "");
const wsStatus = computed(() => {
  const token = tokenStore.selectedToken;
  if (!token) return "disconnected";
  return tokenStore.getWebSocketStatus(token.id) || "disconnected";
});
const connState = computed(() => {
  if (!tokenStore.selectedToken) return "disconnected";
  if (connecting.value || wsStatus.value === "connecting") return "connecting";
  if (wsStatus.value === "connected") return "connected";
  if (wsStatus.value === "error") return "error";
  return "disconnected";
});
const connLabel = computed(() => {
  if (!tokenStore.selectedToken) return "未选择账号";
  if (connState.value === "connecting") return "正在连接";
  if (connState.value === "connected") return "已连接";
  if (connState.value === "error") return "连接失败";
  return "点击连接";
});
const doneSteps = computed(() => {
  if (!progress.value) return 0;
  if (progress.value.status === "success") return syncSteps.length;
  return progress.value.stepIndex;
});
const petOptions = computed(() =>
  Object.entries(PET_DICT).map(([id, pet]) => ({
    id: Number(id),
    name: pet.name,
    icon: pet.icon,
    color: getPetQuality(id).color,
  })),
);

const heroName = (heroId) => HERO_DICT[Number(heroId)]?.name || `武将${heroId}`;
const heroAvatar = (heroId) => {
  const avatar = HERO_DICT[Number(heroId)]?.avatar;
  if (!avatar) return "";
  return import.meta.env.BASE_URL + avatar.replace(/^\//, "");
};
const petName = (petId) => PET_DICT[Number(petId)]?.name || "未设置宠物";
const petIcon = (petId) => PET_DICT[Number(petId)]?.icon || "";
const QUENCH_COLORS = {
  6: "red",
  5: "orange",
  4: "purple",
  3: "blue",
  2: "green",
  1: "white",
};

const quenchDots = (hero) => {
  const parts = hero?.quenches || {};
  return [1, 2, 3, 4].map((partId) => {
    const holes = parts[partId] || parts[String(partId)] || [];
    const best = holes.reduce((max, hole) => Math.max(max, Number(hole?.colorId) || 0), 0);
    return { id: partId, color: QUENCH_COLORS[best] || "empty" };
  });
};

const rememberRole = (tokenId, nextRoleId) => {
  if (tokenId && nextRoleId) {
    localStorage.setItem(roleMemoryKey(tokenId), String(nextRoleId));
  }
};

const goBack = () => {
  router.push("/admin/dashboard");
};

const normalizeLineup = (item) => ({
  ...item,
  name: item.teamName || item.name || "阵容",
  teamName: item.teamName || item.name || "阵容",
  teamId: Number(item.useTeamId || item.teamId || 1),
  useTeamId: Number(item.useTeamId || item.teamId || 1),
});

const showStored = (items) => {
  lineups.value = items.map(normalizeLineup);
  const tokenId = tokenStore.selectedToken?.id;
  if (tokenId) rememberRole(tokenId, roleId.value);
};

const readStored = () => loadCloudLineups(roleId.value);

const writeStored = (items) => {
  saveCloudLineups(roleId.value, items);
  showStored(items);
};

const useBrowserStore = () => {
  lineupServer = false;
  showStored(readStored());
};

const loadForRole = async (nextRoleId) => {
  roleId.value = nextRoleId ? String(nextRoleId) : "";
  if (!roleId.value) {
    lineups.value = [];
    return;
  }
  if (!lineupServer) {
    showStored(readStored());
    return;
  }
  try {
    let remote = await listLineups(roleId.value);
    if (!Array.isArray(remote)) remote = [];
    if (!remote.length) {
      const local = readStored();
      for (const item of [...local].reverse()) {
        await createLineup({
          ...item,
          roleId: roleId.value,
          teamName: item.name,
          useTeamId: item.teamId,
        });
      }
      remote = await listLineups(roleId.value);
      if (!Array.isArray(remote)) remote = [];
      if (local.length) localStorage.removeItem(storageKeyFor(roleId.value));
    }
    showStored(remote);
  } catch (error) {
    if (error?.code === "LINEUP_API_UNAVAILABLE") {
      useBrowserStore();
      return;
    }
    message.error(error?.message || "本地阵容服务没有响应");
  }
};

const stepState = (index) => {
  if (!progress.value) return "wait";
  if (progress.value.status === "success" || index < progress.value.stepIndex) return "done";
  if (index === progress.value.stepIndex) return progress.value.status === "error" ? "error" : "current";
  return "wait";
};

const stepLabel = (index) => {
  const state = stepState(index);
  if (state === "done") return "已完成";
  if (state === "error") return "未完成";
  if (state === "current") return "进行中";
  return "待处理";
};

const ensureConnected = () => {
  const token = tokenStore.selectedToken;
  if (!token) {
    message.warning("请先选择Token");
    return null;
  }
  if (tokenStore.getWebSocketStatus(token.id) !== "connected") {
    message.error("WebSocket未连接");
    return null;
  }
  return token;
};

const readCurrent = async (tokenId) => {
  const preset = await tokenStore.sendMessageWithPromise(
    tokenId,
    "presetteam_getinfo",
    {},
    10000,
  );
  const roleInfo = await tokenStore.sendMessageWithPromise(
    tokenId,
    "role_getroleinfo",
    {},
    10000,
  );
  const raw = roleInfo?.role || roleInfo || {};
  const role = {
    ...raw,
    battleTeam: raw.battleTeam || roleInfo?.battleTeam || null,
    lordWeaponId: raw.lordWeaponId ?? roleInfo?.lordWeaponId,
    pet: raw.pet || roleInfo?.showPet || null,
    showPet: roleInfo?.showPet || raw.showPet || null,
  };
  return { preset, role };
};

const openSave = async () => {
  const token = ensureConnected();
  if (!token || saving.value) return;
  if (lineups.value.length >= 50) {
    message.error("最多只能新增50个阵容");
    return;
  }
  saving.value = true;
  try {
    const { preset, role } = await readCurrent(token.id);
    const nextRoleId = String(role.roleId || role.id || token.id);
    if (nextRoleId !== roleId.value) await loadForRole(nextRoleId);
    presetSnapshot.value = preset;
    roleSnapshot.value = role;
    saveChoices.value = presetTeamChoices(preset);
    const active = Number(preset?.presetTeamInfo?.useTeamId || 1);
    saveTeamId.value = saveChoices.value.some((item) => item.id === active)
      ? active
      : saveChoices.value[0]?.id || 1;
    const current = saveChoices.value.find((item) => item.id === saveTeamId.value);
    saveName.value = current?.teamName || `阵容${saveTeamId.value}`;
    saveVisible.value = true;
  } catch (error) {
    message.error(`读取阵容失败：${error?.message || "未知错误"}`);
  } finally {
    saving.value = false;
  }
};

const confirmSave = async () => {
  const name = saveName.value.trim();
  if (!name) {
    message.warning("请输入阵容名称");
    return;
  }
  if (!roleSnapshot.value || !presetSnapshot.value) return;
  saving.value = true;
  try {
    const lineup = buildCloudLineup({
      role: roleSnapshot.value,
      preset: presetSnapshot.value,
      name,
      teamId: saveTeamId.value,
    });
    lineup.roleId = roleId.value;
    if (!lineupServer) {
      const items = readStored();
      if (items.length >= 50) {
        message.error("最多只能新增50个阵容");
        return;
      }
      writeStored([{ ...lineup, id: Date.now() }, ...items]);
    } else {
      try {
        await createLineup(lineup);
      } catch (error) {
        if (error?.code !== "LINEUP_API_UNAVAILABLE") throw error;
        lineupServer = false;
        const items = readStored();
        writeStored([{ ...lineup, id: Date.now() }, ...items]);
      }
    }
    saveVisible.value = false;
    if (lineupServer) await loadForRole(roleId.value);
    message.success("保存成功");
  } catch (error) {
    message.error(error?.message || "保存失败");
  } finally {
    saving.value = false;
  }
};

const rename = (lineup) => {
  const name = ref(lineup.teamName || lineup.name);
  dialog.create({
    title: "修改名称",
    content: () =>
      h(NInput, {
        value: name.value,
        placeholder: "阵容名称",
        onUpdateValue: (value) => {
          name.value = value;
        },
      }),
    positiveText: "保存",
    negativeText: "取消",
    onPositiveClick: async () => {
      const next = name.value.trim();
      if (!next) {
        message.warning("名称不能为空");
        return false;
      }
      const previous = lineup.teamName;
      lineup.teamName = next;
      lineup.name = next;
      try {
        if (!lineupServer) {
          writeStored(
            readStored().map((item) =>
              item.id === lineup.id ? { ...item, teamName: next, name: next } : item,
            ),
          );
        } else {
          await updateLineup(lineup.id, { teamName: next });
        }
      } catch (error) {
        lineup.teamName = previous;
        lineup.name = previous;
        message.error(error?.message || "修改失败");
        return false;
      }
    },
  });
};

const remove = (lineup) => {
  dialog.warning({
    title: "确认删除阵容吗？",
    content: "是否继续？",
    positiveText: "删除",
    negativeText: "取消",
    onPositiveClick: async () => {
      try {
        if (!lineupServer) {
          writeStored(readStored().filter((item) => item.id !== lineup.id));
        } else {
          await deleteLineup(lineup.id);
          lineups.value = lineups.value.filter((item) => item.id !== lineup.id);
        }
        message.success("删除成功");
      } catch (error) {
        message.error(error?.message || "删除失败");
      }
    },
  });
};

const editPet = (lineup) => {
  editingLineupId.value = lineup.id;
  editingPetId.value = lineup.petId ?? null;
  petVisible.value = true;
};

const choosePet = (petId) => {
  const lineup = lineups.value.find((item) => item.id === editingLineupId.value);
  if (!lineup) return;
  const previous = { petId: lineup.petId, pet: lineup.pet, petUId: lineup.petUId };
  lineup.petId = petId;
  lineup.pet = null;
  lineup.petUId = null;
  petVisible.value = false;
  const persistPet = lineupServer
    ? updateLineup(lineup.id, { petId, pet: null, petUId: null })
    : Promise.resolve(
        writeStored(
          readStored().map((item) =>
            item.id === lineup.id ? { ...item, petId, pet: null, petUId: null } : item,
          ),
        ),
      );
  persistPet
    .then(() => {
      message.success("已改到这份阵容，点同步后才会写进游戏");
    })
    .catch((error) => {
      lineup.petId = previous.petId;
      lineup.pet = previous.pet;
      lineup.petUId = previous.petUId;
      message.error(error?.message || "修改宠物失败");
    });
};

const runSync = async (lineup) => {
  const token = ensureConnected();
  if (!token || syncingId.value) return;
  retryLineup.value = lineup;
  syncingId.value = lineup.id;
  progress.value = {
    status: "running",
    stepIndex: 0,
    percent: 0,
    detail: "正在读取游戏内的当前阵容",
    teamName: lineup.teamName || lineup.name,
    useTeamId: lineup.useTeamId || lineup.teamId,
  };
  try {
    await applyCloudLineup(tokenStore, token.id, lineup, (next) => {
      progress.value = next;
    });
  } catch (error) {
    if (progress.value?.status !== "error") {
      progress.value = {
        ...progress.value,
        status: "error",
        detail: error?.message || "阵容同步未完全成功",
      };
    }
  } finally {
    syncingId.value = "";
  }
};

const sync = (lineup) => {
  if (syncingId.value) return;
  const teamId = lineup.useTeamId || lineup.teamId;
  const petNote = lineup.petId
    ? "注意：宠物合成后，以前设置的宠物可能会不存在。"
    : "";
  dialog.warning({
    title: "确认同步阵容吗？",
    content: `同步后将覆盖第${teamId}套阵容，是否继续？${petNote}`,
    positiveText: "继续",
    negativeText: "取消",
    onPositiveClick: () => {
      runSync(lineup);
    },
  });
};

const closeProgress = () => {
  progress.value = null;
};

const retrySync = () => {
  if (retryLineup.value) runSync(retryLineup.value);
};

const refreshFromGame = async () => {
  const token = tokenStore.selectedToken;
  if (!token || tokenStore.getWebSocketStatus(token.id) !== "connected") return;
  const ticket = ++refreshTicket;
  try {
    const { role } = await readCurrent(token.id);
    if (ticket !== refreshTicket) return;
    await loadForRole(String(role.roleId || role.id || token.id));
  } catch (error) {
    if (ticket !== refreshTicket) return;
    const remembered = localStorage.getItem(roleMemoryKey(token.id));
    if (remembered) await loadForRole(remembered);
    else message.error(`读取阵容失败：${error?.message || "未知错误"}`);
  }
};

const connectNow = async () => {
  const token = tokenStore.selectedToken;
  if (!token) {
    message.warning("请先选择Token");
    return;
  }
  if (connecting.value || tokenStore.getWebSocketStatus(token.id) === "connected") return;
  connecting.value = true;
  try {
    const ready = await tokenStore.ensureSocket(token.id);
    if (!ready) message.error("连接失败，请稍后再试");
  } finally {
    connecting.value = false;
  }
};

const prepareToken = () => {
  lineups.value = [];
  roleId.value = "";
  const token = tokenStore.selectedToken;
  if (!token) return;
  const remembered = localStorage.getItem(roleMemoryKey(token.id));
  if (remembered) loadForRole(remembered);
  if (tokenStore.getWebSocketStatus(token.id) === "connected") refreshFromGame();
  else connectNow();
};

onMounted(prepareToken);

watch(saveTeamId, (teamId) => {
  if (!saveVisible.value) return;
  const current = saveChoices.value.find((item) => item.id === Number(teamId));
  if (current?.teamName) saveName.value = current.teamName;
});

watch(() => tokenStore.selectedToken?.id, (tokenId, previousId) => {
  if (tokenId === previousId) return;
  prepareToken();
});

watch(wsStatus, (status, previous) => {
  if (status === "connected" && previous !== "connected") refreshFromGame();
});
</script>

<style scoped lang="scss">
.cloud-lineup {
  position: relative;
  max-width: 520px;
  min-height: calc(100dvh - 64px);
  margin: -12px auto calc(-76px - env(safe-area-inset-bottom));
  padding: 8px 12px calc(92px + env(safe-area-inset-bottom));
  background: transparent;
  color: var(--text-primary);
}

.page-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 52px;
  margin-bottom: 16px;
  padding: 8px;
  border: 1px solid var(--border-light);
  border-radius: 18px;
  background: var(--bg-primary);

  h2 {
    flex: 1;
    min-width: 0;
    margin: 0;
    overflow: hidden;
    font-size: 16px;
    font-weight: 800;
    text-align: center;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
}

.conn {
  flex: 0 0 auto;
  height: 32px;
  padding: 0 10px;
  border: 0;
  border-radius: 999px;
  background: rgba(208, 48, 80, 0.12);
  color: var(--error-color);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;

  &.connected {
    background: rgba(24, 160, 88, 0.16);
    color: var(--success-color);
    cursor: default;
  }

  &.connecting {
    background: rgba(245, 166, 35, 0.16);
    color: var(--warning-color);
    cursor: default;
  }
}

.back {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 12px;
  background: var(--bg-tertiary);
  color: var(--text-primary);
  cursor: pointer;

  svg {
    width: 22px;
    height: 22px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
}

.save-current,
.rename,
.pet,
.card-actions button,
.pet-option {
  border: 0;
  cursor: pointer;
}

.save-current,
.rename {
  border-radius: 8px;
  background: #6d5bd0;
  color: #fff;
  font-size: 13px;
}

.save-current {
  padding: 8px 12px;
}

.rename {
  flex: 0 0 auto;
  min-width: 108px;
  padding: 12px 16px;
  border-radius: 16px;
  background: var(--bg-tertiary);
  color: var(--warning-color);
  font-size: 16px;
  font-weight: 800;
}

.save-current:disabled,
.card-actions button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.empty {
  padding: 28px 16px;
  border: 1px solid var(--border-light);
  border-radius: 16px;
  background: var(--bg-primary);
  color: var(--text-secondary);
  line-height: 1.6;
}

.lineup-card {
  position: relative;
  margin-bottom: 16px;
  padding: 18px 12px 12px;
  border: 1px solid var(--border-light);
  border-radius: 22px;
  background: var(--bg-primary);
  color: var(--text-primary);
  box-shadow: var(--shadow-medium);
}

.card-top {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
  padding-left: 4px;

  h3 {
    flex: 1;
    margin: 0;
    overflow: hidden;
    font-size: 22px;
    font-weight: 800;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
}

.index-badge {
  position: absolute;
  top: 0;
  left: 0;
  padding: 4px 10px 6px;
  border-radius: 16px 4px 12px 0;
  background: var(--primary-color);
  color: #fff;
  font-size: 13px;
  font-weight: 800;
}

.formation-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.pet {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 58px;
  height: 58px;
  padding: 6px;
  border-radius: 50%;
  background: var(--bg-tertiary);

  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  span {
    color: var(--text-tertiary);
    font-size: 13px;
  }
}

.heroes {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 4px;
}

.hero {
  min-width: 0;
  padding: 4px 2px 8px;
  border-radius: 12px;
  background: var(--bg-secondary);
  text-align: center;
}

.avatar-wrap {
  position: relative;
  height: 64px;
  overflow: hidden;
  border-radius: 10px;
  background: #2b241c;

  img,
  .avatar-empty {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.avatar-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 12px;
}

.slot-label,
.level {
  position: absolute;
  z-index: 1;
  color: #fff;
  font-size: 10px;
  line-height: 1;
}

.slot-label {
  top: 3px;
  left: 3px;
  padding: 2px 4px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.92);
  color: #1d2433;
  font-weight: 800;
}

.level {
  right: 4px;
  bottom: 4px;
  left: 4px;
  padding: 2px 0;
  border-radius: 8px;
  background: rgba(55, 65, 81, 0.72);
  font-weight: 800;
  text-align: center;
}

.hero-name {
  margin-top: 4px;
  overflow: hidden;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.hero-meta,
.quench {
  font-size: 10px;
  line-height: 1.35;
  color: var(--text-secondary);
}

.quench .red,
.quench .orange {
  color: var(--warning-color);
  font-weight: 800;
}

.quench .orange {
  margin-left: 2px;
}

.dots {
  display: flex;
  justify-content: center;
  gap: 3px;
  min-height: 8px;
  margin-top: 2px;

  i {
    width: 7px;
    height: 7px;
    border-radius: 50%;
  }

  .red {
    background: #ef4444;
  }

  .orange {
    background: #f59e0b;
  }

  .purple {
    background: #a855f7;
  }

  .blue {
    background: #3b82f6;
  }

  .green {
    background: #22c55e;
  }

  .white,
  .empty {
    background: #d0d5dd;
  }
}

.team-tag {
  padding: 6px 10px;
  border: 1px solid var(--primary-color);
  border-radius: 10px;
  background: var(--primary-color-light);
  color: var(--primary-color);
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
}

.card-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid var(--border-light);

  button {
    background: transparent;
    font-size: 15px;
    font-weight: 700;
  }

  .danger {
    color: var(--error-color);
  }

  .link {
    color: var(--primary-color);
  }

  .sync {
    min-width: 72px;
    height: 36px;
    padding: 0 16px;
    border-radius: 10px;
    background: var(--primary-color);
    color: #fff;
  }
}

.pet-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  max-height: 60vh;
  overflow: auto;
}

.pet-option {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px 4px;
  border: 2px solid transparent;
  border-radius: 10px;
  background: var(--bg-secondary);
  color: inherit;

  img {
    width: 48px;
    height: 48px;
    object-fit: contain;
  }

  span {
    font-size: 12px;
  }

  &.active {
    border-color: var(--primary-color);
    background: var(--primary-color-light);
  }
}

.add-lineup {
  flex: 0 0 auto;
  height: 32px;
  padding: 0 12px;
  border: 0;
  border-radius: 10px;
  background: var(--primary-color);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
}

.sheet-mask {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: var(--bg-overlay);
}

.progress-mask {
  align-items: center;
  padding: 14px;
}

.save-sheet,
.progress-sheet {
  width: min(400px, calc(100% - 28px));
  border-radius: 20px;
  background: var(--bg-primary);
  color: var(--text-primary);
}

.save-sheet {
  width: 100%;
  max-width: 520px;
  margin-bottom: calc(72px + env(safe-area-inset-bottom));
  padding: 18px 16px 16px;
  border-radius: 16px 16px 0 0;

  h3 {
    margin: 0 0 14px;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 12px;
    font-size: 13px;
    color: var(--text-secondary);
  }

  select,
  input {
    height: 40px;
    padding: 0 10px;
    border: 1px solid var(--border-medium);
    border-radius: 10px;
    background: var(--bg-primary);
    color: var(--text-primary);
    font-size: 14px;
  }
}

.save-actions,
.progress-footer {
  display: flex;
  gap: 10px;
}

.save-actions button,
.progress-footer button {
  flex: 1;
  height: 40px;
  border: 0;
  border-radius: 10px;
  background: var(--bg-tertiary);
  color: var(--text-primary);
  cursor: pointer;
}

.save-actions .primary,
.progress-footer .primary {
  background: var(--primary-color);
  color: #fff;
}

.progress-sheet {
  max-height: calc(100% - 28px);
  padding: 22px;
  overflow-y: auto;
}

.progress-head {
  display: flex;
  gap: 12px;
  align-items: center;

  h2 {
    margin: 0;
    font-size: 19px;
  }

  p {
    margin: 3px 0 0;
    overflow: hidden;
    color: var(--text-tertiary);
    font-size: 12px;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
}

.progress-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border-radius: 13px;
  background: var(--primary-color-light);
  color: var(--primary-color);

  svg {
    width: 23px;
    height: 23px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  &.success {
    background: rgba(24, 160, 88, 0.16);
    color: var(--success-color);
  }

  &.error {
    background: rgba(208, 48, 80, 0.16);
    color: var(--error-color);
  }
}

.progress-meter {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin: 22px 0 9px;
  color: var(--text-secondary);
  font-size: 13px;

  strong {
    color: var(--primary-color);
    font-size: 32px;
    line-height: 1;
  }

  small {
    margin-left: 2px;
    font-size: 15px;
  }
}

.progress-icon.success + div + .progress-meter strong,
.progress-sheet:has(.progress-icon.success) .progress-meter strong {
  color: var(--success-color);
}

.progress-sheet:has(.progress-icon.error) .progress-meter strong {
  color: var(--error-color);
}

.progress-bar {
  height: 6px;
  overflow: hidden;
  border-radius: 6px;
  background: var(--bg-tertiary);

  i {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--primary-color);
  }

  i.success {
    background: var(--success-color);
  }

  i.error {
    background: var(--error-color);
  }
}

.progress-detail {
  min-height: 66px;
  margin: 14px 0 15px;
  padding: 10px 12px;
  border: 1px solid var(--border-light);
  border-radius: 10px;
  background: var(--bg-secondary);

  div {
    margin-bottom: 4px;
    color: var(--primary-color);
    font-size: 12px;
    font-weight: 700;
  }

  p {
    margin: 0;
    font-size: 12px;
    line-height: 1.6;
  }
}

.progress-steps {
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 35px;
    padding: 0 9px;
    border-radius: 8px;
    color: var(--text-tertiary);
  }

  li.current {
    background: var(--primary-color-light);
    color: var(--text-primary);
  }

  li.done {
    color: var(--text-primary);
  }

  span {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 21px;
    height: 21px;
    border: 1px solid var(--border-light);
    border-radius: 50%;
    font-size: 10px;
    font-weight: 700;
  }

  li.done span,
  li.current span {
    border: 0;
    background: rgba(24, 160, 88, 0.16);
    color: var(--success-color);
  }

  li.current span {
    background: var(--primary-color-light);
    color: var(--primary-color);
  }

  li.error span {
    background: rgba(208, 48, 80, 0.16);
    color: var(--error-color);
  }

  em {
    flex: 1;
    font-style: normal;
    font-size: 13px;
  }

  b {
    font-size: 12px;
    font-weight: 600;
  }

  li.done b {
    color: var(--success-color);
  }

  li.current b {
    color: var(--primary-color);
  }

  li.error b {
    color: var(--error-color);
  }
}

.progress-footnote {
  margin: 15px 0 0;
  padding-top: 13px;
  border-top: 1px solid var(--border-light);
  color: var(--text-tertiary);
  font-size: 10px;
  line-height: 1.7;
  text-align: center;
}

.progress-footer {
  margin-top: 15px;
  padding-top: 13px;
  border-top: 1px solid var(--border-light);
}
</style>
