/**
 * 在已登录的游戏客户端里本地演算胜率。
 * 读取当前关卡或塔层配置，调用游戏自带的 ServerBattleLauncher，
 * 每次换一个 randomSeed，统计 isWin。不向战斗服另开一局。
 */
(function () {
  if (window.__battleSim) return;
  window.__battleSim = true;

  var running = false;
  var lastProgressAt = 0;
  var pendingProgress = null;
  var legionSize = null;

  function post(type, data) {
    try {
      window.parent.postMessage({ __sim: true, type: type, data: data }, "*");
    } catch (error) {
      /* 父页面还没接上时忽略。 */
    }
  }

  function tip(text) {
    post("TIP", String(text));
  }

  function simCount() {
    var count = parseInt(window.SIM_COUNT, 10);
    return count > 0 ? Math.min(count, 10000) : 100;
  }

  function read(value, key) {
    if (value == null) return undefined;
    if (typeof value.get === "function") return value.get(key);
    return value[key];
  }

  function write(value, key, next) {
    if (value instanceof Map) value.set(key, next);
    else value[key] = next;
  }

  function num(value, key) {
    return Number(read(value, key)) || 0;
  }

  function wait(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function load(name) {
    if (typeof window.__require !== "function") {
      throw new Error("游戏模块还没就绪");
    }
    return window.__require(name);
  }

  function modules() {
    if (window.moduleManager && typeof window.moduleManager.GET_MODULE === "function") {
      return window.moduleManager;
    }
    var exported = load("ModuleManager");
    if (exported && typeof exported.GET_MODULE === "function") return exported;
    if (exported && exported.ModuleManager && typeof exported.ModuleManager.GET_MODULE === "function") {
      return exported.ModuleManager;
    }
    throw new Error("游戏还没准备好，请先进入主界面");
  }

  function createLauncher() {
    var exported = load("../../battle/launcher/launcher-server");
    var Ctor = exported && exported.ServerBattleLauncher;
    if (typeof Ctor !== "function") {
      throw new Error("找不到战斗演算模块");
    }
    var launcher = new Ctor();
    launcher.initialize();
    return launcher;
  }

  function levelBattle() {
    var battle = null;
    try {
      var module = modules().GET_MODULE(6);
      battle = module && module._levelBattle;
    } catch (error) {
      battle = null;
    }
    if (!battle || !battle.options || !battle.options.battleData) {
      var factory = load("manager-factory");
      if (factory && typeof factory.GET_LEVEL_BATTLE === "function") {
        battle = factory.GET_LEVEL_BATTLE();
      }
    }
    var options = battle && battle.options;
    if (!options || !options.battleData) {
      throw new Error("主线战斗数据还没准备好，请先进入主界面");
    }
    return options;
  }

  function snapshotBattle(data) {
    return {
      data: data,
      options: data.options,
      mode: data.mode,
      team: data.rightTeam && data.rightTeam.team,
      legacyColor: data.rightTeam && data.rightTeam.legacyColor,
      maxRound: data.maxRound,
      randomSeed: data.randomSeed,
    };
  }

  function restoreBattle(shot) {
    if (!shot) return;
    shot.data.options = shot.options;
    shot.data.mode = shot.mode;
    if (shot.data.rightTeam) {
      shot.data.rightTeam.team = shot.team;
      shot.data.rightTeam.legacyColor = shot.legacyColor;
    }
    shot.data.maxRound = shot.maxRound;
    shot.data.randomSeed = shot.randomSeed;
  }

  async function settle(battle) {
    var now = Date.now();
    var result = null;
    var steps = 0;
    battle.BattleResult.add(function (value) {
      result = value;
      battle.endBattle();
    });
    battle.startBattle();
    while (!battle.isQuitted) {
      if (!running) {
        battle.endBattle();
        break;
      }
      battle.update(now);
      now += 20;
      steps += 1;
      if (steps % 250 === 0) await wait(0);
    }
    return result;
  }

  async function fightOptions(options, auto) {
    var launcher = createLauncher();
    var extend = {
      autoAttackInterval: auto && auto.autoAttackInterval,
      autoAttack: auto && auto.autoAttack,
      role: options.extend && options.extend.role,
    };
    var battle = launcher.createBattleById(
      {
        battleData: options.battleData,
        timeScale: auto && auto.timeScaleBonus,
        extend: extend,
      },
      1,
    );
    return settle(battle);
  }

  async function fightData(battleData) {
    var launcher = createLauncher();
    var battle = launcher.createBattleById({
      battleData: battleData,
      timeScale: 100,
      extend: { noRender: true },
    });
    return settle(battle);
  }

  function rate(wins, done) {
    return ((wins / done) * 100).toFixed(2) + "%";
  }

  function report(payload) {
    pendingProgress = payload;
    var now = performance.now();
    if (now - lastProgressAt < 100) return;
    lastProgressAt = now;
    post("PROGRESS", pendingProgress);
    pendingProgress = null;
  }

  function flush() {
    if (!pendingProgress) return;
    post("PROGRESS", pendingProgress);
    pendingProgress = null;
  }

  function bossOf(monsters) {
    try {
      var id;
      if (monsters.length === 1) {
        var row = monsters[0];
        if (row.length === 1) id = row[0][0];
        if (row.length === 3) id = row[1][0];
        if (row.length === 5) id = row[3][0];
      } else {
        var back = monsters[5];
        if (back.length === 1) id = back[0][0];
        if (back.length === 3) id = back[1][0];
        if (back.length === 5) id = back[3][0];
      }
      return {
        id: id,
        name: load("../../config/extensions/MonsterConfExt").MonsterConfExt.getName(id),
      };
    } catch (error) {
      return { id: undefined, name: "未知" };
    }
  }

  function monsterTeam(rows) {
    var team = new Map();
    rows.forEach(function (row) {
      team.set(row[1], {
        id: row[0],
        type: 1,
        index: row[1],
        level: row[2],
        attack: 0,
        defense: 0,
        curHp: 0,
        hp: 0,
        curEnergy: 0,
        speed: 0,
        color: 0,
        star: 0,
        order: 0,
        skin: 0,
        skinName: "",
        activeSkill: 0,
        attribute: new Map(),
        enchantMap: new Map(),
        skill: [],
        recordFlag: false,
      });
    });
    return team;
  }

  function pushInfo() {
    var options = levelBattle();
    var levelId = options.battleData.options.get("levelId");
    var conf = load("../../../../config/extensions/LevelConfExt").LevelConfExt.getLevelConf(levelId);
    var boss = bossOf(conf.monsters);
    return {
      kind: "push",
      levelId: String(levelId),
      bossId: String(boss.id),
      bossName: boss.name,
    };
  }

  async function runPush() {
    var options = levelBattle();
    var auto = modules().GET_MODULE(1000);
    var info = pushInfo();
    var shot = snapshotBattle(options.battleData);
    var wins = [];
    var total = simCount();
    try {
    for (var i = 1; i <= total && running; i += 1) {
      options.battleData.randomSeed = i;
      var result = await fightOptions(options, auto);
      if (result && result.isWin) wins.push(i);
      report({
        kind: "push",
        done: i,
        wins: wins.length,
        rate: rate(wins.length, i),
        levelId: info.levelId,
        bossId: info.bossId,
        bossName: info.bossName,
      });
      await wait(5);
    }
    } finally {
      restoreBattle(shot);
    }
  }

  function genieInfo() {
    var role = window.ROLE;
    if (!role || !role.genie) return null;
    var current = read(role.genie, 5);
    var index = Math.min((current || 0) + 1, 9);
    var configs = load("../../../../../launcher/config/Configs");
    return {
      configs: configs,
      index: index,
      layer: index + 1,
      levelId: configs.GenieConf.list[4].genieLevel[index],
    };
  }

  async function runDeepsea() {
    var info = genieInfo();
    if (!info) {
      tip("未获取到角色数据，无法执行");
      return;
    }
    var level = info.configs.GenieLevelConf.getById(info.levelId);
    if (!level) {
      tip("未获取到灯神关卡配置，无法执行");
      return;
    }
    var options = levelBattle();
    var shot = snapshotBattle(options.battleData);
    try {
      options.battleData.rightTeam.team = monsterTeam(level.monsters);
      options.battleData.options = new Map([["genieLevelId", info.levelId]]);
      options.battleData.mode = 9;
      var wins = [];
      var total = simCount();
      for (var i = 1; i <= total && running; i += 1) {
        options.battleData.randomSeed = i;
        var result = await fightData(options.battleData);
        if (result && result.isWin) wins.push(i);
        report({
          kind: "deepsea",
          done: i,
          wins: wins.length,
          rate: rate(wins.length, i),
          level: "第 " + info.layer + " 层",
          levelId: String(info.levelId),
        });
        await wait(5);
      }
    } finally {
      restoreBattle(shot);
    }
  }

  function privilegeDays() {
    var privilege = window.ROLE && window.ROLE.privilege;
    if (!privilege) return 0;
    var until = read(privilege, 201);
    if (!until) return 0;
    var now = Math.floor(Date.now() / 1000);
    if (until <= now) return 0;
    var day = Math.floor((now - (until - 7 * 86400)) / 86400) + 1;
    return Math.max(1, Math.min(day, 7));
  }

  async function refreshLegionSize() {
    try {
      var response = await window.ws.sendAsync({ cmd: "evotower_getinfo", params: {} });
      var raw = response && response.rawData && response.rawData.evoTower;
      var privilege = raw && raw.legionPrivilege;
      if (!privilege) legionSize = 0;
      else if (privilege instanceof Map) legionSize = privilege.size;
      else legionSize = Object.keys(privilege).length;
    } catch (error) {
      legionSize = 0;
    }
    return legionSize;
  }

  function weirdBonus(days) {
    return {
      days: days,
      legionSize: legionSize || 0,
      atk: "+" + 8 * days + "%",
      hp: "+" + 8 * days + "%",
      burn: "+" + 20 * days + "%",
      poison: "+" + 20 * days + "%",
    };
  }

  function applyWeirdBuff(hero, days) {
    var attribute = hero.attribute;
    var legion = (legionSize || 0) * 0.1;
    write(attribute, 5, Number((num(attribute, 5) + legion + 0.08 * days).toFixed(4)));
    write(attribute, 7, Number((num(attribute, 7) + legion + 0.08 * days).toFixed(4)));
    write(attribute, 69, Number((num(attribute, 69) + 0.2 * days).toFixed(4)));
    write(attribute, 70, Number((num(attribute, 70) + 0.2 * days).toFixed(4)));
  }

  function weirdInfo() {
    var configs = load("../../../../../launcher/config/Configs");
    var tower = modules().GET_MODULE(10137);
    var towerId = tower && tower.nextStageId;
    if (!towerId) return null;
    return { configs: configs, towerId: towerId, days: privilegeDays() };
  }

  async function runWeird() {
    var info = weirdInfo();
    if (!info) {
      tip("未获取到咸将塔层数，无法执行");
      return;
    }
    await refreshLegionSize();
    var conf = info.configs.EvoTowerConf.getById(info.towerId);
    if (!conf) {
      tip("未获取到咸将塔关卡配置");
      return;
    }
    var options = levelBattle();
    var shot = snapshotBattle(options.battleData);
    var team = new Map();
    conf.monsters.forEach(function (row) {
      var skin = 0;
      try {
        skin = info.configs.MonsterConf.getById(row[0]).skinId;
      } catch (error) {
        skin = 0;
      }
      var member = monsterTeam([row]).get(row[1]);
      member.skin = skin;
      team.set(row[1], member);
    });
    options.battleData.rightTeam.team = team;
    options.battleData.rightTeam.legacyColor = 2;
    options.battleData.options = new Map([["towerId", info.towerId]]);
    options.battleData.mode = 35;
    var heroes = options.battleData.leftTeam.team;
    var list = heroes instanceof Map ? Array.from(heroes.values()) : Object.values(heroes);
    var saved = list.map(function (hero) {
      return {
        attribute: hero.attribute,
        values: [num(hero.attribute, 5), num(hero.attribute, 7), num(hero.attribute, 69), num(hero.attribute, 70)],
      };
    });
    list.forEach(function (hero) {
      applyWeirdBuff(hero, info.days);
    });
    try {
      var wins = [];
      var total = simCount();
      for (var i = 1; i <= total && running; i += 1) {
        options.battleData.randomSeed = i;
        var result = await fightData(options.battleData);
        if (result && result.isWin) wins.push(i);
        report(
          Object.assign(
            {
              kind: "weird",
              done: i,
              wins: wins.length,
              rate: rate(wins.length, i),
              level: "第 " + info.towerId + " 层",
            },
            weirdBonus(info.days),
          ),
        );
        await wait(5);
      }
    } finally {
      saved.forEach(function (item) {
        write(item.attribute, 5, item.values[0]);
        write(item.attribute, 7, item.values[1]);
        write(item.attribute, 69, item.values[2]);
        write(item.attribute, 70, item.values[3]);
      });
      restoreBattle(shot);
    }
  }

  function doorResultStub(sample) {
    if (sample && typeof sample.constructor === "function") {
      try {
        var stub = new sample.constructor();
        if (stub && stub.memoMode == null) stub.memoMode = 0;
        if (stub && stub.memoMode != null) return stub;
      } catch (error) {
        /* 构造失败时退回一份只带演算标记的对象。 */
      }
    }
    return { memoMode: sample && sample.memoMode != null ? sample.memoMode : 0 };
  }

  function reviveEntries(entries, Ctor) {
    var map = new Ctor();
    (entries || []).forEach(function (pair) {
      map.set(pair[0], pair[1]);
    });
    return map;
  }

  function reviveMember(raw, Attr) {
    var member = Object.assign({}, raw);
    member.attribute = reviveEntries(raw.attribute && raw.attribute.__map, Attr);
    member.enchantMap = reviveEntries(raw.enchantMap && raw.enchantMap.__map, Attr);
    member.skill = (raw.skill || []).slice();
    return member;
  }

  function reviveTeam(node, Team, Attr) {
    var team = new Team();
    ((node && node.__map) || []).forEach(function (pair) {
      team.set(pair[0], reviveMember(pair[1], Attr));
    });
    return team;
  }

  function reviveSide(raw, Team, Attr) {
    var side = Object.assign({}, raw);
    side.team = reviveTeam(raw.team, Team, Attr);
    side.teamInfo = reviveEntries(raw.teamInfo && raw.teamInfo.__map, Attr);
    side.attributeBonus = reviveEntries(raw.attributeBonus && raw.attributeBonus.__map, Attr);
    side.options = reviveEntries(raw.options && raw.options.__map, Attr);
    ["lordAttackTime", "lordAutoAttackTime", "lordSkill", "levelWeaponSkillId", "petPassiveSkillIds"].forEach(function (key) {
      side[key] = (raw[key] || []).slice();
    });
    return side;
  }

  async function loadDoorSnapshot() {
    if (window.__doorTrialSnapshot) return window.__doorTrialSnapshot;
    var response = await fetch("door-trial.json");
    if (!response.ok) throw new Error("缺少战前试炼回包");
    window.__doorTrialSnapshot = await response.json();
    return window.__doorTrialSnapshot;
  }

  function skillList(value, into) {
    if (Array.isArray(value)) {
      value.forEach(function (item) {
        skillList(item, into);
      });
      return;
    }
    if (typeof value === "number" && value > 0 && into.indexOf(value) < 0) into.push(value);
  }

  function activeSkillId(hero) {
    var value = hero.activeSkill || hero.confActiveSkill;
    if (typeof value === "number") return value;
    if (value && typeof value === "object") return value.id || value.skillId || 0;
    return 0;
  }

  function cloneDoorSide(side, Team, Attr) {
    var copy = Object.assign({}, side);
    var team = new Team();
    side.team.forEach(function (member, slot) {
      var next = Object.assign({}, member);
      next.attribute = new Attr();
      if (member.attribute && member.attribute.forEach) {
        member.attribute.forEach(function (value, key) {
          next.attribute.set(key, value);
        });
      }
      next.enchantMap = new Attr();
      if (member.enchantMap && member.enchantMap.forEach) {
        member.enchantMap.forEach(function (value, key) {
          next.enchantMap.set(key, value);
        });
      }
      next.skill = (member.skill || []).slice();
      next.curHp = next.hp;
      team.set(slot, next);
    });
    copy.team = team;
    copy.lordSkill = (side.lordSkill || []).slice();
    copy.petPassiveSkillIds = (side.petPassiveSkillIds || []).slice();
    copy.lordAttackTime = (side.lordAttackTime || []).slice();
    copy.lordAutoAttackTime = (side.lordAutoAttackTime || []).slice();
    copy.levelWeaponSkillId = (side.levelWeaponSkillId || []).slice();
    return copy;
  }

  async function currentDoorLeft(snapshot, probe, Team, Attr) {
    var rob = modules().GET_MODULE(10157);
    var slots = [];
    if (rob && rob.deployData && typeof rob.deployData.getTeam === "function") {
      var loaded = await rob.deployData.getTeam();
      if (loaded && rob.deployData._team && rob.deployData._team.forEach) {
        rob.deployData._team.forEach(function (id, slot) {
          slots.push([slot, id]);
        });
      }
    }
    if (!slots.length) {
      probe.leftTeam.team.forEach(function (member, slot) {
        slots.push([slot, member.id]);
      });
    }
    var heroes = modules().GET_MODULE(1001).heroesByServer || [];
    var team = new Team();
    slots.forEach(function (pair) {
      var slot = pair[0];
      var id = pair[1];
      var hero = null;
      for (var i = 0; i < heroes.length; i += 1) {
        if (heroes[i].heroId === id) {
          hero = heroes[i];
          break;
        }
      }
      if (!hero) return;
      var skills = [];
      skillList(hero.skill, skills);
      skillList(hero.appendSkill, skills);
      var hp = Math.floor(Number(hero.hp) || 0);
      team.set(slot, {
        id: id,
        type: 0,
        index: slot,
        level: hero.level,
        attack: Math.floor(Number(hero.attack) || 0),
        defense: Math.floor(Number(hero.defense) || 0),
        hp: hp,
        curHp: hp,
        curEnergy: -1,
        speed: 0,
        color: hero.color,
        star: hero.star,
        order: hero.order,
        skin: hero.useSkin || 0,
        skinName: "",
        activeSkill: activeSkillId(hero),
        attribute: new Attr(),
        enchantMap: new Attr(),
        skill: skills,
        recordFlag: false,
        redQuenchCnt: typeof hero.getQuenchNumByColor === "function" ? hero.getQuenchNumByColor(6) : 0,
        power: Math.floor(Number(hero.power) || 0),
        enchantGroupCnt: 0,
      });
    });
    if (!team.size) return null;
    var live = probe.leftTeam;
    var side = reviveSide(snapshot.leftTeam, Team, Attr);
    side.team = team;
    ["roleId", "power", "name", "headImg", "tapAttack", "weaponId", "weaponActiveLevelId", "lordSkinId", "petId", "petUId", "petEvo", "petActiveSkillId", "legacyColor"].forEach(function (key) {
      if (live[key] != null) side[key] = live[key];
    });
    side.lordSkill = (live.lordSkill || []).slice();
    side.petPassiveSkillIds = (live.petPassiveSkillIds || []).slice();
    if (rob && rob.deployData && rob.deployData._weaponId) side.weaponId = rob.deployData._weaponId;
    return side;
  }

  function buildDoorBattle(snapshot, probe, Attr, Team, leftTeam) {
    var options = new probe.options.constructor();
    options.set("RobDoor", true);
    return {
      id: snapshot.id,
      mode: snapshot.mode,
      version: snapshot.version,
      maxRound: snapshot.maxRound,
      leftTeam: cloneDoorSide(leftTeam, Team, Attr),
      rightTeam: reviveSide(snapshot.rightTeam, Team, Attr),
      options: options,
      outputCode: "",
      fightTime: 0,
      statistic: [],
      leftTeams: [],
      rightTeams: [],
    };
  }

  async function runDoor() {
    var snapshot;
    try {
      snapshot = await loadDoorSnapshot();
    } catch (error) {
      tip("没有读到战前试炼回包");
      return;
    }
    var probe = levelBattle().battleData;
    var Team = probe.leftTeam.team.constructor;
    var Attr = null;
    probe.leftTeam.team.forEach(function (member) {
      if (!Attr && member.attribute) Attr = member.attribute.constructor;
    });
    if (!Attr) {
      tip("当前阵容还没准备好");
      return;
    }
    var leftTeam = await currentDoorLeft(snapshot, probe, Team, Attr);
    if (!leftTeam) {
      tip("当前阵容还没准备好");
      return;
    }
    var rob = modules().GET_MODULE(10157);
    var resultSample = rob && rob.robData && rob.robData.doorResp && rob.robData.doorResp.battleData
      ? rob.robData.doorResp.battleData.result
      : null;
    var memoMode = snapshot.result && snapshot.result.memoMode != null ? snapshot.result.memoMode : 1;
    var wins = [];
    var total = simCount();
    if (!(total > 0)) total = 10;
    if (total > 10000) total = 10000;
    for (var i = 1; i <= total && running; i += 1) {
      var battle = buildDoorBattle(snapshot, probe, Attr, Team, leftTeam);
      battle.randomSeed = i;
      battle.result = doorResultStub(resultSample);
      battle.result.memoMode = memoMode;
      var result = await fightData(battle);
      if (result && result.isWin) wins.push(i);
      report({
        kind: "door",
        done: i,
        wins: wins.length,
        level: leftTeam.name || "",
      });
      await wait(5);
    }
  }

  async function runNightmare(level) {
    var list = load("../../../../../launcher/config/Configs").NightMareStarConf.list;
    var conf = list && list[level];
    var monsters = conf && conf.monsters;
    var limits = conf && conf.nightMareStarConditionValue;
    if (!monsters || !monsters.length || !limits) {
      tip("未获取到数据，无法执行");
      return;
    }
    var options = levelBattle();
    var shot = snapshotBattle(options.battleData);
    var stars = [[], [], []];
    try {
      options.battleData.rightTeam.team = monsterTeam(monsters);
      options.battleData.options = new Map();
      options.battleData.mode = 37;
      var total = simCount();
      for (var i = 1; i <= total && running; i += 1) {
        options.battleData.randomSeed = i;
        var result = await fightData(options.battleData);
        if (result && result.isWin) {
          var alive = true;
          result.sponsor.teamInfo.forEach(function (hero) {
            if (hero.hp == 0) alive = false;
          });
          if (alive && result.round <= limits[2][0]) stars[2].push(i);
          else if (result.round <= limits[1][0]) stars[1].push(i);
          else if (result.round <= limits[0][0]) stars[0].push(i);
        }
        report({
          kind: "nightmare",
          done: i,
          w1: stars[0].length,
          w2: stars[1].length,
          w3: stars[2].length,
          p1: rate(stars[0].length, i),
          p2: rate(stars[1].length, i),
          p3: rate(stars[2].length, i),
        });
        await wait(5);
      }
    } finally {
      restoreBattle(shot);
    }
  }

  var runners = {
    push: runPush,
    weird: runWeird,
    deepsea: runDeepsea,
    nightmare: runNightmare,
    door: runDoor,
  };

  function infoFor(kind) {
    try {
      if (kind === "push") return pushInfo();
      if (kind === "deepsea") {
        var genie = genieInfo();
        return genie
          ? { kind: "deepsea", level: "第 " + genie.layer + " 层", levelId: String(genie.levelId) }
          : { kind: "deepsea" };
      }
      if (kind === "weird") {
        var weird = weirdInfo();
        return weird
          ? Object.assign({ kind: "weird", level: "第 " + weird.towerId + " 层" }, weirdBonus(weird.days))
          : { kind: "weird" };
      }
      if (kind === "door") return { kind: "door", level: (window.ROLE && window.ROLE.name) || "-" };
    } catch (error) {
      return { kind: kind, error: error.message };
    }
    return { kind: kind };
  }

  function start(kind, level) {
    if (running) return;
    var run = runners[kind];
    if (!run) return;
    running = true;
    post("RUNNING", { running: true, kind: kind });
    Promise.resolve()
      .then(function () {
        return run(level);
      })
      .catch(function (error) {
        tip("模拟出错：" + (error && error.message ? error.message : error));
      })
      .finally(function () {
        running = false;
        flush();
        post("RUNNING", { running: false, kind: kind });
      });
  }

  window.addEventListener("message", function (event) {
    var data = event.data || {};
    if (!data || data.__simcmd !== true) return;
    try {
      if (data.act === "setCount") {
        var count = parseInt(data.value, 10);
        window.SIM_COUNT = count > 0 ? Math.min(count, 10000) : undefined;
        return;
      }
      if (data.act === "start") {
        start(data.kind, parseInt(data.level, 10) || 0);
        return;
      }
      if (data.act === "stop") {
        running = false;
        return;
      }
      if (data.act === "getInfo") {
        var send = function () {
          post("INFO", infoFor(data.kind));
        };
        if (data.kind === "weird") refreshLegionSize().then(send);
        else send();
      }
    } catch (error) {
      tip(error && error.message ? error.message : error);
    }
  });

  post("READY", {});

  function clientReady() {
    try {
      var director = window.cc && window.cc.director;
      if (!director) return false;
      var scene = null;
      if (typeof director.getScene === "function") scene = director.getScene();
      if (!scene && typeof director.getRunningScene === "function") scene = director.getRunningScene();
      if (!scene) scene = director._scene;
      if (!scene) return false;
      var children = scene.children || scene._children;
      if (!children || !children.length) return false;
      window.__battleSimReady = true;
      return true;
    } catch (error) {
      return false;
    }
  }

  setInterval(function () {
    if (!clientReady()) return;
    post("GAME_READY", {});
  }, 500);
})();
