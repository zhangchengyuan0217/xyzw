import {
  LEGION_TECH_MAX_LEVEL,
  LEGION_TECH_NAME,
  LEGION_TECH_RESET_TYPE_MAP,
  LEGION_TECH_TYPE_MAP,
  PearlMap,
} from "@/utils/HeroList.js";
import { liveDeployedHeroes, liveHeroRecord } from "./liveLineup.js";
import {
  findQuenchDonor,
  planFormationMoves,
  planQuenchFlips,
  quenchKey,
} from "./quenchSync.js";

const COMMAND_DELAY = 500;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const storageKeyFor = (roleId) => `cloud_lineups_${roleId}`;

export const loadCloudLineups = (roleId) => {
  if (!roleId) return [];
  try {
    const raw = localStorage.getItem(storageKeyFor(roleId));
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

export const saveCloudLineups = (roleId, lineups) => {
  if (!roleId) return;
  localStorage.setItem(storageKeyFor(roleId), JSON.stringify(lineups));
};

const teamNode = (preset, teamId) => {
  const root =
    preset?.presetTeamInfo?.presetTeamInfo || preset?.presetTeamInfo || {};
  return root[teamId] || root[String(teamId)] || {};
};

export const buildCloudLineup = ({ role, preset, name }) => {
  const useTeamId = Number(
    preset?.presetTeamInfo?.useTeamId ?? preset?.useTeamId ?? 1,
  );
  const pearlMap = role?.pearlMap || {};
  const fishByArtifact = {};
  for (const [fishId, book] of Object.entries(role?.artifactBooks || {})) {
    if (book?.artifactId && book.artifactId !== -1) {
      fishByArtifact[book.artifactId] = Number(fishId);
    }
  }

  const heroes = liveDeployedHeroes(role)
    .map((deployed) =>
      liveHeroRecord({
        role,
        deployed,
        pearlMap,
        fishByArtifact,
        pearlNames: PearlMap,
      }),
    )
    .sort((a, b) => a.slot - b.slot);

  return {
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
    name,
    roleId: String(role?.roleId || role?.id || ""),
    // 保存来源槽。同步时只改这一槽，不改其他槽。
    teamId: useTeamId || 1,
    savedAt: Date.now(),
    // 预设槽上的武器是上次写入时的快照，当前武器在角色身上。
    weaponId: Number(role?.lordWeaponId || role?.weaponId || 0) || null,
    petId: Number(role?.pet?.petId || role?.showPet?.petId || 0) || null,
    petUId: role?.pet?.petUId || role?.pet?.petUid || null,
    legionResearch: { ...(role?.legionResearch || {}) },
    heroes,
  };
};

export const lineupSlots = (heroes = []) => {
  const bySlot = new Map(heroes.map((hero) => [Number(hero.slot), hero]));
  const zeroBased = heroes.length === 0 || heroes.some((hero) => hero.slot === 0);
  const order = zeroBased ? [4, 3, 2, 1, 0] : [5, 4, 3, 2, 1];
  const labels = zeroBased
    ? { 0: "前1", 1: "前2", 2: "后1", 3: "后2", 4: "后3" }
    : { 1: "前1", 2: "前2", 3: "后1", 4: "后2", 5: "后3" };
  return order.map((slot) => ({
    slot,
    label: labels[slot] || `位${slot}`,
    hero: bySlot.get(slot) || null,
  }));
};

const createReporter = (onProgress) => {
  let completed = 0;
  let total = 6;
  const publish = (label) => {
    if (completed + 1 >= total) total = completed + 2;
    onProgress?.({
      label,
      percent: Math.min(99, Math.round((completed / total) * 100)),
    });
  };
  return {
    async run(label, task) {
      publish(label);
      const result = await task();
      completed += 1;
      publish(label);
      return result;
    },
    done(label) {
      onProgress?.({ label, percent: 100 });
    },
  };
};

const sendCmd = async (
  tokenStore,
  tokenId,
  cmd,
  params,
  errors,
  label,
  waitMs = COMMAND_DELAY,
) => {
  try {
    const result = await tokenStore.sendMessageWithPromise(
      tokenId,
      cmd,
      params || {},
      12000,
    );
    if (waitMs > 0) await delay(waitMs);
    return result;
  } catch (error) {
    errors.push(`${label}：${error?.message || "失败"}`);
    if (waitMs > 0) await delay(waitMs);
    return null;
  }
};

const sendCmdRequired = async (tokenStore, tokenId, cmd, params, label) => {
  try {
    const result = await tokenStore.sendMessageWithPromise(
      tokenId,
      cmd,
      params || {},
      12000,
    );
    await delay(COMMAND_DELAY);
    return result;
  } catch (error) {
    throw new Error(`${label}：${error?.message || "失败"}`);
  }
};

const activeTeamIdOf = (preset) =>
  Number(preset?.presetTeamInfo?.useTeamId ?? preset?.useTeamId ?? 0);

// 上下阵只作用于当前正在使用的槽。先切到保存时的槽，改完再切回去。
const activateLineupSlot = async (tokenStore, tokenId, lineup) => {
  const preset = await sendCmdRequired(
    tokenStore,
    tokenId,
    "presetteam_getinfo",
    {},
    "读取阵容",
  );
  const currentTeamId = activeTeamIdOf(preset) || 1;
  const targetTeamId = Number(lineup.teamId);
  if (!Number.isInteger(targetTeamId) || targetTeamId <= 0) {
    throw new Error("这份阵容没有记录阵容槽，已停止同步");
  }
  if (currentTeamId === targetTeamId) return null;
  await sendCmdRequired(
    tokenStore,
    tokenId,
    "presetteam_saveteam",
    { teamId: targetTeamId },
    `切换到阵容${targetTeamId}`,
  );
  return currentTeamId;
};

const readRole = async (tokenStore, tokenId, errors) => {
  const roleInfo = await sendCmd(
    tokenStore,
    tokenId,
    "role_getroleinfo",
    {},
    errors,
    "读取角色",
  );
  const role = roleInfo?.role || roleInfo || {};
  return {
    ...role,
    battleTeam: role.battleTeam || roleInfo?.battleTeam || null,
    artifactBooks: role.artifactBooks || roleInfo?.artifactBooks || {},
    heroes: role.heroes || roleInfo?.heroes || {},
  };
};

const readTeam = async (tokenStore, tokenId, errors, teamId) => {
  const preset = await sendCmd(
    tokenStore,
    tokenId,
    "presetteam_getinfo",
    {},
    errors,
    "读取阵容",
  );
  const useTeamId = Number(
    preset?.presetTeamInfo?.useTeamId ?? preset?.useTeamId ?? teamId ?? 1,
  );
  const team = teamNode(preset, useTeamId);
  return { useTeamId, teamInfo: team?.teamInfo || {}, weaponId: team?.weapon?.weaponId ?? null };
};

const deployedHeroes = (role) =>
  liveDeployedHeroes(role).map((hero) => ({
    slot: hero.slot,
    heroId: hero.heroId,
  }));

const syncFormation = async (tokenStore, tokenId, lineup, errors, progress) => {
  const targetHeroes = [...(lineup.heroes || [])];
  let role = await readRole(tokenStore, tokenId, errors);
  let deployed = deployedHeroes(role);

  const refresh = async () => {
    role = await readRole(tokenStore, tokenId, errors);
    deployed = deployedHeroes(role);
  };

  const failedSlots = new Set();
  for (let guard = 0; guard < 8; guard += 1) {
    const pending = planFormationMoves(deployed, targetHeroes).bench.filter(
      (slot) => !failedSlots.has(slot),
    );
    if (!pending.length) break;
    const slot = Math.max(...pending);
    const result = await progress.run(`下阵站位 ${slot}`, () =>
      sendCmd(
        tokenStore,
        tokenId,
        "hero_gobackbattle",
        { slot },
        errors,
        "下阵",
      ),
    );
    if (!result) failedSlots.add(slot);
    await refresh();
  }

  for (const target of planFormationMoves(deployed, targetHeroes).deploy) {
    await progress.run(`上阵到站位 ${target.slot}`, () =>
      sendCmd(
        tokenStore,
        tokenId,
        "hero_gointobattle",
        { heroId: target.heroId, slot: target.slot },
        errors,
        "上阵",
      ),
    );
    await refresh();
  }
};

const heroById = (heroes, heroId) =>
  heroes?.[String(heroId)] || heroes?.[heroId] || {};

const holdsQuench = (hero, savedKey) => {
  if (!savedKey) return true;
  const front = quenchKey(
    Object.fromEntries(
      Object.entries(hero?.equipment || {}).map(([partId, part]) => [
        partId,
        part?.quenches || {},
      ]),
    ),
  );
  if (front === savedKey) return true;
  const back = quenchKey(
    Object.fromEntries(
      Object.entries(hero?.equipment || {}).map(([partId, part]) => [
        partId,
        part?.quenches2 || {},
      ]),
    ),
  );
  return back === savedKey;
};

const exchangeQuench = (tokenStore, tokenId, donorId, targetHeroId, errors) =>
  sendCmd(
    tokenStore,
    tokenId,
    "equipment_exchange",
    { heroId: donorId, targetHeroId },
    errors,
    "交换淬炼",
  );

const syncQuench = async (tokenStore, tokenId, lineup, errors, progress) => {
  let role = await readRole(tokenStore, tokenId, errors);
  let heroes = role.heroes || {};
  for (const target of lineup.heroes || []) {
    const savedKey = quenchKey(target.quenches || {});
    const targetHeroId = Number(target.heroId);
    if (!savedKey || !targetHeroId) continue;
    const donorId = findQuenchDonor(target, heroes);
    if (!donorId) continue;
    const moved = await progress.run("交回淬炼", () =>
      exchangeQuench(tokenStore, tokenId, donorId, targetHeroId, errors),
    );
    if (!moved) continue;
    role = await readRole(tokenStore, tokenId, errors);
    heroes = role.heroes || {};
    if (holdsQuench(heroById(heroes, targetHeroId), savedKey)) continue;
    await exchangeQuench(tokenStore, tokenId, donorId, targetHeroId, errors);
    role = await readRole(tokenStore, tokenId, errors);
    heroes = role.heroes || {};
    errors.push(`武将${targetHeroId}的淬炼交换后对不上，已换回`);
  }

  role = await readRole(tokenStore, tokenId, errors);
  heroes = role.heroes || {};
  for (const target of lineup.heroes || []) {
    const parts = planQuenchFlips(target.quenches, heroById(heroes, target.heroId));
    for (const part of parts) {
      const flipped = await progress.run(`翻回淬炼 ${part}`, () =>
        sendCmd(
          tokenStore,
          tokenId,
          "equipment_changequench",
          { heroId: Number(target.heroId), part },
          errors,
          "翻回淬炼",
        ),
      );
      if (!flipped) continue;
      role = await readRole(tokenStore, tokenId, errors);
      heroes = role.heroes || {};
    }
  }
};

const syncLevels = async (tokenStore, tokenId, lineup, errors, progress) => {
  const role = await readRole(tokenStore, tokenId, errors);
  const heroes = role.heroes || {};
  const levelMap = new Map();
  for (const target of lineup.heroes || []) {
    const targetLevel = Number(target.level || 0);
    if (targetLevel <= 0) continue;
    const owned = heroes[String(target.heroId)] || {};
    if (Number(owned.level || 0) === targetLevel) continue;
    levelMap.set(Number(target.heroId), targetLevel);
  }
  if (levelMap.size === 0) return;
  await progress.run(`调整 ${levelMap.size} 名武将等级`, () =>
    sendCmd(
      tokenStore,
      tokenId,
      "hero_batchsetlevel",
      { levelMap },
      errors,
      "调整武将等级",
    ),
  );
};

const syncFishAndPearls = async (tokenStore, tokenId, lineup, errors, progress) => {
  const role = await readRole(tokenStore, tokenId, errors);
  const heroes = role.heroes || {};
  const pearlMap = role.pearlMap || {};
  const fishToArtifact = {};
  for (const [fishId, book] of Object.entries(role.artifactBooks || {})) {
    if (book?.artifactId && book.artifactId !== -1) {
      fishToArtifact[Number(fishId)] = book.artifactId;
    }
  }
  const artifactToHero = {};
  for (const [heroId, hero] of Object.entries(heroes)) {
    if (hero?.artifactId && hero.artifactId !== -1) {
      artifactToHero[hero.artifactId] = Number(heroId);
    }
  }

  for (const target of lineup.heroes || []) {
    if (!target.fishId && !target.pearlId) continue;
    let artifactId = target.fishId ? fishToArtifact[target.fishId] : null;
    if (!artifactId && target.pearlId) {
      const pearl = pearlMap[target.pearlId] || pearlMap[String(target.pearlId)];
      if (pearl?.artifactId && pearl.artifactId !== -1) artifactId = pearl.artifactId;
    }
    if (!artifactId) continue;
    const holderId = artifactToHero[artifactId];
    if (holderId === target.heroId) continue;
    await progress.run(`同步鱼灵`, async () => {
      if (holderId) {
        await sendCmd(
          tokenStore,
          tokenId,
          "artifact_unload",
          { heroId: holderId },
          errors,
          "卸下鱼灵",
        );
      }
      await sendCmd(
        tokenStore,
        tokenId,
        "artifact_load",
        {
          heroId: target.heroId,
          itemId: artifactId,
          pearlId: target.pearlId || 0,
        },
        errors,
        "装备鱼灵",
      );
    });
  }

  const latest = await readRole(tokenStore, tokenId, errors);
  const latestPearls = latest.pearlMap || {};
  const handled = new Set();
  for (const target of lineup.heroes || []) {
    if (!target.pearlId || handled.has(target.pearlId)) continue;
    const currentSkill = latestPearls[target.pearlId]?.skillId || latestPearls[String(target.pearlId)]?.skillId || null;
    if (!target.skillId) {
      if (currentSkill) {
        await progress.run(`卸下鱼珠技能`, () =>
          sendCmd(
            tokenStore,
            tokenId,
            "pearl_unloadskill",
            { pearlId: target.pearlId },
            errors,
            "卸下鱼珠",
          ),
        );
      }
      handled.add(target.pearlId);
      continue;
    }
    if (currentSkill === target.skillId) {
      handled.add(target.pearlId);
      continue;
    }
    const holderPearlId = Object.keys(latestPearls).find((pearlId) => {
      if (Number(pearlId) === Number(target.pearlId)) return false;
      return latestPearls[pearlId]?.skillId === target.skillId;
    });
    await progress.run(`切换鱼珠 ${target.skillName || ""}`.trim(), () =>
      holderPearlId
        ? sendCmd(
            tokenStore,
            tokenId,
            "pearl_exchangeskill",
            { pearlId1: target.pearlId, pearlId2: Number(holderPearlId) },
            errors,
            "交换鱼珠",
          )
        : sendCmd(
            tokenStore,
            tokenId,
            "pearl_replaceskill",
            { pearlId: target.pearlId, skillId: target.skillId },
            errors,
            "替换鱼珠",
          ),
    );
    handled.add(target.pearlId);
    if (holderPearlId) handled.add(Number(holderPearlId));
  }
};

const findOwnedPet = (role, petId) => {
  const bags = [role?.petList, role?.pets, role?.petMap, role?.petBag, role?.petStore];
  for (const bag of bags) {
    if (!bag) continue;
    const items = Array.isArray(bag) ? bag : Object.values(bag);
    const matched = items.find((item) => Number(item?.petId || item?.id) === Number(petId));
    if (matched) return matched;
  }
  if (Number(role?.pet?.petId) === Number(petId)) return role.pet;
  return null;
};

const syncPet = async (tokenStore, tokenId, lineup, errors, progress) => {
  if (!lineup.petId) return;
  const payload = await sendCmd(tokenStore, tokenId, "role_getroleinfo", {}, errors, "读取宠物");
  const role = payload?.role || payload || {};
  const currentPetId = Number(role.pet?.petId || payload?.showPet?.petId || 0);
  if (currentPetId === Number(lineup.petId)) return;
  const owned = findOwnedPet(role, lineup.petId);
  const petUId = owned?.petUId || owned?.petUid || lineup.petUId || "";
  await progress.run("切换宠物", () =>
    sendCmd(
      tokenStore,
      tokenId,
      "pet_use",
      { petId: Number(lineup.petId), petUId },
      errors,
      "切换宠物",
    ),
  );
};

const syncWeapon = async (tokenStore, tokenId, lineup, errors, progress) => {
  if (lineup.weaponId === undefined || lineup.weaponId === null) return;
  const current = await readTeam(tokenStore, tokenId, errors);
  if (current.weaponId === lineup.weaponId) return;
  await progress.run("切换武器", () =>
    sendCmd(
      tokenStore,
      tokenId,
      "lordweapon_changedefaultweapon",
      { weaponId: lineup.weaponId },
      errors,
      "切换武器",
    ),
  );
};

const resetTypeForTech = (techId) => {
  for (const [type, ids] of Object.entries(LEGION_TECH_RESET_TYPE_MAP)) {
    if (ids.includes(Number(techId))) return Number(type);
  }
  return null;
};

const syncResearch = async (tokenStore, tokenId, lineup, errors, progress) => {
  const targetResearch = lineup.legionResearch || {};
  if (Object.keys(targetResearch).length === 0) return;
  const role = await readRole(tokenStore, tokenId, errors);
  const currentResearch = { ...(role.legionResearch || {}) };
  const resetTypes = new Set();

  for (const ids of Object.values(LEGION_TECH_RESET_TYPE_MAP)) {
    const overTarget = ids.some((techId) => {
      const currentLevel = Number(currentResearch[techId] || 0);
      const targetLevel = Number(targetResearch[techId] || 0);
      return currentLevel > targetLevel;
    });
    if (!overTarget) continue;
    const resetType = resetTypeForTech(ids[0]);
    if (resetType) resetTypes.add(resetType);
  }

  for (const type of [...resetTypes].sort((a, b) => a - b)) {
    const result = await progress.run(`重置科技类型 ${type}`, () =>
      sendCmd(
        tokenStore,
        tokenId,
        "legion_resetresearch",
        { advanced: false, type },
        errors,
        "重置科技",
        0,
      ),
    );
    if (!result) continue;
    for (const techId of LEGION_TECH_RESET_TYPE_MAP[type] || []) {
      currentResearch[techId] = 0;
    }
  }

  for (const type of [1, 2, 3, 4, 5, 6]) {
    for (const techId of LEGION_TECH_TYPE_MAP[type] || []) {
      const targetLevel = Number(targetResearch[techId] || 0);
      const currentLevel = Number(currentResearch[techId] || 0);
      if (targetLevel <= currentLevel) continue;
      const techName = LEGION_TECH_NAME[techId] || `科技${techId}`;
      const maxLevel = LEGION_TECH_MAX_LEVEL[techId];
      await progress.run(`${techName} ${currentLevel}→${targetLevel}`, async () => {
        if (targetLevel >= maxLevel) {
          await sendCmd(
            tokenStore,
            tokenId,
            "legion_research",
            { isMax: true, researchId: techId },
            errors,
            techName,
            0,
          );
          return;
        }
        for (let level = currentLevel; level < targetLevel; level += 1) {
          const result = await sendCmd(
            tokenStore,
            tokenId,
            "legion_research",
            { isMax: false, researchId: techId },
            errors,
            techName,
            0,
          );
          if (!result) break;
        }
      });
    }
  }
};

export const applyCloudLineup = async (tokenStore, tokenId, lineup, onProgress) => {
  const errors = [];
  const progress = createReporter(onProgress);
  let restoreTeamId = null;
  let failure = null;
  try {
    await progress.run(`切换到第${lineup.teamId || "?"}阵容`, async () => {
      restoreTeamId = await activateLineupSlot(tokenStore, tokenId, lineup);
      if (!restoreTeamId) return;
      const confirmed = await sendCmdRequired(
        tokenStore,
        tokenId,
        "presetteam_getinfo",
        {},
        "确认阵容槽",
      );
      const activeTeamId = activeTeamIdOf(confirmed);
      if (activeTeamId !== Number(lineup.teamId)) {
        throw new Error(
          `当前仍是阵容${activeTeamId || "未知"}，没有切到阵容${lineup.teamId}`,
        );
      }
    });
    await syncWeapon(tokenStore, tokenId, lineup, errors, progress);
    await syncPet(tokenStore, tokenId, lineup, errors, progress);
    await syncResearch(tokenStore, tokenId, lineup, errors, progress);
    await syncFormation(tokenStore, tokenId, lineup, errors, progress);
    await syncLevels(tokenStore, tokenId, lineup, errors, progress);
    await syncQuench(tokenStore, tokenId, lineup, errors, progress);
    await syncFishAndPearls(tokenStore, tokenId, lineup, errors, progress);
  } catch (error) {
    failure = error;
  } finally {
    if (restoreTeamId) {
      try {
        await sendCmdRequired(
          tokenStore,
          tokenId,
          "presetteam_saveteam",
          { teamId: restoreTeamId },
          `切回阵容${restoreTeamId}`,
        );
      } catch (error) {
        const restoreError = error?.message || `切回阵容${restoreTeamId}失败`;
        if (failure) {
          failure = new Error(`${failure.message}；${restoreError}`);
        } else {
          errors.push(restoreError);
        }
      }
    }
  }
  if (failure) throw failure;
  progress.done(errors.length ? "同步结束，有部分步骤失败" : "同步完成");
  return errors;
};
