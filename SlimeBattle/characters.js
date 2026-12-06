const CLASS_BY_ICON = {
  "🛡️": { roleKey: "tank", roleName: "Đỡ đòn" },
  "⚔️": { roleKey: "assassin", roleName: "Sát thủ" },
  "🥊": { roleKey: "fighter", roleName: "Đấu sĩ" },
  "🏹": { roleKey: "archer", roleName: "Xạ thủ" },
  "🔮": { roleKey: "mage", roleName: "Pháp sư kỹ năng" }
};

function getClassByIcon(icon) {
  return CLASS_BY_ICON[icon] || { roleKey: "fighter", roleName: "Đấu sĩ" };
}

function getCharacterData(charKey) {
  if (!charKey || typeof window === "undefined") return null;
  const registry = window.CHARACTER_REGISTRY || {};
  return registry[charKey] || null;
}

function getFighterModuleById(id) {
  if (!id || typeof window === "undefined") return null;
  const pools = [window.CHARACTER_MODULES, window.FIGHTER_MODULES];
  for (const pool of pools) {
    if (pool && pool[id]) return pool[id];
  }
  return null;
}

function initFighterModules(fighter, arena) {
  const mod = getFighterModuleById(fighter && (fighter.id || fighter.charId));
  if (!mod) return fighter;

  ["physics", "render", "hud"].forEach(section => {
    const fn = mod[section] && mod[section].onInit;
    if (typeof fn === "function") {
      fn(fighter, arena);
    }
  });

  return fighter;
}

function getRandomPointInOctagon(cx, cy, maxRadius, fighterRadius = 26, existingFighters = [], minGap = 90) {
  const safeRadius = Math.max(10, fighterRadius || 26);
  const apothem = (maxRadius || 245) * Math.cos(Math.PI / 8);
  const safeR = Math.max(20, apothem - safeRadius - 12);

  let bestCandidate = null;
  let bestEdgeGap = -Infinity;

  for (let attempt = 0; attempt < 120; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.sqrt(Math.random()) * safeR;
    const candidate = {
      x: cx + Math.cos(angle) * dist,
      y: cy + Math.sin(angle) * dist
    };

    if (!Array.isArray(existingFighters) || existingFighters.length === 0) {
      return candidate;
    }

    let minEdgeGapToOthers = Infinity;
    for (const other of existingFighters) {
      if (!other || typeof other.x !== "number" || typeof other.y !== "number") continue;
      const otherRadius = Math.max(10, other.radius || 26);
      const centerDist = Math.hypot(candidate.x - other.x, candidate.y - other.y);
      const edgeGap = centerDist - safeRadius - otherRadius;
      if (edgeGap < minEdgeGapToOthers) {
        minEdgeGapToOthers = edgeGap;
      }
    }

    if (minEdgeGapToOthers >= minGap) {
      return candidate;
    }

    if (minEdgeGapToOthers > bestEdgeGap) {
      bestEdgeGap = minEdgeGapToOthers;
      bestCandidate = candidate;
    }
  }

  return bestCandidate || { x: cx, y: cy };
}

function createFighterRandom(charKey, arena, existingFighters = []) {
  const base = getCharacterData(charKey);
  if (!base) {
    throw new Error(`Không tìm thấy nhân vật "${charKey}" trong window.CHARACTER_REGISTRY`);
  }

  const radius = Math.max(12, base.radius || 26);
  const speed = typeof base.speed === "number" ? base.speed : 2.5;
  const maxHp = Math.max(1, base.maxHp ?? base.hp ?? 100);
  const maxMp = Math.max(1, base.maxMp ?? 100);

  const pos = getRandomPointInOctagon(
    arena.cx,
    arena.cy,
    arena.radius,
    radius,
    existingFighters
  );
  const classInfo = getClassByIcon(base.icon);
  const moveAngle = Math.random() * Math.PI * 2;

  const fighter = {
    ...base,
    id: base.id || charKey,
    name: base.name || charKey,
    radius,
    speed,
    maxHp,
    hp: typeof base.hp === "number" ? Math.min(maxHp, base.hp) : maxHp,
    maxMp,
    mp: typeof base.mp === "number" ? Math.min(maxMp, base.mp) : 0,
    atk: base.atk ?? 10,
    def: base.def ?? 0,
    hpRegen: base.hpRegen ?? 0,
    mpRegen: base.mpRegen ?? 0,
    atkSpeed: base.atkSpeed ?? 1,
    attackRange: base.attackRange ?? 45,
    activeSkill: base.activeSkill ? { ...base.activeSkill } : null,
    passiveSkill: base.passiveSkill ? { ...base.passiveSkill } : null,
    roleKey: classInfo.roleKey,
    roleName: base.roleName || classInfo.roleName,
    x: pos.x,
    y: pos.y,
    vx: Math.cos(moveAngle) * speed,
    vy: Math.sin(moveAngle) * speed,
    aimAngle: moveAngle,
    reboundTimer: 0,
    reboundDuration: 2.0,
    collisionCooldown: 0,
    attackCooldown: 0,
    hitFlash: 0,
    attackFlash: 0,
    stunTimer: 0,
    slowTimer: 0,
    slowRatio: 0,
    isClone: false,
    ownerId: null
  };

  return fighter;
}

window.CLASS_BY_ICON = CLASS_BY_ICON;
window.getClassByIcon = getClassByIcon;
window.getCharacterData = getCharacterData;
window.getFighterModuleById = getFighterModuleById;
window.initFighterModules = initFighterModules;
window.getRandomPointInOctagon = getRandomPointInOctagon;
window.createFighterRandom = createFighterRandom;