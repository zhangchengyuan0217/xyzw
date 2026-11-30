import assert from "node:assert/strict";
import { test } from "node:test";
import {
  liveDeployedHeroes,
  liveHeroRecord,
} from "../src/utils/lineup/liveLineup.js";
import {
  findQuenchDonor,
  kitMatchesSaved,
  nextUpgradeNum,
  orderForLevel,
  planCrystalExchanges,
  planFormationMoves,
  planHeroExchanges,
  planQuenchFlips,
  quenchKey,
  quenchParts,
} from "../src/utils/lineup/quenchSync.js";

const holes = (colorId, attrId) => ({
  equipment: {
    1: {
      quenches: {
        1: { colorId, attrId, attrNum: 10 },
      },
    },
  },
});

test("a reborn hero gets its saved quench back from the hero now in that slot", () => {
  const saved = {
    heroId: 1,
    slot: 0,
    redQuench: 1,
    orangeQuench: 0,
    quenches: quenchParts(holes(6, 11)),
  };
  const donor = findQuenchDonor(
    saved,
    {
      1: { equipment: {} },
      2: holes(6, 11),
      3: holes(6, 99),
    },
    2,
  );
  assert.equal(donor, 2);
  assert.equal(quenchKey(saved.quenches), quenchKey(quenchParts(holes(6, 11))));
});

test("quench that is already on the saved hero is left alone", () => {
  const saved = {
    heroId: 1,
    redQuench: 1,
    orangeQuench: 0,
    quenches: quenchParts(holes(6, 11)),
  };
  assert.equal(
    findQuenchDonor(saved, { 1: holes(6, 11), 2: holes(6, 11) }, 2),
    null,
  );
});

test("an older save does not swap when several heroes share the red and orange totals", () => {
  const saved = { heroId: 1, slot: 0, redQuench: 4, orangeQuench: 1 };
  const hero = (red, orange) => ({
    equipment: {
      1: {
        quenches: {
          ...Object.fromEntries(
            Array.from({ length: red }, (_, index) => [
              index + 1,
              { colorId: 6, attrId: index + 1, attrNum: 1 },
            ]),
          ),
          ...Object.fromEntries(
            Array.from({ length: orange }, (_, index) => [
              red + index + 1,
              { colorId: 5, attrId: 20 + index, attrNum: 1 },
            ]),
          ),
        },
      },
    },
  });
  assert.equal(
    findQuenchDonor(
      saved,
      { 1: { equipment: {} }, 2: hero(4, 1), 3: hero(4, 1) },
      2,
    ),
    null,
  );
  assert.equal(
    findQuenchDonor(saved, { 1: { equipment: {} }, 2: hero(4, 1) }, 1),
    2,
  );
});

test("quench stored on the hidden side is still found and can be flipped forward", () => {
  const saved = {
    heroId: 1,
    redQuench: 1,
    orangeQuench: 0,
    quenches: quenchParts(holes(6, 11)),
  };
  const hidden = {
    equipment: {
      1: {
        quenches: {},
        quenches2: holes(6, 11).equipment[1].quenches,
      },
    },
  };
  assert.equal(findQuenchDonor(saved, { 1: { equipment: {} }, 2: hidden }, 1), 2);
  assert.deepEqual(planQuenchFlips(saved.quenches, hidden), [1]);
  assert.deepEqual(planQuenchFlips(saved.quenches, holes(6, 11)), []);
});

test("one-click hero swap is reversed once, not as two separate exchanges", () => {
  const saved = [
    {
      heroId: 1,
      slot: 0,
      level: 6000,
      quenches: quenchParts(holes(6, 11)),
      attachmentUid: 4,
      fishId: 12,
      pearlId: 8,
    },
    {
      heroId: 2,
      slot: 1,
      level: 1000,
      quenches: quenchParts(holes(6, 22)),
      attachmentUid: 5,
      fishId: 13,
      pearlId: 9,
    },
  ];
  const role = {
    artifactBooks: { 12: { artifactId: 3 }, 13: { artifactId: 4 } },
    heroes: {
      1: {
        level: 1000,
        attachmentUid: 5,
        pearlId: 9,
        artifactId: 4,
        ...holes(6, 22),
      },
      2: {
        level: 6000,
        attachmentUid: 4,
        pearlId: 8,
        artifactId: 3,
        ...holes(6, 11),
      },
    },
  };
  const pairs = planHeroExchanges(
    saved,
    [
      { slot: 0, heroId: 2 },
      { slot: 1, heroId: 1 },
    ],
    role,
  );
  assert.deepEqual(pairs, [{ heroId: 2, targetHeroId: 1 }]);
  assert.equal(
    kitMatchesSaved(saved[0], {
      level: 6000,
      quench: quenchKey(quenchParts(holes(6, 11))),
      attachmentUid: 4,
      pearlId: 8,
      fishId: 12,
    }),
    true,
  );
});

test("heroes who only changed slots keep their own kits and are not exchanged", () => {
  const saved = [
    { heroId: 1, slot: 0, level: 6000, quenches: quenchParts(holes(6, 11)) },
    { heroId: 2, slot: 1, level: 1000, quenches: quenchParts(holes(6, 22)) },
  ];
  const role = {
    heroes: {
      1: { level: 6000, ...holes(6, 11) },
      2: { level: 1000, ...holes(6, 22) },
    },
  };
  assert.deepEqual(
    planHeroExchanges(
      saved,
      [
        { slot: 0, heroId: 2 },
        { slot: 1, heroId: 1 },
      ],
      role,
    ),
    [],
  );
});

test("formation clears the switched hero before putting the saved hero back", () => {
  const plan = planFormationMoves(
    [
      { heroId: 2, slot: 0 },
      { heroId: 3, slot: 1 },
    ],
    [
      { heroId: 1, slot: 0 },
      { heroId: 3, slot: 1 },
    ],
  );
  assert.deepEqual(plan.bench, [0]);
  assert.deepEqual(plan.deploy, [{ heroId: 1, slot: 0 }]);
});

test("saving uses the live battle team instead of the preset snapshot", () => {
  const role = {
    lordWeaponId: 7,
    battleTeam: { 0: 2 },
    heroes: {
      2: {
        level: 6000,
        speed: 100,
        pearlId: 8,
        artifactId: 3,
        attachmentUid: 4,
        equipment: holes(6, 11).equipment,
      },
      9: { level: 1, pearlId: 99 },
    },
    pearlMap: { 8: { skillId: 5 } },
    artifactBooks: { 12: { artifactId: 3 } },
  };
  const deployed = liveDeployedHeroes(role);
  assert.deepEqual(deployed, [{ slot: 0, heroId: 2 }]);
  const record = liveHeroRecord({
    role,
    deployed: deployed[0],
    pearlMap: role.pearlMap,
    fishByArtifact: { 3: 12 },
    pearlNames: { 5: { name: "怒涛" } },
  });
  assert.equal(record.heroId, 2);
  assert.equal(record.level, 6000);
  assert.equal(record.pearlId, 8);
  assert.equal(record.skillName, "怒涛");
  assert.equal(record.fishId, 12);
  assert.equal(record.attachmentUid, 4);
  assert.equal(record.redQuench, 1);
});

test("crystal exchange is done once when two heroes hold each other's crystal", () => {
  assert.deepEqual(
    planCrystalExchanges(
      [
        { heroId: 1, attachmentUid: 9 },
        { heroId: 2, attachmentUid: 4 },
      ],
      {
        1: { attachmentUid: 4 },
        2: { attachmentUid: 9 },
      },
    ),
    [{ heroId: 2, targetHeroId: 1 }],
  );
});

test("level upgrades stop at the next order gate", () => {
  assert.equal(nextUpgradeNum(1, 6000), 50);
  assert.equal(nextUpgradeNum(90, 6000), 10);
  assert.equal(nextUpgradeNum(96, 100), 1);
  assert.equal(nextUpgradeNum(100, 100), 0);
  assert.equal(orderForLevel(100), 1);
  assert.equal(orderForLevel(99), 0);
});
