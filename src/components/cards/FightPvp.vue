<template>
  <div class="fight-pvp-container">
    <div class="status-card main-card">
      <div class="action-section">
        <div class="source-row">
          <button
            type="button"
            class="source-btn"
            :disabled="fighting || pickerLoading"
            @click="openSourcePicker('friend')"
          >
            好友列表
          </button>
          <button
            type="button"
            class="source-btn"
            :disabled="fighting || pickerLoading"
            @click="openSourcePicker('arena')"
          >
            竞技场
          </button>
        </div>
        <div class="count-row">
          <button
            v-for="count in fightCounts"
            :key="count"
            type="button"
            class="count-chip"
            :class="{ active: fightNum === count }"
            @click="fightNum = count"
          >
            X{{ count }}
          </button>
        </div>
        <n-input
          v-model:value="targetId"
          type="text"
          placeholder="请输入角色ID"
          class="target-input"
          size="large"
          @keyup.enter="startPk()"
        />
        <n-button
          class="start-pk"
          type="primary"
          block
          size="large"
          :loading="fighting"
          :disabled="fighting || !String(targetId || '').trim()"
          @click="startPk()"
        >
          开始PK
        </n-button>
      </div>

      <div v-if="memberData" class="opponent-line">
        <button
          type="button"
          class="star-btn"
          :class="{ on: isCurrentFavorite }"
          @click="toggleFavorite"
        >
          {{ isCurrentFavorite ? "★" : "☆" }}
        </button>
        <n-avatar round :size="36" :src="memberData.headImg" />
        <div class="opponent-main">
          <strong>{{ memberData.name }}</strong>
          <span>{{ memberData.serverName }} · {{ memberData.power }}</span>
        </div>
      </div>

      <div
        v-if="fightResult && resultStats"
        ref="exportDom"
        class="info-card result-card"
      >
        <div class="card-title">
          <h4>
            切磋结果
            <span v-if="fighting"
              >{{ resultStats.finished }}/{{ resultStats.total }}</span
            >
          </h4>
          <n-button
            size="tiny"
            quaternary
            :disabled="fighting"
            @click="handleExport1"
          >
            导出
          </n-button>
        </div>
        <div class="result-summary">
          <div class="summary-item">
            <span class="summary-label">胜</span>
            <span class="summary-value win-count">{{ resultStats.wins }}</span>
          </div>
          <div class="summary-item">
            <span class="summary-label">负</span>
            <span class="summary-value loss-count">{{
              resultStats.losses
            }}</span>
          </div>
          <div class="summary-item">
            <span class="summary-label">胜率</span>
            <span class="summary-value">{{ resultStats.winRate }}%</span>
          </div>
        </div>
      </div>

      <div class="fav-help">
        <p>收藏说明</p>
        <ul>
          <li>最多可收藏 100 个用户（当前：{{ favorites.length }}/100）</li>
          <li>查出对手后，点左侧星标即可收藏</li>
          <li>也可以从好友列表或竞技场名单里直接收藏</li>
          <li>点卡片上的 PK 直接开打，点删除即可移除</li>
        </ul>
      </div>

      <div v-if="favorites.length" class="fav-list">
        <div v-for="item in favorites" :key="item.id" class="fav-card">
          <n-avatar round :size="44" :src="item.headImg || ''" />
          <div class="fav-meta">
            <strong>{{ item.name || item.id }}</strong>
            <span>ID: {{ item.id }}</span>
            <span v-if="item.savedAt"
              >收藏时间: {{ formatSavedAt(item.savedAt) }}</span
            >
          </div>
          <button
            type="button"
            class="fav-pk"
            :disabled="fighting"
            @click="startPk(item.id)"
          >
            PK
          </button>
          <button
            type="button"
            class="fav-del"
            @click="removeFavorite(item.id)"
          >
            删除
          </button>
        </div>
      </div>
    </div>

    <n-modal
      v-model:show="pickerVisible"
      preset="card"
      :title="pickerSource === 'friend' ? '从好友列表收藏' : '从竞技场收藏'"
      :style="{ width: 'min(520px, calc(100vw - 24px))' }"
      :bordered="false"
    >
      <div class="picker-toolbar">
        <n-input
          v-model:value="pickerKeyword"
          placeholder="搜索名字或角色ID"
          clearable
        />
        <button
          type="button"
          class="source-btn picker-all"
          :disabled="pickerLoading || !filteredPicker.length"
          @click="favoriteVisiblePlayers"
        >
          全部收藏
        </button>
      </div>
      <div v-if="pickerLoading" class="picker-empty">正在获取名单...</div>
      <div v-else-if="!filteredPicker.length" class="picker-empty">
        没有可收藏的玩家
      </div>
      <div v-else class="picker-list">
        <div
          v-for="player in filteredPicker"
          :key="player.id"
          class="picker-row"
        >
          <button
            type="button"
            class="star-btn"
            :class="{ on: isFavoriteId(player.id) }"
            @click="toggleFavoriteEntry(player)"
          >
            {{ isFavoriteId(player.id) ? "★" : "☆" }}
          </button>
          <n-avatar round :size="36" :src="player.headImg || ''" />
          <div class="picker-meta">
            <strong>{{ player.name }}</strong>
            <span>
              ID: {{ player.id }}
              <template v-if="player.power"> · {{ player.power }}</template>
            </span>
          </div>
          <button
            type="button"
            class="fav-pk"
            :disabled="fighting"
            @click="pickAndFight(player.id)"
          >
            PK
          </button>
        </div>
      </div>
    </n-modal>

    <!-- 武将详情模态框 -->
    <n-modal
      v-model:show="showHeroModal"
      class="hero-detail-modal"
      preset="card"
      title="武将信息"
      size="large"
      :bordered="false"
      :segmented="{ content: 'soft', footer: 'soft' }"
      :style="{ width: '600px' }"
    >
      <template #header-extra>
        <span class="hero-id">武将ID: {{ heroModealTemp?.heroId }}</span>
      </template>

      <div v-if="heroModealTemp" class="hero-modal-content">
        <div class="hero-modal-header">
          <div class="hero-modal-avatar">
            <img
              v-if="heroModealTemp.heroAvate"
              :src="heroModealTemp.heroAvate"
              :alt="heroModealTemp.heroName"
            />
          </div>
          <div class="hero-modal-basic">
            <h3 class="hero-modal-name">{{ heroModealTemp.heroName }}</h3>
            <div class="hero-modal-stats">
              <span class="stat-item">{{ heroModealTemp.power }}</span>
              <span class="stat-item">等级: {{ heroModealTemp.level }}</span>
              <span class="stat-item">星级: {{ heroModealTemp.star }}</span>
              <n-tag :type="heroModealTemp.HolyBeast ? 'success' : 'warning'">
                {{ heroModealTemp.HolyBeast ? "已激活" : "未激活" }}
              </n-tag>
            </div>
          </div>
        </div>

        <div class="hero-modal-details">
          <n-descriptions label-placement="left" column="3" bordered>
            <n-descriptions-item label="战力">
              {{ heroModealTemp.power }}
            </n-descriptions-item>
            <n-descriptions-item label="等级">
              {{ heroModealTemp.level }}
            </n-descriptions-item>
            <n-descriptions-item label="星级">
              {{ heroModealTemp.star }}
            </n-descriptions-item>
            <n-descriptions-item label="开孔数">
              {{ heroModealTemp.hole }}
            </n-descriptions-item>
            <n-descriptions-item label="红孔数">
              {{ heroModealTemp.red }}
            </n-descriptions-item>
            <n-descriptions-item label="四圣状态">
              {{ heroModealTemp.HolyBeast ? "已激活" : "未激活" }}
            </n-descriptions-item>
            <n-descriptions-item
              label="四圣等级"
              v-if="heroModealTemp.HolyBeast"
            >
              {{ heroModealTemp.HBlevel }}
            </n-descriptions-item>
            <n-descriptions-item label="鱼灵">
              {{
                !isSameGameValue(
                  heroModealTemp?.PearlInfo?.FishInfo?.name,
                  undefined,
                )
                  ? heroModealTemp.PearlInfo?.FishInfo?.name
                  : "无"
              }}
            </n-descriptions-item>
            <n-descriptions-item label="鱼珠技能">
              {{
                !isSameGameValue(
                  heroModealTemp?.PearlInfo?.PearlSkill?.name,
                  undefined,
                )
                  ? heroModealTemp.PearlInfo?.PearlSkill?.name
                  : "无"
              }}
            </n-descriptions-item>
            <n-descriptions-item label="鱼灵洗练">
              <div v-if="heroModealTemp?.PearlInfo?.slotMap?.length > 0">
                <div
                  v-for="item in heroModealTemp.PearlInfo.slotMap"
                  :key="item.id"
                  class="ModalEquipment"
                  :style="`background-color:${item.value}`"
                ></div>
              </div>
              <div v-else>无</div>
            </n-descriptions-item>
          </n-descriptions>
        </div>

        <div class="hero-modal-equipment">
          <h4 class="section-title">装备详情</h4>
          <div class="equipment-grid">
            <div class="equipment-item">
              <span class="equipment-label">武器:</span>
              <div class="equipment-slots">
                <div
                  v-for="(item, idx) in Object.values(
                    Object.values(heroModealTemp.equipment)[0]?.quenches || {},
                  )"
                  :key="idx"
                  class="equipment-slot"
                  :class="{ 'red-slot': item.colorId === 6 }"
                ></div>
              </div>
            </div>
            <div class="equipment-item">
              <span class="equipment-label">衣服:</span>
              <div class="equipment-slots">
                <div
                  v-for="(item, idx) in Object.values(
                    Object.values(heroModealTemp.equipment)[1]?.quenches || {},
                  )"
                  :key="idx"
                  class="equipment-slot"
                  :class="{ 'red-slot': item.colorId === 6 }"
                ></div>
              </div>
            </div>
            <div class="equipment-item">
              <span class="equipment-label">头盔:</span>
              <div class="equipment-slots">
                <div
                  v-for="(item, idx) in Object.values(
                    Object.values(heroModealTemp.equipment)[2]?.quenches || {},
                  )"
                  :key="idx"
                  class="equipment-slot"
                  :class="{ 'red-slot': item.colorId === 6 }"
                ></div>
              </div>
            </div>
            <div class="equipment-item">
              <span class="equipment-label">坐骑:</span>
              <div class="equipment-slots">
                <div
                  v-for="(item, idx) in Object.values(
                    Object.values(heroModealTemp.equipment)[3]?.quenches || {},
                  )"
                  :key="idx"
                  class="equipment-slot"
                  :class="{ 'red-slot': item.colorId === 6 }"
                ></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="modal-footer">
          <n-button type="default" @click="showHeroModal = false"
            >关闭</n-button
          >
        </div>
      </template>
    </n-modal>
  </div>
</template>

<script setup>
import { useMessage } from "naive-ui";
import { computed, onMounted, ref, watch } from "vue";
import { useTokenStore } from "@/stores/tokenStore";
import { captureElement as html2canvas } from "@/utils/captureElement";
import { isSameGameValue } from "@/utils/gameValue.js";

import { gettoday } from "@/utils/goldWarrankUtils";
import {
  formatWeapon,
  HERO_DICT,
  HeroFillInfo,
  legacycolor,
} from "@/utils/HeroList";
import { downloadCanvasAsImage } from "@/utils/imageExport";

defineProps({
  visible: {
    type: Boolean,
    default: false,
  },
  inline: {
    type: Boolean,
    default: false,
  },
});

// 确保legacycolor在模板中可用
const legacyColorMap = legacycolor;

const message = useMessage();
const tokenStore = useTokenStore();

const exportDom = ref(null);
const loading1 = ref(false);
const querying = ref(false);
const fighting = ref(false);
const FAVORITE_KEY = "pvpFavoriteTargets";
const favorites = ref([]);
const pickerVisible = ref(false);
const pickerSource = ref("friend");
const pickerLoading = ref(false);
const pickerKeyword = ref("");
const pickerList = ref([]);
const isFavoriteId = (id) =>
  favorites.value.some((item) => item.id === String(id || "").trim());
const isCurrentFavorite = computed(() => isFavoriteId(targetId.value));
const filteredPicker = computed(() => {
  const keyword = pickerKeyword.value.trim().toLowerCase();
  if (!keyword) return pickerList.value;
  return pickerList.value.filter((player) =>
    `${player.name} ${player.id}`.toLowerCase().includes(keyword),
  );
});
const resultStats = computed(() => {
  const result = fightResult.value;
  if (!result) return null;
  const finished = result.resultCount?.length || 0;
  const wins = result.winCount || 0;
  const rate = (value) => (finished ? Math.round((value / finished) * 100) : 0);
  return {
    finished,
    total: result.total || fightNum.value,
    wins,
    losses: Math.max(0, finished - wins),
    winRate: rate(wins),
    ourDie: finished
      ? Math.round((result.ourTotalDieHeroCount / (finished * 5)) * 100)
      : 0,
    enemyDie: finished
      ? Math.round((result.enemyTotalDieHeroCount / (finished * 5)) * 100)
      : 0,
  };
});
const loadingText = ref("正在查询对手信息...");
const topranklist = ref(null);

const queryDate = ref("");
const targetId = ref("");

//切磋对手信息
const memberData = ref(null);
//批量数量
const fightNum = ref(1);
//战斗结果
const fightResult = ref(null);

// 监听targetId变化，清除之前的切磋结果
watch(targetId, (newId, oldId) => {
  if (newId !== oldId) {
    fightResult.value = null;
  }
});
// 模态框控制符
const showHeroModal = ref(false);
//选中的武将信息
const heroModealTemp = ref(null);
const fightCounts = [1, 10, 20, 50, 100];

// 分页状态

// 每页20条，共5页

// 计算总页数

const selectHeroInfo = (heroInfo) => {
  showHeroModal.value = true;
  heroModealTemp.value = heroInfo;
};

// 获取当前页的数据

// 格式化战力
const formatPower = (power) => {
  if (!power) return "0";
  if (power >= 100000000) {
    return `${(power / 100000000).toFixed(2)}亿`;
  }
  if (power >= 10000) {
    return `${(power / 10000).toFixed(2)}万`;
  }
  return power.toString();
};

// 获取战斗样式类

// 处理图片加载错误

// 切磋
const fetchfightPVP = async () => {
  if (!tokenStore.selectedToken) {
    message.warning("请先选择游戏角色");
    return;
  }

  const tokenId = tokenStore.selectedToken.id;

  if (!(await tokenStore.ensureSocket(tokenId))) {
    message.warning("账号还在连接，稍后再查");
    return;
  }

  loading1.value = true;
  fighting.value = true;
  queryDate.value = gettoday();
  const liveResult = {
    winCount: 0,
    ourTotalDieHeroCount: 0,
    enemyTotalDieHeroCount: 0,
    resultCount: [],
    total: fightNum.value,
  };
  fightResult.value = liveResult;

  try {
    let winCount = 0;
    let ourTotalDieHeroCount = 0; // 我方总掉落将领数
    let enemyTotalDieHeroCount = 0; // 敌方总掉落将领数
    for (let i = 0; i < fightNum.value; i++) {
      const result = await tokenStore.sendMessageWithPromise(
        tokenId,
        "fight_startpvp",
        {
          targetId: targetId.value,
        },
        5000,
      );
      if (!result.battleData) {
        message.warning("切磋错误");
        return;
      }
      //处理掉将情况
      let leftCount = 0;
      result.battleData.result.sponsor.teamInfo.forEach((item) => {
        if (isSameGameValue(item.hp, 0)) {
          leftCount++;
        }
      });
      ourTotalDieHeroCount += leftCount;

      let rightCount = 0;
      result.battleData.result.accept.teamInfo.forEach((item) => {
        if (isSameGameValue(item.hp, 0)) {
          rightCount++;
        }
      });
      enemyTotalDieHeroCount += rightCount;

      const tempObj = {
        leftName: result.battleData.leftTeam.name,
        leftheadImg: result.battleData.leftTeam.headImg,
        leftpower: formatPower(result.battleData.leftTeam.power),
        rightName: result.battleData.rightTeam.name,
        rightheadImg: result.battleData.rightTeam.headImg,
        rightpower: formatPower(result.battleData.rightTeam.power),
        //掉将情况
        leftDieHero: leftCount,
        rightDieHero: rightCount,
        isWin: !!result.battleData.result.isWin, //对战结果
      };
      if (result.battleData.result.isWin) {
        winCount++;
      }
      fightResult.value.resultCount.push(tempObj);
      fightResult.value.winCount = winCount;
      fightResult.value.ourTotalDieHeroCount = ourTotalDieHeroCount;
      fightResult.value.enemyTotalDieHeroCount = enemyTotalDieHeroCount;
    }
    return liveResult;
  } catch (error) {
    message.error(`查询失败: ${error.message}`);
    topranklist.value = null;
  } finally {
    loading1.value = false;
    fighting.value = false;
  }
};

// 查询
const fetchTargetInfo = async ({ keepResult = false } = {}) => {
  if (!tokenStore.selectedToken) {
    message.warning("请先选择游戏角色");
    return;
  }

  const tokenId = tokenStore.selectedToken.id;

  if (!(await tokenStore.ensureSocket(tokenId))) {
    if (!keepResult) message.warning("账号还在连接，稍后再查");
    return;
  }

  if (!keepResult) fightResult.value = null;

  querying.value = true;
  queryDate.value = gettoday();

  try {
    const result = await tokenStore.sendMessageWithPromise(
      tokenId,
      "rank_getroleinfo",
      {
        bottleType: 0,
        includeBottleTeam: false,
        isSearch: false,
        roleId: targetId.value,
      },
      5000,
    );

    if (!result.roleInfo && !result.legionInfo) {
      if (!keepResult) {
        memberData.value = null;
        message.warning("未查询到对手信息");
      }
      return;
    }
    const teamData = {};
    const heroAndholdAndRed = getHeroInfo(result.roleInfo.heroes);
    // 处理鱼灵信息
    const fishInfo = HeroFillInfo(result.roleInfo);
    // 将鱼灵信息添加到英雄列表中
    heroAndholdAndRed.heroList.forEach((hero) => {
      hero.PearlInfo = fishInfo[hero.artifactId] || {};
    });
    // 俱乐部名称
    teamData.legionName = result.legionInfo?.name || "无俱乐部";
    // 俱乐部当前红数
    teamData.legionRed =
      result.legionInfo?.statistics["battle:red:quench"] || "无";
    // 俱乐部历史最高红数
    teamData.legionMaxRed = result.legionInfo?.statistics["red:quench"] || "无";
    // 俱乐部历史最高战力
    teamData.MaxPower = formatPower(
      result.legionInfo?.statistics["max:power"] || "0",
    );
    // 切磋对手武将信息
    teamData.heroList = heroAndholdAndRed.heroList;
    // 切磋对手玩家头像
    teamData.headImg = result.roleInfo.headImg;
    teamData.lordWeaponId = formatWeapon(result.roleInfo.lordWeaponId);
    // 切磋对手玩家名称
    teamData.name = result.roleInfo.name;
    teamData.power = formatPower(result.roleInfo.power);
    teamData.serverName = result.roleInfo.serverName;
    teamData.hole = heroAndholdAndRed.holeCount;
    teamData.red = heroAndholdAndRed.redCount;
    teamData.legacy = result.roleInfo.legacy?.color || 0; // 功法等级
    memberData.value = teamData;
    syncFavorite(teamData);
    return teamData;
  } catch (error) {
    if (!keepResult) message.error(`查询失败: ${error.message}`);
    topranklist.value = null;
  } finally {
    querying.value = false;
  }
};

const startPk = (id) => {
  const roleId = String(id ?? targetId.value ?? "").trim();
  if (!roleId) {
    message.warning("请输入角色ID");
    return;
  }
  if (fighting.value) return;
  targetId.value = roleId;
  fetchTargetInfo({ keepResult: true });
  fightPVPRefresh();
};

const formatSavedAt = (ts) => {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

const loadFavorites = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(FAVORITE_KEY) || "[]");
    favorites.value = Array.isArray(saved) ? saved : [];
  } catch {
    favorites.value = [];
  }
};

const saveFavorites = () => {
  localStorage.setItem(FAVORITE_KEY, JSON.stringify(favorites.value));
};

const toggleFavoriteEntry = (entry) => {
  const id = String(entry?.id || "").trim();
  if (!id) return;
  const index = favorites.value.findIndex((item) => item.id === id);
  if (index >= 0) {
    favorites.value.splice(index, 1);
    saveFavorites();
    return;
  }
  if (favorites.value.length >= 100) {
    message.warning("最多收藏 100 个");
    return false;
  }
  favorites.value.unshift({
    id,
    name: entry.name || id,
    headImg: entry.headImg || "",
    power: entry.power || "",
    savedAt: Date.now(),
  });
  saveFavorites();
  return true;
};

const toggleFavorite = () => {
  toggleFavoriteEntry({
    id: targetId.value,
    name: memberData.value?.name,
    headImg: memberData.value?.headImg,
    power: memberData.value?.power,
  });
};

const favoriteVisiblePlayers = () => {
  const pending = filteredPicker.value.filter(
    (player) => !isFavoriteId(player.id),
  );
  if (!pending.length) {
    message.info("这些玩家都已收藏");
    return;
  }
  const room = 100 - favorites.value.length;
  if (room <= 0) {
    message.warning("最多收藏 100 个");
    return;
  }
  const accepted = pending.slice(0, room);
  favorites.value = [
    ...accepted.map((player) => ({
      id: player.id,
      name: player.name || player.id,
      headImg: player.headImg || "",
      power: player.power || "",
      savedAt: Date.now(),
    })),
    ...favorites.value,
  ];
  saveFavorites();
  message.success(`已收藏 ${accepted.length} 人`);
  if (accepted.length < pending.length) {
    message.warning("最多收藏 100 个");
  }
};

const collectPlayers = (payload) => {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (typeof payload !== "object") return [];
  const keys = [
    "friendList",
    "friends",
    "friendMap",
    "roleList",
    "rankList",
    "list",
    "targets",
    "targetList",
  ];
  for (const key of keys) {
    if (payload[key] == null) continue;
    const value = payload[key];
    if (Array.isArray(value)) return value;
    if (typeof value === "object") return Object.values(value);
  }
  return Object.values(payload).filter(
    (item) => item && typeof item === "object" && (item.roleId || item.id),
  );
};

const normalizePlayers = (payload) => {
  const seen = new Set();
  const players = [];
  collectPlayers(payload).forEach((raw) => {
    if (!raw || typeof raw !== "object") return;
    const profile = raw.roleInfo || raw.role || raw.info || raw;
    const id = String(
      profile.roleId ?? raw.roleId ?? profile.id ?? raw.id ?? "",
    ).trim();
    if (!id || id === "0" || seen.has(id)) return;
    seen.add(id);
    const rawPower = profile.power ?? raw.power;
    players.push({
      id,
      name: profile.name || raw.name || id,
      headImg: profile.headImg || raw.headImg || "",
      power:
        typeof rawPower === "number" ? formatPower(rawPower) : rawPower || "",
    });
  });
  return players;
};

const requireToken = async () => {
  if (!tokenStore.selectedToken) {
    message.warning("请先选择游戏角色");
    return null;
  }
  const tokenId = tokenStore.selectedToken.id;
  if (!(await tokenStore.ensureSocket(tokenId))) {
    message.warning("账号还在连接，稍后再查");
    return null;
  }
  return tokenId;
};

const fetchFriendPlayers = async (tokenId) => {
  const result = await tokenStore.sendMessageWithPromise(
    tokenId,
    "friend_list",
    {},
    8000,
  );
  return normalizePlayers(result);
};

const fetchArenaPlayers = async (tokenId) => {
  const players = [];
  let targetError = null;
  try {
    await tokenStore.sendMessageWithPromise(
      tokenId,
      "arena_startarea",
      {},
      8000,
    );
    const targets = await tokenStore.sendMessageWithPromise(
      tokenId,
      "arena_getareatarget",
      { refresh: false },
      8000,
    );
    players.push(...normalizePlayers(targets));
  } catch (error) {
    targetError = error;
  }
  try {
    const rank = await tokenStore.sendMessageWithPromise(
      tokenId,
      "arena_getarearank",
      { rankType: 1 },
      8000,
    );
    players.push(...normalizePlayers(rank));
  } catch (error) {
    if (!players.length) throw targetError || error;
  }
  return normalizePlayers(players);
};

const openSourcePicker = async (source) => {
  const tokenId = await requireToken();
  if (!tokenId) return;
  pickerSource.value = source;
  pickerKeyword.value = "";
  pickerList.value = [];
  pickerVisible.value = true;
  pickerLoading.value = true;
  try {
    pickerList.value =
      source === "friend"
        ? await fetchFriendPlayers(tokenId)
        : await fetchArenaPlayers(tokenId);
    if (!pickerList.value.length) {
      message.warning(
        source === "friend" ? "好友列表是空的" : "没有可收藏的竞技场玩家",
      );
    }
  } catch (error) {
    message.error(`获取失败: ${error.message}`);
  } finally {
    pickerLoading.value = false;
  }
};

const pickAndFight = (id) => {
  pickerVisible.value = false;
  startPk(id);
};

const removeFavorite = (id) => {
  favorites.value = favorites.value.filter((item) => item.id !== id);
  saveFavorites();
};

const syncFavorite = (teamData) => {
  const saved = favorites.value.find(
    (item) => item.id === String(targetId.value || "").trim(),
  );
  if (!saved) return;
  saved.name = teamData.name || saved.name;
  saved.power = teamData.power || saved.power;
  saved.headImg = teamData.headImg || saved.headImg;
  saveFavorites();
};

/**
 * 提取数组中的英雄信息
 * @param {object} heroObj
 */
const getHeroInfo = (heroObj) => {
  //统计总红数
  let redCount = 0;
  let holeCount = 0;
  const heroList = [];
  Object.values(heroObj).forEach((hero) => {
    const heroInfo = HERO_DICT[hero.heroId];
    const equipmentInfo = getEquipment(hero.equipment);
    const tempObj = {
      heroId: hero.heroId, //英雄ID
      heroSort: hero.battleTeamSlot, //阵容站位
      artifactId: hero.artifactId, //英雄装备ID，用于匹配鱼灵信息
      power: formatPower(hero.power), //英雄战力
      star: hero.star, //英雄星级
      equipment: hero.equipment, //英雄具体孔数和红数
      heroName: heroInfo.name, //英雄姓名
      heroAvate: heroInfo.avatar,
      level: hero.level, //英雄等级
      hole: equipmentInfo.holeCount, //英雄开孔数量
      red: equipmentInfo.redCount, //英雄红数
      HolyBeast: hero.hB?.active, //激活四圣
      HBlevel: hero.hB?.order || 0, //四圣等级
    };
    redCount += tempObj.red;
    holeCount += tempObj.hole;
    heroList.push(tempObj);
  });
  return {
    redCount,
    holeCount,
    heroList: heroList.sort((a, b) => {
      return a.heroSort - b.heroSort;
    }),
  };
};

//获取装备信息红数和孔数
const getEquipment = (equipment) => {
  let redCount = 0;
  let holeCount = 0;

  //此处遍历4件装备
  Object.values(equipment).forEach((equ) => {
    //遍历每件装备的属性
    Object.values(equ.quenches).forEach((item) => {
      holeCount++;
      if (isSameGameValue(item.colorId, 6)) {
        redCount++;
      }
    });
  });
  return { redCount, holeCount };
};

// 处理分页大小改变

// 刷新战绩
const fightPVPRefresh = () => {
  fetchfightPVP();
};

//获取对手信息
const getTargetInfo = () => {
  fetchTargetInfo();
};

const handleExport1 = async () => {
  // 校验：确保DOM已正确绑定
  if (!exportDom.value) {
    // eslint-disable-next-line no-alert -- Preserve the existing native notification or confirmation flow.
    alert("未找到要导出的DOM元素");
    return;
  }

  try {
    // 获取结果列表元素
    const resultList = exportDom.value.querySelector(".result-list");
    let originalMaxHeight = "";
    let originalOverflow = "";
    let originalPaddingRight = "";

    // 临时移除结果列表的高度限制，让所有结果都可见
    if (resultList) {
      originalMaxHeight = resultList.style.maxHeight;
      originalOverflow = resultList.style.overflowY;
      originalPaddingRight = resultList.style.paddingRight;

      resultList.style.maxHeight = "none";
      resultList.style.overflowY = "visible";
      resultList.style.paddingRight = "0";
    }

    // 等待DOM更新
    await new Promise((resolve) => setTimeout(resolve, 100));

    // 生成canvas并导出
    const canvas = await html2canvas(exportDom.value, {
      scale: 2, // 放大2倍，解决图片模糊问题
      useCORS: true, // 允许跨域图片（若DOM内有远程图片，需开启）
      backgroundColor: "#ffffff", // 避免透明背景（默认透明）
      logging: false, // 关闭控制台日志
      allowTaint: true, // 允许跨域图片
      taintTest: false, // 关闭跨域测试
    });

    // 恢复原始样式
    if (resultList) {
      resultList.style.maxHeight = originalMaxHeight;
      resultList.style.overflowY = originalOverflow;
      resultList.style.paddingRight = originalPaddingRight;
    }

    downloadCanvasAsImage(canvas, "切磋结果.png");
  } catch (err) {
    console.error("导出图片失败:", err);
    // eslint-disable-next-line no-alert -- Preserve the existing native notification or confirmation flow.
    alert("导出图片失败，请重试");
  }
};

// 关闭弹窗

// 暴露方法给父组件
defineExpose({
  fetchfightPVP,
});

// Inline 模式：挂载后自动拉取
onMounted(() => {
  loadFavorites();
});
</script>

<style scoped lang="scss">
.fight-pvp-container {
  width: 100%;
  // padding: 16px;
}

.main-card {
  background: var(--bg-primary);
  border-radius: var(--border-radius-xl);
  padding: 20px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  transition: all 0.3s ease;
}

.main-card:hover {
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
  transform: translateY(-2px);
}

.card-header {
  display: flex;
  align-items: center;
  margin-bottom: 20px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border-light);
}

.card-header .status-icon {
  width: 48px;
  height: 48px;
  object-fit: contain;
  border-radius: 12px;
  margin-right: 16px;
}

.card-header .status-info {
  flex: 1;
}

.card-header .status-info h3 {
  margin: 0 0 4px 0;
  font-size: 24px;
  font-weight: 600;
  color: var(--text-primary);
}

.card-header .status-info p {
  margin: 0;
  font-size: 14px;
  color: var(--text-secondary);
}

.action-section {
  margin-bottom: 24px;
}

.action-section .input-group {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
}

.action-section .input-group .target-input {
  flex: 1;
}

.action-section .fight-options {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
}

.action-section .fight-options .option-item {
  display: flex;
  align-items: center;
  gap: 8px;
}

.action-section .fight-options .option-item .option-label {
  font-size: 14px;
  color: var(--text-secondary);
}

.action-section .fight-options .option-item .fight-count-select {
  width: 120px;
}

.action-section .fight-options .option-actions {
  display: flex;
  gap: 12px;
}

.loading-section {
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 40px 20px;
  background: var(--bg-secondary);
  border-radius: var(--border-radius-medium);
}

.empty-state {
  padding: 40px 20px;
  background: var(--bg-secondary);
  border-radius: var(--border-radius-medium);
  text-align: center;
}

.content-section {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.info-card {
  background: var(--bg-secondary);
  border: 1px solid var(--border-light);
  border-radius: var(--border-radius-large);
  padding: 12px;
  transition: all 0.3s ease;
}

.info-card:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
  transform: translateY(-1px);
}

.info-card .card-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
  padding-bottom: 4px;
  border-bottom: 1px solid var(--border-light);
}

.info-card .card-title h4 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
}

.info-card .card-title .card-title-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.info-card .card-title .hero-count {
  font-size: 13px;
  color: var(--text-secondary);
}

.info-card .card-title .click-hint {
  font-size: 12px;
  color: var(--text-tertiary);
  font-style: italic;
}

/* 左右卡片的额外优化 */
.info-card.left-card,
.info-card.right-card {
  padding: 10px;
  display: flex;
  flex-direction: column;
}

/* 确保对手信息卡片和对手阵容卡片高度完全一致 */
.info-card.left-card,
.info-card.right-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

/* 调整对手信息表格的内部间距 */
.info-table {
  border-spacing: 0;
  border-collapse: collapse;
}

.info-table tr {
  display: table-row;
  height: 26px;
}

.info-card.left-card .card-title,
.info-card.right-card .card-title {
  margin-bottom: 6px;
  padding-bottom: 4px;
}

.info-card.left-card .opponent-info-table {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.info-card.left-card .info-table {
  flex: 1;
}

/* 对手信息表格样式 */
.opponent-info-table {
  width: 100%;
  overflow-x: auto;
}

.info-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: auto; /* 自动表格布局，根据内容调整宽度 */
}

.info-table td {
  padding: 2px 5px; /* 进一步减少内边距 */
  font-size: 13px; /* 略微减小字体大小 */
  vertical-align: middle;
  height: 24px; /* 进一步减小行高 */
  line-height: 24px; /* 确保行高与内容对齐 */
}

.info-table .avatar-cell {
  width: 70px;
  text-align: center;
  padding: 6px;
}

.info-table .opponent-avatar {
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
  border: 2px solid var(--primary-color-light);
}

.info-table .label-cell {
  width: 100px;
  color: var(--text-secondary);
  text-align: right;
  font-weight: 500;
  background-color: var(--bg-secondary);
  border-right: 1px solid var(--border-light);
  white-space: nowrap; /* 确保标签不换行 */
}

.info-table .value-cell {
  color: var(--text-primary);
  text-align: left;
  font-weight: 500;
  padding-left: 10px;
  white-space: nowrap; /* 防止文本自动换行 */
  min-width: 120px; /* 确保有足够宽度显示内容 */
}

.info-table .highlight-row .value-cell {
  color: var(--primary-color);
  font-weight: 600;
}

.info-table .lineup {
  display: flex;
  gap: 6px;
  align-items: center;
}

.info-table .lineup .red-count {
  color: #ef4444;
  font-weight: 600;
}

.info-table .lineup .separator {
  color: var(--text-secondary);
}

.info-table .lineup .hole-count {
  color: #10b981;
  font-weight: 600;
}

.opponent-main-layout {
  display: grid;
  grid-template-columns: 320px 1fr;
  grid-template-rows: 1fr;
  gap: 16px;
  margin-bottom: 16px;
}

@media (max-width: 1200px) {
  .opponent-main-layout {
    grid-template-columns: 1fr;
    grid-template-rows: auto auto;
  }
}

.opponent-main-layout .left-card {
  grid-column: 1;
  grid-row: 1;
  display: flex;
  flex-direction: column;
}

.opponent-main-layout .right-card {
  grid-column: 2;
  grid-row: 1;
  display: flex;
  flex-direction: column;
}

@media (max-width: 1200px) {
  .opponent-main-layout .left-card {
    grid-column: 1;
    grid-row: 1;
  }
  .opponent-main-layout .right-card {
    grid-column: 1;
    grid-row: 2;
  }
}

/* 英雄卡片样式 */
.heroes-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 16px;
  margin-top: 16px;
  justify-items: center; /* 水平居中 */
  align-items: center; /* 垂直居中 */
  justify-content: center; /* 确保整个网格在容器中居中 */
  height: 100%;
  padding: 8px 0;
}

@media (max-width: 768px) {
  .heroes-grid {
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 12px;
  }
}

.heroes-grid.compact {
  grid-template-columns: repeat(5, 1fr);
  gap: 16px;
  justify-items: center; /* 水平居中 */
  align-items: center; /* 垂直居中 */
}

@media (max-width: 1200px) {
  .heroes-grid.compact {
    grid-template-columns: repeat(5, minmax(100px, 1fr));
    gap: 12px;
  }
}

@media (max-width: 768px) {
  .heroes-grid.compact {
    grid-template-columns: repeat(5, minmax(80px, 1fr));
    gap: 8px;
  }
}

.hero-card {
  background: var(--bg-primary);
  border: 1px solid var(--border-light);
  border-radius: var(--border-radius-medium);
  padding: 12px;
  text-align: center;
  cursor: pointer;
  transition: all 0.3s ease;
}

.hero-card:hover {
  transform: translateY(-3px);
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.12);
  border-color: var(--primary-color-light);
}

.hero-card.compact {
  padding: 12px;
  min-height: auto;
  width: 130px; /* 调整卡片宽度 */
  height: 190px; /* 调整卡片高度 */
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
}

.hero-avatar-container {
  position: relative;
  margin-bottom: 12px;
}

.hero-card.compact .hero-avatar-container {
  margin-bottom: 10px;
}

.hero-circle {
  width: 80px;
  height: 80px;
  border-radius: 50%;
  background: var(--bg-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  margin: 0 auto 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}

.hero-card.compact .hero-circle {
  width: 64px;
  height: 64px;
}

.hero-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.hero-placeholder {
  font-size: 24px;
  font-weight: 600;
  color: var(--text-secondary);
}

.hero-info {
  text-align: center;
}

.hero-name-row {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
  height: 22px; /* 设置固定行高 */
}

.hero-name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 22px; /* 与行高保持一致 */
  display: inline-flex;
  align-items: center;
  height: 100%;
}

.hero-card.compact .hero-name {
  font-size: 13px;
  margin: 0;
  line-height: 22px; /* 与行高保持一致 */
}

.holy-beast-tag {
  font-size: 10px;
  padding: 2px 6px;
  margin: 0;
  display: inline-flex;
  align-items: center;
  height: 22px; /* 与行高保持一致 */
  vertical-align: middle;
}

.hero-stats {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.hero-stats .stat-item {
  font-size: 12px;
  color: var(--text-secondary);
}

.hero-card.compact .hero-stats .stat-item {
  font-size: 11px;
  line-height: 16px;
}

/* 结果卡片样式 */
.result-card .card-title .result-summary {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
}

.result-summary .summary-item {
  display: flex;
  align-items: center;
  gap: 6px;
}

.result-summary .summary-label {
  font-size: 14px;
  color: var(--text-secondary);
}

.result-summary .summary-value {
  font-size: 16px;
  font-weight: 600;
}

.result-summary .win-rate .summary-value {
  color: var(--success-color);
}

.result-summary .die-rate .summary-value {
  color: var(--warning-color);
}

.result-summary .win-count .summary-value {
  color: var(--success-color);
}

.result-summary .loss-count .summary-value {
  color: var(--error-color);
}

.result-list {
  margin-top: 12px;
  display: grid;
  grid-template-columns: repeat(2, 1fr); /* 1行显示2场战斗结果 */
  gap: 12px;
  max-height: 500px; /* 限制最大高度 */
  overflow-y: auto; /* 添加垂直滚动 */
  padding-right: 8px; /* 为滚动条预留空间 */
}

/* 自定义滚动条样式 */
.result-list::-webkit-scrollbar {
  width: 6px;
}

.result-list::-webkit-scrollbar-track {
  background: var(--bg-secondary);
  border-radius: 3px;
}

.result-list::-webkit-scrollbar-thumb {
  background: var(--border-light);
  border-radius: 3px;
}

.result-list::-webkit-scrollbar-thumb:hover {
  background: var(--text-tertiary);
}

.battle-result-item {
  background: var(--bg-secondary);
  border: 1px solid var(--border-light);
  border-radius: var(--border-radius-medium);
  padding: 10px;
  transition: all 0.3s ease;
  width: 100%;
  box-sizing: border-box;
}

@media (max-width: 1200px) {
  .result-list {
    grid-template-columns: 1fr; /* 在小屏幕上恢复1行1场 */
  }
}

.battle-result-item:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}

.battle-result-item.win {
  border-left: 4px solid var(--success-color);
  background-color: rgba(16, 185, 129, 0.05);
}

.battle-result-item.loss {
  border-left: 4px solid var(--error-color);
  background-color: rgba(239, 68, 68, 0.05);
}

.battle-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}

.battle-index {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.battle-details {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

@media (max-width: 768px) {
  .battle-details {
    flex-direction: column;
    gap: 12px;
  }
}

.battle-side {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 12px;
}

.battle-side.left-side {
  justify-content: flex-end;
  text-align: right;
}

.battle-side.right-side {
  justify-content: flex-start;
}

.side-avatar {
  flex-shrink: 0;
}

.side-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.side-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.side-power,
.side-die {
  font-size: 12px;
  color: var(--text-secondary);
}

.battle-vs {
  font-size: 16px;
  font-weight: 600;
  color: var(--text-secondary);
  flex-shrink: 0;
}

/* 英雄详情模态框样式 */
.hero-detail-modal .hero-modal-content {
  padding: 20px 0;
}

.hero-modal-header {
  display: flex;
  gap: 24px;
  align-items: center;
  margin-bottom: 24px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--border-light);
}

@media (max-width: 768px) {
  .hero-modal-header {
    flex-direction: column;
    text-align: center;
  }
}

.hero-modal-avatar {
  flex-shrink: 0;
}

.hero-modal-avatar img {
  width: 120px;
  height: 120px;
  border-radius: 50%;
  object-fit: cover;
  border: 3px solid var(--primary-color-light);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.hero-modal-basic {
  flex: 1;
}

.hero-modal-name {
  margin: 0 0 12px 0;
  font-size: 24px;
  font-weight: 600;
}

.hero-modal-stats {
  display: flex;
  gap: 16px;
  align-items: center;
  flex-wrap: wrap;
}

.hero-modal-stats .stat-item {
  font-size: 14px;
  color: var(--text-primary);
}

.hero-modal-stats .stat-item:first-child {
  font-size: 18px;
  font-weight: 600;
  color: var(--primary-color);
}

.hero-modal-details {
  margin-bottom: 24px;
}

.hero-modal-equipment .section-title {
  margin: 0 0 16px 0;
  font-size: 16px;
  font-weight: 600;
}

.equipment-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 16px;
}

.equipment-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.equipment-label {
  font-size: 14px;
  color: var(--text-secondary);
}

.equipment-slots {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.equipment-slot {
  width: 20px;
  height: 20px;
  border: 1px solid #d1d5db;
  border-radius: 4px;
  transition: all 0.2s ease;
}

.equipment-slot.red-slot {
  background-color: #ef4444;
  border-color: #ef4444;
  box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.2);
}

/* 鱼珠洗练样式 */
.ModalEquipment {
  display: inline-block;
  width: 18px;
  height: 18px;
  margin-right: 5px;
  border-radius: 2px;
  border: 1px solid rgba(0, 0, 0, 0.1);
}

.modal-footer {
  display: flex;
  justify-content: center;
  gap: 12px;
}

/* 响应式设计 */
@media (max-width: 1024px) {
  .action-section .fight-options {
    flex-direction: column;
    align-items: stretch;
  }

  .heroes-card .heroes-grid {
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  }
}

.main-card {
  padding: 14px;
  box-shadow: none;
  transform: none;
}

.main-card:hover {
  box-shadow: none;
  transform: none;
}

.action-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 12px;
}

.action-section .input-group {
  gap: 8px;
  margin-bottom: 8px;
}

.action-section .input-group .n-button {
  flex: none;
  min-width: 72px;
}

.count-row {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
}

.start-pk {
  margin-top: 0;
}

.source-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.picker-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.picker-toolbar :deep(.n-input) {
  flex: 1;
  min-width: 0;
}

.source-btn {
  height: 36px;
  padding: 0 12px;
  border: 1px solid var(--border-light);
  border-radius: 10px;
  background: var(--bg-primary);
  color: var(--primary-color);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.picker-all {
  flex: none;
  background: var(--bg-secondary);
  color: var(--text-primary);
}

.source-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.picker-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 420px;
  overflow: auto;
}

.picker-row {
  display: grid;
  grid-template-columns: 32px 36px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border-radius: 12px;
  background: var(--bg-secondary);
}

.picker-meta {
  min-width: 0;

  strong,
  span {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  strong {
    color: var(--text-primary);
    font-size: 14px;
  }

  span {
    margin-top: 2px;
    color: var(--text-tertiary);
    font-size: 12px;
  }
}

.picker-empty {
  padding: 28px 0;
  color: var(--text-tertiary);
  text-align: center;
}

.fav-help {
  margin-top: 16px;
  padding: 12px;
  border-radius: 12px;
  background: var(--bg-secondary);
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.5;

  p {
    margin: 0 0 6px;
    color: var(--text-primary);
    font-weight: 600;
  }

  ul {
    margin: 0;
    padding-left: 18px;
  }
}

.fav-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
}

.fav-card {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) auto auto;
  gap: 10px;
  align-items: center;
  padding: 12px;
  border-radius: 14px;
  background: var(--bg-secondary);
}

.fav-meta {
  min-width: 0;

  strong,
  span {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  strong {
    color: var(--text-primary);
    font-size: 15px;
  }

  span {
    margin-top: 2px;
    color: var(--text-tertiary);
    font-size: 12px;
  }
}

.fav-pk,
.fav-del,
.star-btn {
  border: 0;
  background: transparent;
  cursor: pointer;
}

.fav-pk {
  height: 32px;
  padding: 0 12px;
  border-radius: 999px;
  background: var(--primary-color);
  color: #fff;
  font-weight: 700;
}

.fav-pk:disabled {
  opacity: 0.5;
}

.fav-del {
  color: var(--text-tertiary);
  font-size: 13px;
}

.star-btn {
  width: 32px;
  color: var(--text-tertiary);
  font-size: 22px;
  line-height: 1;
}

.star-btn.on {
  color: #f59e0b;
}

.count-chip {
  height: 36px;
  border: 1px solid var(--border-light);
  border-radius: 10px;
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

.count-chip.active {
  border-color: transparent;
  background: var(--primary-color);
  color: #fff;
}

.favorite-row {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
  overflow-x: auto;
}

.favorite-chip {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 10px;
  border: 0;
  border-radius: 999px;
  background: var(--bg-secondary);
  color: var(--text-primary);
  font-size: 13px;
  cursor: pointer;

  i {
    color: var(--text-tertiary);
    font-style: normal;
  }
}

.opponent-line {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--bg-secondary);
}

.battle-row {
  display: grid;
  grid-template-columns: 64px 28px 1fr 1fr;
  gap: 8px;
  align-items: center;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--bg-primary);
  font-size: 13px;
}

.battle-row.win span:nth-child(2) {
  color: #16a34a;
  font-weight: 700;
}

.battle-row.loss span:nth-child(2) {
  color: #dc2626;
  font-weight: 700;
}

.result-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 52vh;
  overflow: auto;
}

.result-card .result-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin-bottom: 10px;
}

.result-summary .summary-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
}

.result-summary .win-count {
  color: #16a34a;
}

.result-summary .loss-count {
  color: #dc2626;
}

.fight-actions {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
}

.empty-hint {
  margin: 8px 0 0;
  color: var(--text-tertiary);
  font-size: 13px;
  text-align: center;
}

.opponent-profile {
  display: flex;
  align-items: center;
  gap: 10px;
}

.opponent-main {
  flex: 1;
  min-width: 0;
}

.opponent-main strong {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--text-primary);
  font-size: 16px;
}

.opponent-main span {
  display: block;
  margin-top: 2px;
  overflow: hidden;
  color: var(--text-secondary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.opponent-power {
  flex: none;
  color: var(--primary-color);
  font-size: 16px;
}

.opponent-stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 12px;
}

.opponent-stats div {
  padding: 8px;
  border-radius: 10px;
  background: var(--bg-primary);
}

.opponent-stats span {
  display: block;
  color: var(--text-tertiary);
  font-size: 12px;
}

.opponent-stats b {
  display: block;
  margin-top: 2px;
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 600;
}

@media (max-width: 768px) {
  .main-card {
    padding: 12px;
    border-radius: 16px;
  }

  .action-section .input-group {
    flex-direction: row;
  }

  .heroes-grid.compact {
    grid-template-columns: 1fr 1fr;
  }

  .hero-card.compact .hero-circle {
    width: 52px;
    height: 52px;
  }

  .result-card .card-title {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }

  .result-card .card-title .result-summary {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }

  .result-summary .summary-item {
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
  }

  .result-card .battle-details {
    gap: 8px;
  }

  .result-card .battle-side {
    min-width: 0;
  }

  .result-card .side-info {
    min-width: 0;
  }

  .result-card .side-name,
  .result-card .side-power,
  .result-card .side-die {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

@media (max-width: 480px) {
  .info-card {
    padding: 12px;
  }

  .heroes-card .heroes-grid {
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    gap: 12px;
  }

  .heroes-card .hero-card {
    padding: 12px;
  }
}
</style>
