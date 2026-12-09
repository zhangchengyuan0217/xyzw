<template>
  <div class="game-player">
    <header class="game-bar">
      <button class="icon-btn" type="button" aria-label="返回" @click="goBack">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m15 18-6-6 6-6" />
        </svg>
      </button>
      <div class="game-title">游戏</div>
      <div class="game-tools">
        <template v-if="gameReady">
          <button
            class="tool-btn"
            :class="{ 'is-on': shidianSpeedEnabled }"
            type="button"
            :aria-pressed="shidianSpeedEnabled"
            :title="`只加快十殿战斗播放，固定 ${SHIDIAN_SPEED_RATE} 倍`"
            @click="toggleShidianSpeed"
          >
            {{ shidianSpeedEnabled ? `十殿 ${SHIDIAN_SPEED_RATE}倍` : "十殿加速" }}
          </button>
          <button
            class="tool-btn"
            :class="{ 'is-on': boardRunning }"
            type="button"
            :aria-pressed="boardRunning"
            title="在蟠桃园战场页自动上第一艘船。船上路后如果船没了，会换下一艘。每月前三个周日 20:00 到 20:30 才会出发。"
            @click="toggleBoard"
          >
            {{ boardLabel }}
          </button>
          <button
            class="capture-btn"
            :class="{ 'is-on': captureRecording }"
            type="button"
            :aria-pressed="captureRecording"
            title="每月前三个周日 20:00 到 20:30 打开记录，进入蟠桃园战场并停留一会儿，再手动点一次上船。这里只记录，不会自动上船。"
            @click="toggleCapture"
          >
            {{ captureRecording ? `记录中 ${capturePending}` : "记录上船" }}
          </button>
          <button class="export-btn" type="button" @click="exportCapture">
            {{ exportLabel }}
          </button>
          <button
            class="sim-btn"
            :class="{ 'is-on': simOpen }"
            type="button"
            aria-label="模拟工具"
            title="模拟工具"
            :aria-pressed="simOpen"
            @click="toggleSim"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72" />
              <path d="m14 7 3 3" />
              <path d="M5 6v4" />
              <path d="M19 14v4" />
              <path d="M10 2v2" />
              <path d="M7 8H3" />
              <path d="M21 16h-4" />
              <path d="M11 3H9" />
            </svg>
            模拟
          </button>
        </template>
      </div>
    </header>

    <div class="iframe-wrapper">
      <iframe
        ref="gameFrame"
        :src="gameSrc"
        class="game-iframe"
        allow="fullscreen; autoplay"
        @load="onFrameLoad"
      />
    </div>

    <button v-if="simReplay" class="replay-stop" type="button" @click="stopSim">关闭回放</button>

    <div v-if="simOpen" class="sim-mask" @click="closeSim">
      <section class="sim-sheet" role="dialog" aria-modal="true" aria-label="模拟工具" @click.stop>
        <header class="sim-head">
          <div class="sim-heading">
            <strong>模拟工具</strong>
            <span>{{ gameReady ? "已连接" : "未连接" }}</span>
          </div>
          <button class="icon-btn close-btn" type="button" aria-label="关闭" @click="closeSim">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </header>

        <div class="sim-tabs">
          <button
            v-for="item in simKinds"
            :key="item.id"
            type="button"
            :class="{ 'is-on': simKind === item.id }"
            @click="selectSimKind(item.id)"
          >
            {{ item.label }}
          </button>
        </div>

        <div class="sim-body">
          <label class="sim-count">
            <span>模拟次数</span>
            <input
              v-model.number="simCount"
              type="number"
              min="1"
              :max="simKind === 'door' ? 10000 : 9999"
              :disabled="simRunning"
              @change="sendSimCount"
            />
          </label>
          <label v-if="simKind === 'nightmare'" class="sim-count">
            <span>十殿序号</span>
            <input
              v-model.number="simLevel"
              type="number"
              min="0"
              :disabled="simRunning"
            />
          </label>

          <h3>{{ sectionTitle }}</h3>
          <div class="sim-actions">
            <button class="sim-start" type="button" :disabled="simRunning" @click="startSim">
              {{ simRunning ? "计算中" : "开始计算" }}
            </button>
            <button v-if="simKind === 'door'" class="sim-replay" type="button" :disabled="simRunning" @click="replaySim">
              战斗回放
            </button>
          </div>
          <button v-if="simRunning && !simReplay" class="sim-stop" type="button" @click="stopSim">
            停止
          </button>

          <div class="sim-rows">
            <div v-for="row in simRows" :key="row.label" class="sim-row" :class="{ 'is-wrap': row.wrap }">
              <span>{{ row.label }}</span>
              <strong>{{ row.value }}</strong>
            </div>
          </div>
          <p v-if="simTip" class="sim-tip">{{ simTip }}</p>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useRouter } from "vue-router";
import {
  injectPeachBoard,
  isPeachBoardReadyMessage,
  isPeachBoardStatusMessage,
  postPeachBoard,
} from "@/utils/peachBoard";
import {
  acceptPeachCaptureEvent,
  downloadPeachCapture,
  injectPeachCapture,
  isPeachCaptureEventMessage,
  isPeachCaptureReadyMessage,
  peachCapturePendingCount,
  postPeachCapture,
  setPeachCaptureRecording,
} from "@/utils/peachBoardCapture";
import {
  injectShidianSpeed,
  isShidianSpeedReadyMessage,
  postShidianSpeed,
  readShidianSpeedEnabled,
  SHIDIAN_SPEED_RATE,
  writeShidianSpeedEnabled,
} from "@/utils/shidianSpeed";
import {
  injectBattleSim,
  isBattleSimMessage,
  postBattleSim,
} from "@/utils/battleSim";

const router = useRouter();
const gameSrc = `${import.meta.env.BASE_URL}game/index.html?v=17`;
const gameFrame = ref(null);
const gameReady = ref(false);
let readyPoll = 0;
const shidianSpeedEnabled = ref(readShidianSpeedEnabled());
const captureRecording = ref(false);
const capturePending = ref(peachCapturePendingCount());
const exportLabel = ref("导出记录");
const boardRunning = ref(false);
const boardLabel = ref("一键上船");
const simKinds = [
  { id: "push", label: "推图" },
  { id: "weird", label: "怪异塔" },
  { id: "deepsea", label: "灯神" },
  { id: "nightmare", label: "十殿" },
  { id: "door", label: "战前试炼" },
];
const simOpen = ref(false);
const simRunning = ref(false);
const simReplay = ref(false);
const simKind = ref("push");
const simCount = ref(100);
const simLevel = ref(0);
const simTip = ref("");
const simStats = ref(emptyStats());

const sectionTitle = computed(() => {
  const current = simKinds.find((item) => item.id === simKind.value);
  return `${current ? current.label : "推图"}模拟`;
});

const simRows = computed(() => {
  const stats = simStats.value;
  if (simKind.value === "nightmare") {
    return [
      { label: "已模拟", value: stats.done },
      { label: "一星", value: stats.p1 },
      { label: "二星", value: stats.p2 },
      { label: "三星", value: stats.p3 },
    ];
  }
  if (simKind.value === "door") {
    return [
      { label: "当前角色", value: stats.level },
      { label: "已模拟", value: stats.done },
      { label: "通过次数", value: stats.wins },
    ];
  }
  if (simKind.value === "push") {
    return [
      { label: "当前关卡", value: stats.levelId },
      { label: "boss名称", value: stats.bossName },
      { label: "已模拟", value: stats.done },
      { label: "胜利", value: stats.wins },
      { label: "通过概率", value: stats.rate },
    ];
  }
  return [
    { label: "当前层数", value: stats.level },
    { label: "已模拟", value: stats.done },
    { label: "胜利", value: stats.wins },
    { label: "通过概率", value: stats.rate },
  ];
});

function emptyStats() {
  return {
    levelId: "-",
    bossName: "-",
    done: "-",
    wins: "-",
    rate: "-",
    level: "-",
    p1: "-",
    p2: "-",
    p3: "-",
  };
}

function goBack() {
  if (window.history.state?.back) router.back();
  else router.push("/admin/dashboard");
}

function sendShidianSpeed(targetWindow = gameFrame.value?.contentWindow) {
  postShidianSpeed(targetWindow, shidianSpeedEnabled.value);
}

function sendCapture(targetWindow = gameFrame.value?.contentWindow) {
  postPeachCapture(targetWindow, captureRecording.value);
}

function sendBoard(targetWindow = gameFrame.value?.contentWindow) {
  postPeachBoard(targetWindow, boardRunning.value);
}

function clampDoorCount() {
  const count = Math.floor(Number(simCount.value));
  simCount.value = count > 0 && count <= 10000 ? count : 10;
}

function sendSimCount(targetWindow = gameFrame.value?.contentWindow) {
  if (simKind.value === "door") clampDoorCount();
  postBattleSim(targetWindow, { act: "setCount", value: simCount.value });
}

function requestSimInfo(targetWindow = gameFrame.value?.contentWindow) {
  postBattleSim(targetWindow, { act: "getInfo", kind: simKind.value });
}

function syncGameReady() {
  const frameWindow = gameFrame.value?.contentWindow;
  if (!frameWindow) return;
  try {
    if (frameWindow.__battleSimReady) gameReady.value = true;
  } catch {
    /* 跨域时读不到标记，改等 GAME_READY 消息。 */
  }
}

function onFrameLoad() {
  const frameWindow = gameFrame.value?.contentWindow;
  injectShidianSpeed(frameWindow, () => sendShidianSpeed(frameWindow));
  injectPeachCapture(frameWindow, () => sendCapture(frameWindow));
  injectPeachBoard(frameWindow, () => sendBoard(frameWindow));
  injectBattleSim(frameWindow, () => {
    sendSimCount(frameWindow);
    if (simOpen.value) requestSimInfo(frameWindow);
  });
  syncGameReady();
}

function toggleCapture() {
  captureRecording.value = !captureRecording.value;
  setPeachCaptureRecording(captureRecording.value);
  exportLabel.value = captureRecording.value ? "导出记录" : exportLabel.value;
  sendCapture();
}

function toggleBoard() {
  boardRunning.value = !boardRunning.value;
  if (!boardRunning.value) boardLabel.value = "一键上船";
  sendBoard();
}

function toggleSim() {
  simOpen.value = !simOpen.value;
  if (simOpen.value) requestSimInfo();
}

function closeSim() {
  simOpen.value = false;
}

function selectSimKind(kind) {
  simKind.value = kind;
  simTip.value = "";
  simStats.value = emptyStats();
  if (kind === "door" && !(simCount.value > 0 && simCount.value <= 10000)) simCount.value = 10;
  sendSimCount();
  requestSimInfo();
}

function startSim() {
  simTip.value = "";
  simReplay.value = false;
  simRunning.value = true;
  sendSimCount();
  postBattleSim(gameFrame.value?.contentWindow, {
    act: "start",
    kind: simKind.value,
    level: simLevel.value,
  });
}

function replaySim() {
  simTip.value = "";
  simReplay.value = true;
  simRunning.value = true;
  postBattleSim(gameFrame.value?.contentWindow, {
    act: "replay",
    kind: simKind.value,
    level: simLevel.value,
  });
}

function stopSim() {
  postBattleSim(gameFrame.value?.contentWindow, { act: "stop" });
}

function applySimInfo(data) {
  simStats.value = {
    ...emptyStats(),
    levelId: data.levelId || "-",
    bossName: data.bossName || "-",
    level: data.level || "-",
  };
}

function applySimProgress(data) {
  const done = data.done == null ? "-" : `${data.done} 次`;
  simStats.value = {
    ...simStats.value,
    levelId: data.levelId || simStats.value.levelId,
    bossName: data.bossName || simStats.value.bossName,
    level: data.level || simStats.value.level,
    done,
    wins: data.wins == null ? simStats.value.wins : String(data.wins),
    rate: data.rate || simStats.value.rate,
    p1: data.p1 || simStats.value.p1,
    p2: data.p2 || simStats.value.p2,
    p3: data.p3 || simStats.value.p3,
  };
}

function exportCapture() {
  const result = downloadPeachCapture();
  capturePending.value = peachCapturePendingCount();
  exportLabel.value = result.ok ? `已导出 ${result.events} 条` : "无记录";
}

function toggleShidianSpeed() {
  shidianSpeedEnabled.value = !shidianSpeedEnabled.value;
  writeShidianSpeedEnabled(shidianSpeedEnabled.value);
  sendShidianSpeed();
}

function handleFrameMessage(event) {
  if (event.origin !== window.location.origin) return;
  if (event.source !== gameFrame.value?.contentWindow) return;
  if (isShidianSpeedReadyMessage(event.data)) sendShidianSpeed(event.source);
  if (isPeachCaptureReadyMessage(event.data)) sendCapture(event.source);
  if (isPeachBoardReadyMessage(event.data)) sendBoard(event.source);
  if (isPeachBoardStatusMessage(event.data)) {
    boardLabel.value = event.data.text;
    boardRunning.value = !!event.data.running;
  }
  if (isBattleSimMessage(event.data)) {
    const { type, data } = event.data;
    if (type === "GAME_READY") gameReady.value = true;
    if (type === "READY" && simOpen.value) requestSimInfo(event.source);
    if (type === "SCENE" && data?.open) simOpen.value = false;
    if (type === "RUNNING") {
      simRunning.value = !!data?.running;
      if (!data?.running && simReplay.value) {
        simReplay.value = false;
        simOpen.value = true;
      }
    }
    if (type === "PROGRESS") applySimProgress(data || {});
    if (type === "INFO") applySimInfo(data || {});
    if (type === "TIP") simTip.value = typeof data === "string" ? data : "";
    if (type === "INFO" && data?.error) simTip.value = data.error;
  }
  if (!isPeachCaptureEventMessage(event.data)) return;
  capturePending.value = acceptPeachCaptureEvent(event.data.event);
}

onMounted(() => {
  window.addEventListener("message", handleFrameMessage);
  readyPoll = window.setInterval(syncGameReady, 500);
});
onUnmounted(() => {
  window.removeEventListener("message", handleFrameMessage);
  window.clearInterval(readyPoll);
});
</script>

<style scoped>
.game-player {
  position: fixed;
  inset: 0;
  z-index: 1;
  display: flex;
  flex-direction: column;
  background: #09111f;
  color: #f7f9ff;
}

.game-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 46px;
  margin: 8px 10px 6px;
  padding: 4px 6px;
  border-radius: 12px;
  background: rgba(18, 29, 47, 0.9);
}

.game-title {
  flex: 1;
  min-width: 0;
  text-align: center;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.25;
}

.game-tools {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 6px;
  max-width: 72%;
  min-width: 38px;
  min-height: 38px;
}

.icon-btn,
.tool-btn,
.sim-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 10px;
  background: rgba(20, 31, 50, 0.94);
  color: #9aabc4;
  cursor: pointer;
}

.icon-btn {
  width: 38px;
  height: 38px;
}

.icon-btn svg,
.sim-btn svg,
.close-btn svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.tool-btn,
.sim-btn {
  height: 34px;
  padding: 0 10px;
  font-size: 13px;
  font-weight: 600;
}

.sim-btn {
  gap: 4px;
  color: #ffb357;
}

.sim-btn svg {
  width: 16px;
  height: 16px;
}

.tool-btn.is-on,
.sim-btn.is-on {
  color: #ffb357;
  box-shadow: inset 0 0 0 1px rgba(255, 179, 87, 0.45);
}

.iframe-wrapper {
  position: relative;
  min-height: 0;
  flex: 1;
}

.game-iframe {
  width: 100%;
  height: 100%;
  border: none;
  display: block;
  background: #000;
}

.capture-btn,
.export-btn {
  display: none;
}

.sim-mask {
  position: fixed;
  inset: 0;
  z-index: 300;
  background: rgba(0, 0, 0, 0.55);
}

.sim-sheet {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  height: 88dvh;
  border-radius: 16px 16px 0 0;
  background: #09111f;
  color: #f7f9ff;
}

.sim-head,
.sim-tabs {
  border-bottom: 1px solid rgba(147, 170, 212, 0.16);
}

.sim-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
}

.sim-heading {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sim-heading strong {
  font-size: 16px;
}

.sim-heading span {
  font-size: 11px;
  color: #ffb357;
}

.close-btn {
  width: 32px;
  height: 32px;
}

.sim-tabs {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding: 10px 12px;
}

.sim-tabs button {
  flex: 0 0 auto;
  border: 1px solid rgba(147, 170, 212, 0.16);
  border-radius: 10px;
  background: rgba(20, 31, 50, 0.94);
  color: #f7f9ff;
  padding: 7px 14px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.sim-tabs button.is-on {
  border-color: #ffb357;
  background: rgba(255, 179, 87, 0.16);
  color: #ffb357;
}

.sim-body {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  padding: 14px;
}

.sim-count {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}

.sim-count span {
  flex: 0 0 auto;
  font-size: 13px;
  color: #9aabc4;
}

.sim-count input {
  width: 120px;
  border: 1px solid rgba(147, 170, 212, 0.28);
  border-radius: 8px;
  background: transparent;
  color: #f7f9ff;
  padding: 7px 10px;
  font-size: 14px;
}

.sim-body h3 {
  margin: 0 0 12px;
  font-size: 13px;
}

.sim-actions {
  display: flex;
  gap: 8px;
}

.sim-start,
.sim-replay,
.sim-stop {
  border: 0;
  border-radius: 8px;
  padding: 10px 16px;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.sim-actions .sim-start,
.sim-actions .sim-replay {
  flex: 1;
}

.sim-stop {
  width: 100%;
}

.sim-start {
  background: #ffb357;
  color: #2a1b0a;
}

.sim-replay {
  background: rgba(20, 31, 50, 0.94);
  color: #f7f9ff;
}

.sim-start:disabled,
.sim-replay:disabled {
  opacity: 0.7;
  cursor: default;
}

.replay-stop {
  position: fixed;
  top: 64px;
  right: 16px;
  z-index: 280;
  border: 0;
  border-radius: 8px;
  background: rgba(9, 17, 31, 0.92);
  color: #f7f9ff;
  padding: 8px 12px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.sim-stop {
  margin-top: 8px;
  background: rgba(20, 31, 50, 0.94);
  color: #f7f9ff;
}

.sim-rows {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
}

.sim-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border-radius: 8px;
  background: rgba(20, 31, 50, 0.94);
  padding: 7px 10px;
}

.sim-row span {
  flex: 0 0 auto;
  font-size: 12px;
  color: #9aabc4;
}

.sim-row strong {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  text-align: right;
  font-size: 13px;
  font-weight: 600;
}

.sim-row.is-wrap {
  align-items: flex-start;
}

.sim-row.is-wrap strong {
  overflow: visible;
  white-space: normal;
  word-break: break-all;
}

.sim-tip {
  margin: 10px 0 0;
  color: #fca5a5;
  font-size: 12px;
}
</style>
