const roundAttr = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.round(number * 1000) / 1000;
};

const holesOf = (quenches) => {
  if (!quenches) return [];
  const rows = Array.isArray(quenches)
    ? quenches.map((item) => [item?.slot, item])
    : Object.entries(quenches);
  return rows
    .map(([slot, item]) => ({
      slot: Number(item?.slot ?? slot),
      colorId: Number(item?.colorId || 0),
      attrId: Number(item?.attrId || 0),
      attrNum: roundAttr(item?.attrNum),
    }))
    .filter((item) => item.colorId > 0 && item.attrId > 0)
    .sort((a, b) => a.slot - b.slot || a.attrId - b.attrId);
};

const countQuench = (hero) => {
  let red = 0;
  let orange = 0;
  for (const part of Object.values(hero?.equipment || {})) {
    for (const item of holesOf(part?.quenches)) {
      if (item.colorId === 6) red += 1;
      else if (item.colorId === 5) orange += 1;
    }
  }
  return { red, orange };
};

const partIdsOf = (parts) =>
  Object.keys(parts || {})
    .map((partId) => Number(partId))
    .filter((partId) => partId >= 1 && partId <= 4)
    .sort((a, b) => a - b);

const holesKey = (holes) =>
  holes
    .map((item) => [item.slot, item.colorId, item.attrId, item.attrNum].join("."))
    .join(",");

// 孔位顺序固定，用来判断这套洗练现在在谁身上。只认四件装备的正面孔位。
export const quenchParts = (hero) => {
  const parts = {};
  for (const partId of partIdsOf(hero?.equipment)) {
    const slots = holesOf(hero.equipment[partId]?.quenches ?? hero.equipment[String(partId)]?.quenches);
    if (slots.length) parts[partId] = slots;
  }
  return parts;
};

export const quenchKey = (parts) =>
  partIdsOf(parts)
    .map((partId) => {
      const holes = holesOf(parts[partId] ?? parts[String(partId)]);
      if (!holes.length) return "";
      return `${partId}:${holesKey(holes)}`;
    })
    .filter(Boolean)
    .join("|");

const sideKey = (hero, field) => {
  const equipment = {};
  for (const partId of partIdsOf(hero?.equipment)) {
    const part = hero.equipment[partId] ?? hero.equipment[String(partId)];
    equipment[partId] = { quenches: part?.[field] || {} };
  }
  return quenchKey(quenchParts({ equipment }));
};

const heldKeys = (hero) => {
  const keys = [];
  const front = sideKey(hero, "quenches");
  const back = sideKey(hero, "quenches2");
  if (front) keys.push(front);
  if (back && back !== front) keys.push(back);
  return keys;
};

/**
 * Parts whose saved holes are on the hidden side.
 * The game shows quenches. quenches2 stays hidden until that part is flipped.
 * @param {object} savedQuenches Saved quench parts.
 * @param {object} hero Live hero.
 * @returns {number[]} Part ids to flip.
 */
export const planQuenchFlips = (savedQuenches, hero) => {
  const parts = [];
  for (const partId of partIdsOf(savedQuenches)) {
    const want = holesKey(holesOf(savedQuenches[partId] ?? savedQuenches[String(partId)]));
    if (!want) continue;
    const part = hero?.equipment?.[partId] ?? hero?.equipment?.[String(partId)];
    const front = holesKey(holesOf(part?.quenches));
    if (front === want) continue;
    const back = holesKey(holesOf(part?.quenches2));
    if (back === want) parts.push(partId);
  }
  return parts;
};

const countsMatch = (counts, target) =>
  counts.red === Number(target.redQuench || 0) &&
  counts.orange === Number(target.orangeQuench || 0);

/**
 * Find who currently wears the quench saved on this hero.
 * An exact hole pattern wins. Older saves only have red/orange totals, so a
 * unique total or the hero now standing in that slot is used.
 * @param {object} target Saved hero.
 * @param {object} heroes Live role.heroes map.
 * @param {number} [slotHeroId] Hero currently standing in the saved slot.
 * @returns {number | null} Donor hero id, or null when no exchange is needed.
 */
export const findQuenchDonor = (target, heroes, slotHeroId) => {
  const savedKey = quenchKey(
    target?.quenches && Object.keys(target.quenches).length
      ? target.quenches
      : {},
  );
  const savedCount =
    Number(target?.redQuench || 0) + Number(target?.orangeQuench || 0);
  if (!savedKey && savedCount === 0) return null;
  const owned = Object.entries(heroes || {}).map(([id, hero]) => ({
    heroId: Number(id),
    keys: heldKeys(hero),
    counts: countQuench(hero),
  }));
  const self = owned.find((hero) => hero.heroId === Number(target.heroId));
  const others = owned.filter((hero) => hero.heroId !== Number(target.heroId));
  if (savedKey) {
    if (self?.keys.includes(savedKey)) return null;
    const matches = others.filter((hero) => hero.keys.includes(savedKey));
    if (matches.length === 1) return matches[0].heroId;
    return (
      matches.find((hero) => hero.heroId === Number(slotHeroId))?.heroId ||
      null
    );
  }
  if (self && countsMatch(self.counts, target)) return null;
  const matches = others.filter(
    (hero) =>
      countsMatch(hero.counts, target) &&
      hero.counts.red + hero.counts.orange > 0,
  );
  if (matches.length === 1) return matches[0].heroId;
  return null;
};

const liveKit = (hero, fishByArtifact) => {
  const artifactId = Number(hero?.artifactId || 0);
  return {
    level: Number(hero?.level || 0),
    quench: quenchKey(quenchParts(hero)),
    attachmentUid: Number(hero?.attachmentUid || 0),
    pearlId: Number(hero?.pearlId || 0),
    fishId:
      artifactId > 0 && artifactId !== -1
        ? Number(fishByArtifact[artifactId] || 0)
        : 0,
  };
};

const fishByArtifactOf = (role) => {
  const fishByArtifact = {};
  for (const [fishId, book] of Object.entries(role?.artifactBooks || {})) {
    if (book?.artifactId && book.artifactId !== -1) {
      fishByArtifact[book.artifactId] = Number(fishId);
    }
  }
  return fishByArtifact;
};

/**
 * Whether this live hero still carries the kit saved on a lineup hero.
 * Quench, toy, pearl and fish identify a one-click swap. Level is used only
 * when none of those were saved.
 * @param {object} saved Saved hero.
 * @param {object} live Live kit from {@link liveKit}.
 * @returns {boolean} True when the saved kit is on this hero.
 */
export const kitMatchesSaved = (saved, live) => {
  const savedQuench = quenchKey(saved?.quenches || {});
  const checks = [];
  if (savedQuench) checks.push(savedQuench === live.quench);
  if (Number(saved?.attachmentUid) > 0) {
    checks.push(Number(saved.attachmentUid) === live.attachmentUid);
  }
  if (Number(saved?.pearlId) > 0) {
    checks.push(Number(saved.pearlId) === live.pearlId);
  }
  if (Number(saved?.fishId) > 0) checks.push(Number(saved.fishId) === live.fishId);
  if (!checks.length && Number(saved?.level) > 0) {
    checks.push(Number(saved.level) === live.level);
  }
  return checks.length > 0 && checks.every(Boolean);
};

/**
 * Pairs that should be reversed with one hero exchange.
 * The game's one-click swap moves level, equipment, fish and the battle slot
 * together. Calling it again puts that bundle back. A pair is emitted once.
 * @param {Array<object>} saved Saved lineup heroes.
 * @param {Array<object>} deployed Live slot and hero id pairs.
 * @param {object} role Fresh role, including heroes and artifact books.
 * @returns {Array<{heroId: number, targetHeroId: number}>} Exchange arguments.
 */
export const planHeroExchanges = (saved, deployed, role) => {
  const fishByArtifact = fishByArtifactOf(role);
  const heroes = role?.heroes || {};
  const liveBySlot = new Map(
    (deployed || []).map((hero) => [Number(hero.slot), Number(hero.heroId)]),
  );
  const signature = (heroId) =>
    liveKit(heroes[String(heroId)] || heroes[heroId] || {}, fishByArtifact);
  const used = new Set();
  const pairs = [];
  for (const savedHero of saved || []) {
    const savedId = Number(savedHero.heroId);
    const occupantId = liveBySlot.get(Number(savedHero.slot));
    if (!savedId || !occupantId || occupantId === savedId) continue;
    if (used.has(savedId) || used.has(occupantId)) continue;
    if (!kitMatchesSaved(savedHero, signature(occupantId))) continue;
    if (kitMatchesSaved(savedHero, signature(savedId))) continue;
    used.add(savedId);
    used.add(occupantId);
    pairs.push({ heroId: occupantId, targetHeroId: savedId });
  }
  return pairs;
};

/**
 * Bench anyone who is not already on the saved slot, then deploy into empty slots.
 * @param {Array<object>} deployed Live team heroes.
 * @param {Array<object>} targets Saved heroes.
 * @returns {{bench: number[], deploy: Array<object>}} Moves in apply order.
 */
export const planFormationMoves = (deployed, targets) => {
  const desired = new Map(
    (targets || []).map((hero) => [Number(hero.heroId), Number(hero.slot)]),
  );
  const bench = [];
  for (const hero of deployed || []) {
    if (desired.get(hero.heroId) !== hero.slot) bench.push(hero.slot);
  }
  const deploy = (targets || [])
    .filter((hero) => {
      const current = (deployed || []).find(
        (item) => item.heroId === Number(hero.heroId),
      );
      return !current || current.slot !== Number(hero.slot);
    })
    .map((hero) => ({
      heroId: Number(hero.heroId),
      slot: Number(hero.slot),
    }));
  return { bench, deploy };
};

export { countQuench };
