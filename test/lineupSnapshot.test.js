import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createLineupStore } from "../src/server/lineupStore.js";
import { applyCloudLineup, buildCloudLineup } from "../src/utils/lineup/cloudLineup.js";

test("saving a preset slot keeps that slot's heroes, equipment, weapon and research", () => {
  const preset = {
    presetTeamInfo: {
      useTeamId: 1,
      presetTeamInfo: {
        1: {
          teamName: "当前",
          teamInfo: { 0: { heroId: 101 } },
          weapon: { weaponId: 9 },
        },
        3: {
          teamName: "俱乐部boss",
          teamInfo: { 0: { heroId: 107 }, 1: { heroId: 104 } },
          weapon: { weaponId: 2 },
        },
      },
    },
  };
  const role = {
    roleId: 55,
    lordWeaponId: 9,
    pet: { petId: 101, petUId: "pet-1" },
    enchantMap: { 3: 2 },
    legionResearch: { 101: 10 },
    pearlMap: { 8: { skillId: 3, artifactId: 4 } },
    artifactBooks: { 12: { artifactId: 4 } },
    battleTeam: { 0: 101 },
    heroes: {
      101: { level: 10, speed: 1, equipment: {} },
      107: {
        level: 6000,
        speed: 100,
        artifactId: 4,
        pearlId: 8,
        equipment: { 1: { quenches: { 1: { colorId: 6, attrId: 11, attrNum: 1 } } } },
      },
      104: { level: 5000, speed: 90, equipment: {} },
    },
  };

  const saved = buildCloudLineup({
    role,
    preset,
    name: "俱乐部boss",
    teamId: 3,
  });

  assert.equal(saved.useTeamId, 3);
  assert.deepEqual(
    saved.heroes.map((hero) => hero.heroId),
    [107, 104],
  );
  assert.equal(saved.heroes[0].redQuench, 1);
  assert.equal(saved.heroes[0].skillId, 3);
  assert.equal(saved.weaponId, 2);
  assert.equal(saved.petId, 101);
  assert.equal(saved.enchantMap[3], 2);
  assert.equal(saved.legionResearch[101], 10);
  assert.equal(saved.teamInfo[0].equipment[1].quenches[1].attrId, 11);
});

test("crystal exchange is sent before quench matching", async () => {
  const calls = [];
  const state = {
    presetTeamInfo: {
      useTeamId: 1,
      presetTeamInfo: {
        1: { teamInfo: { 0: { heroId: 1 } }, weapon: { weaponId: 1 } },
      },
    },
    role: {
      battleTeam: { 0: 1 },
      heroes: {
        1: { level: 100, attachmentUid: 4, equipment: {} },
        2: {
          level: 100,
          attachmentUid: 8,
          equipment: {
            1: { quenches: { 1: { colorId: 6, attrId: 11, attrNum: 1 } } },
          },
        },
      },
      artifactBooks: {},
      pearlMap: {},
      legionResearch: {},
    },
  };
  const swap = (left, right, field) => {
    const heroes = state.role.heroes;
    const first = heroes[left];
    const second = heroes[right];
    [first[field], second[field]] = [second[field], first[field]];
  };
  const tokenStore = {
    async sendMessageWithPromise(_tokenId, cmd, params = {}) {
      calls.push(cmd);
      if (cmd === "hero_exchange") swap(params.heroId, params.targetHeroId, "attachmentUid");
      if (cmd === "equipment_exchange") swap(params.heroId, params.targetHeroId, "equipment");
      if (cmd === "presetteam_getinfo") return { presetTeamInfo: state.presetTeamInfo };
      return { role: state.role };
    },
  };
  const lineup = {
    name: "测试",
    useTeamId: 1,
    teamId: 1,
    weaponId: null,
    petId: null,
    legionResearch: {},
    heroes: [
      {
        heroId: 1,
        slot: 0,
        level: 100,
        attachmentUid: 8,
        redQuench: 1,
        orangeQuench: 0,
        quenches: {
          1: [{ slot: 1, colorId: 6, attrId: 11, attrNum: 1 }],
        },
      },
    ],
  };
  const steps = [];
  await applyCloudLineup(tokenStore, "token", lineup, (progress) => {
    steps.push(progress.detail);
  });

  const crystalAt = calls.indexOf("hero_exchange");
  const quenchAt = calls.indexOf("equipment_exchange");
  assert.ok(crystalAt >= 0, "expected a crystal exchange");
  assert.ok(quenchAt >= 0, "expected a quench exchange");
  assert.ok(crystalAt < quenchAt);
  assert.equal(steps.at(-1), "全部步骤已完成，阵容校验通过");
});

test("the lineup file keeps records and moves a damaged file aside", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "lineup-store-"));
  const filePath = path.join(directory, "cloud-lineups.json");
  const store = createLineupStore(filePath);
  const created = store.create({ roleId: "role-a", teamName: "俱乐部boss", useTeamId: 3, heroes: [{ heroId: 1 }] });
  assert.equal(created.id, 1);
  assert.equal(store.list("role-a")[0].teamName, "俱乐部boss");
  assert.equal(store.update(1, { teamName: "十殿" }).teamName, "十殿");
  assert.equal(store.list("role-b").length, 0);

  for (let index = 0; index < 49; index += 1) {
    store.create({ roleId: "role-a", teamName: `阵容${index}`, useTeamId: 1 });
  }
  assert.throws(() => store.create({ roleId: "role-a", teamName: "超限", useTeamId: 1 }), /50/);

  fs.writeFileSync(filePath, "{not json");
  const recovered = createLineupStore(filePath);
  assert.deepEqual(recovered.list("role-a"), []);
  const backups = fs.readdirSync(directory).filter((name) => name.endsWith(".broken"));
  assert.equal(backups.length, 1);
  assert.equal(store.remove(1), false);
});
