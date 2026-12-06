function getDistance(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function addFloatingText(arena, x, y, text, color = "#ffffff") {
  if (!arena) return;
  if (!arena.floatingTexts) arena.floatingTexts = [];
  arena.floatingTexts.push({
    x,
    y,
    text,
    color,
    life: 0.9,
    maxLife: 0.9
  });
}

function getFighterModule(fighter) {
  if (!fighter || typeof window === "undefined") return null;
  const id = fighter.id || fighter.charId || (typeof fighter.name === "string" ? fighter.name.toLowerCase() : "");
  const pools = [window.CHARACTER_MODULES, window.FIGHTER_MODULES];
  for (const pool of pools) {
    if (pool && id && pool[id]) return pool[id];
  }
  return null;
}

function callPhysicsHook(fighter, hookName, ...args) {
  const mod = getFighterModule(fighter);
  const fn = mod && mod.physics && mod.physics[hookName];
  return typeof fn === "function" ? fn(fighter, ...args) : undefined;
}

function applyStun(target, duration, arena) {
  if (!target || target.hp <= 0) return;
  const check = callPhysicsHook(target, "onBeforeCrowdControl", { type: "stun", duration }, arena);
  if (check === true) return;

  const prev = target.stunTimer || 0;
  target.stunTimer = Math.max(prev, duration);
  if (prev <= 0) {
    addFloatingText(arena, target.x, target.y - target.radius - 38, "CHOÁNG!", "#fde047");
  }
}

function applySlow(target, ratio, duration, arena) {
  if (!target || target.hp <= 0) return;
  const check = callPhysicsHook(target, "onBeforeCrowdControl", { type: "slow", ratio, duration }, arena);
  if (check === true) return;

  const prevTimer = target.slowTimer || 0;
  const prevRatio = target.slowRatio || 0;
  target.slowTimer = Math.max(prevTimer, duration);
  target.slowRatio = prevTimer > 0 ? Math.max(prevRatio, ratio) : ratio;
  if (prevTimer <= 0) {
    addFloatingText(arena, target.x, target.y - target.radius - 38, "GIẢM TỐC!", "#93c5fd");
  }
}

function dealDamage(source, target, rawDamage, arena, labelColor = "#f87171", isCritOrSkill = false) {
  if (!target || target.hp <= 0) return;

  const guardCtx = { blocked: false, source, rawDamage };
  callPhysicsHook(target, "onBeforeDamage", guardCtx, arena);
  if (guardCtx.blocked) return;

  const factor = slimeMultiplier(source?.element, target.element);
  const finalDamage = Math.max(3, Math.round((guardCtx.rawDamage - (target.def || 0) * 0.4) * factor * slimeEnvironmentDamage(source,arena)));
  target.hp = Math.max(0, target.hp - finalDamage);
  target.hitFlash = 0.16;
  if (source) source.attackFlash = 0.14;

  addFloatingText(
    arena,
    target.x,
    target.y - target.radius - 26,
    `-${finalDamage}${factor>1 ? " ↑" : factor<1 ? " ↓" : ""}${isCritOrSkill ? "!" : ""}`,
    labelColor
  );

  if (target.hp <= 0) {
    addFloatingText(arena, target.x, target.y, "KO!", "#ef4444");
  }
}

function keepInsideOctagon(f, arena) {
  const apothem = arena.radius * Math.cos(Math.PI / 8);
  const maxDistFromCenter = apothem - f.radius - 2;

  for (let pass = 0; pass < 2; pass++) {
    const dx = f.x - arena.cx;
    const dy = f.y - arena.cy;

    for (let i = 0; i < 8; i++) {
      const normalAngle = (Math.PI / 4) * i;
      const nx = Math.cos(normalAngle);
      const ny = Math.sin(normalAngle);

      const proj = dx * nx + dy * ny;
      if (proj > maxDistFromCenter) {
        const penetration = proj - maxDistFromCenter;
        f.x -= nx * penetration;
        f.y -= ny * penetration;

        const vn = f.vx * nx + f.vy * ny;
        if (vn > 0) {
          f.vx -= 2 * vn * nx;
          f.vy -= 2 * vn * ny;
        }
      }
    }
  }
}

function applyCurrentSpeed(f, arena) {
  if ((f.stunTimer || 0) > 0) {
    f.vx = 0;
    f.vy = 0;
    return;
  }

  const mag = Math.hypot(f.vx, f.vy);
  let dirX = 0;
  let dirY = 0;

  if (mag > 0.0001) {
    dirX = f.vx / mag;
    dirY = f.vy / mag;
  } else {
    const fallbackAngle = f.aimAngle ?? Math.random() * Math.PI * 2;
    dirX = Math.cos(fallbackAngle);
    dirY = Math.sin(fallbackAngle);
  }

  let baseSpeed = f.speed;
  if (arena.openingCharge) {
    baseSpeed = f.speed * 1.45;
  } else {
    const t = f.reboundTimer > 0
      ? Math.max(0, Math.min(1, f.reboundTimer / (f.reboundDuration || 2.0)))
      : 0;
    baseSpeed = f.speed * (1.0 + 1.0 * t);
  }

  let finalSpeed = baseSpeed;
  if ((f.slowTimer || 0) > 0 && (f.slowRatio || 0) > 0) {
    finalSpeed *= Math.max(0.1, 1 - f.slowRatio);
  }

  f.vx = dirX * finalSpeed;
  f.vy = dirY * finalSpeed;
  f.aimAngle = Math.atan2(f.vy, f.vx);
}

function resolveFighterCollision(a, b, arena) {
  if (a.hp <= 0 || b.hp <= 0) return;
  if (callPhysicsHook(a, "onBeforeCollision", b, arena) === true) return;
  if (callPhysicsHook(b, "onBeforeCollision", a, arena) === true) return;

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = a.radius + b.radius;

  if (dist < minDist) {
    const nx = dist > 0.0001 ? dx / dist : 1;
    const ny = dist > 0.0001 ? dy / dist : 0;

    const overlap = Math.max(0.5, (minDist - dist) / 2 + 0.5);
    a.x -= nx * overlap;
    a.y -= ny * overlap;
    b.x += nx * overlap;
    b.y += ny * overlap;

    if ((a.collisionCooldown || 0) <= 0 && (b.collisionCooldown || 0) <= 0) {
      if (arena.openingCharge) {
        arena.openingCharge = false;
      }

      const aStunned = (a.stunTimer || 0) > 0;
      const bStunned = (b.stunTimer || 0) > 0;

      const vaDotN = a.vx * nx + a.vy * ny;
      const vbDotN = b.vx * nx + b.vy * ny;

      a.vx = a.vx - 2 * vaDotN * nx;
      a.vy = a.vy - 2 * vaDotN * ny;
      b.vx = b.vx - 2 * vbDotN * nx;
      b.vy = b.vy - 2 * vbDotN * ny;

      const newVaDotN = a.vx * nx + a.vy * ny;
      if (newVaDotN > 0) {
        a.vx -= (newVaDotN + 0.5) * nx;
        a.vy -= (newVaDotN + 0.5) * ny;
      }

      const newVbDotN = b.vx * nx + b.vy * ny;
      if (newVbDotN < 0) {
        b.vx -= (newVbDotN - 0.5) * nx;
        b.vy -= (newVbDotN - 0.5) * ny;
      }

      if (!aStunned) {
        a.reboundDuration = 2.0;
        a.reboundTimer = 2.0;
        applyCurrentSpeed(a, arena);
      } else {
        a.vx = 0;
        a.vy = 0;
      }

      if (!bStunned) {
        b.reboundDuration = 2.0;
        b.reboundTimer = 2.0;
        applyCurrentSpeed(b, arena);
      } else {
        b.vx = 0;
        b.vy = 0;
      }

      a.collisionCooldown = 0.16;
      b.collisionCooldown = 0.16;
      callPhysicsHook(a, "onAfterCollision", b, arena);
      callPhysicsHook(b, "onAfterCollision", a, arena);

      addFloatingText(arena, (a.x + b.x) / 2, (a.y + b.y) / 2 - 18, "2X REBOUND!", "#38bdf8");
    }
  }
}

function pushEnemyToEdge(target, dirX, dirY, distance, arena) {
  if (!target || target.hp <= 0) return;
  const len = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / len;
  const uy = dirY / len;

  const steps = 8;
  const stepDist = distance / steps;
  for (let s = 0; s < steps; s++) {
    target.x += ux * stepDist;
    target.y += uy * stepDist;
    keepInsideOctagon(target, arena);
  }

  target.reboundTimer = 0;
  target.vx = 0;
  target.vy = 0;
}

function explodeProjectile(proj, fighters, arena) {
  if (!proj || proj.hasExploded) return;
  proj.hasExploded = true;

  addFloatingText(arena, proj.x, proj.y - 16, "BOOM!", "#facc15");

  const blastRadius = proj.explosionRadius || 44;
  fighters.forEach(f => {
    if (f.hp <= 0) return;
    const isEnemy = f.id !== proj.ownerId && (!proj.side || f.side !== proj.side);
    if (!isEnemy) return;

    if (Math.hypot(f.x - proj.x, f.y - proj.y) <= blastRadius + f.radius) {
      dealDamage(proj.source || fighters.find(o=>o.id===proj.ownerId), f, proj.damage ?? 25, arena, "#fbbf24", true);
      if (proj.stunDuration > 0) {
        applyStun(f, proj.stunDuration, arena);
      }
    }
  });
}

// Optional continuous collision detection for newly registered projectiles.
function segmentHitTime(x0,y0,x1,y1,f,r) {
  const dx=x1-x0,dy=y1-y0,ox=x0-f.x,oy=y0-f.y;
  const c=ox*ox+oy*oy-r*r;
  if(c<=0)return 0;
  const a=dx*dx+dy*dy;if(a<=1e-12)return Infinity;
  const b=2*(ox*dx+oy*dy),d=b*b-4*a*c;
  if(d<0)return Infinity;
  const t=(-b-Math.sqrt(d))/(2*a);return t>=0&&t<=1?t:Infinity;
}

function updateProjectiles(fighters, arena, dt) {
  if (!Array.isArray(arena.projectiles) || arena.projectiles.length === 0) return;

  const remaining = [];
  for (const proj of arena.projectiles) {
    if (!proj || proj.hasExploded) continue;
    proj.life = (proj.life ?? 3.0) - dt;
    if (proj.life <= 0) {
      if (proj.type !== "linear") explodeProjectile(proj, fighters, arena);
      continue;
    }

    if (proj.type === "linear") {
      const oldX = proj.x, oldY = proj.y;
      proj.x += proj.vx * 60 * dt;
      proj.y += proj.vy * 60 * dt;

      let hitTarget = null;
      const candidates = proj.sweptHit ? fighters.slice().sort((a,b) => segmentHitTime(oldX,oldY,proj.x,proj.y,a,(proj.radius || 14)+a.radius)-segmentHitTime(oldX,oldY,proj.x,proj.y,b,(proj.radius || 14)+b.radius)) : fighters;
      for (const f of candidates) {
        if (f.hp <= 0) continue;
        const isEnemy = f.id !== proj.ownerId && (!proj.side || f.side !== proj.side);
        if (!isEnemy) continue;

        if (proj.sweptHit ? segmentHitTime(oldX,oldY,proj.x,proj.y,f,(proj.radius || 14)+f.radius) <= 1 : Math.hypot(f.x - proj.x, f.y - proj.y) <= (proj.radius || 14) + f.radius) {
          if (callPhysicsHook(f, "onBeforeProjectileHit", proj, fighters, arena) === "pass") {
            continue;
          }
          hitTarget = f;
          break;
        }
      }

      if (hitTarget) {
        dealDamage(proj.source || fighters.find(o=>o.id===proj.ownerId), hitTarget, proj.damage ?? 28, arena, proj.color || "#c084fc", proj.visualKey === "gojo" ? Boolean(proj.isUltimate) : true);
        if (proj.slowDuration>0) applySlow(hitTarget,proj.slowRatio??0.25,proj.slowDuration,arena);
        if ((proj.knockbackDistance || 0) > 0) {
          pushEnemyToEdge(hitTarget, proj.vx, proj.vy, proj.knockbackDistance, arena);
        }
      } else {
        remaining.push(proj);
      }
      continue;
    }

    let target = fighters.find(f => f.id === proj.targetId && f.hp > 0);
    if (!target) {
      const enemies = fighters.filter(f => f.hp > 0 && f.id !== proj.ownerId && (!proj.side || f.side !== proj.side));
      enemies.sort((a, b) => Math.hypot(a.x - proj.x, a.y - proj.y) - Math.hypot(b.x - proj.x, b.y - proj.y));
      target = enemies[0] || null;
      if (target) proj.targetId = target.id;
    }

    let currentAngle = Math.atan2(proj.vy || 0, proj.vx || 1);
    if (target) {
      const desiredAngle = Math.atan2(target.y - proj.y, target.x - proj.x);
      let diff = desiredAngle - currentAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const maxStep = (proj.turnRate || 8.5) * dt;
      if (Math.abs(diff) <= maxStep) currentAngle = desiredAngle;
      else currentAngle += Math.sign(diff) * maxStep;
    }

    const speed = proj.speed || Math.hypot(proj.vx || 0, proj.vy || 1) || 6.2;
    proj.vx = Math.cos(currentAngle) * speed;
    proj.vy = Math.sin(currentAngle) * speed;
    proj.x += proj.vx * 60 * dt;
    proj.y += proj.vy * 60 * dt;

    let hitEnemy = false;
    for (const f of fighters) {
      if (f.hp <= 0) continue;
      const isEnemy = f.id !== proj.ownerId && (!proj.side || f.side !== proj.side);
      if (!isEnemy) continue;

      if (Math.hypot(f.x - proj.x, f.y - proj.y) <= (proj.radius || 22) + f.radius) {
        if (callPhysicsHook(f, "onBeforeProjectileHit", proj, fighters, arena) === "pass") {
          continue;
        }
        hitEnemy = true;
        break;
      }
    }

    if (hitEnemy) {
      explodeProjectile(proj, fighters, arena);
    } else {
      remaining.push(proj);
    }
  }

  arena.projectiles = remaining;
}

function performAttack(attacker, target, arena) {
  if (!target || target.hp <= 0) return;
  if (callPhysicsHook(attacker, "onBasicAttack", target, arena) === true) return;
  const atkBonus = callPhysicsHook(attacker, "getBonusAttack", arena) || 0;
  dealDamage(attacker, target, (attacker.atk || 0) + atkBonus, arena, "#f87171", atkBonus > 0);
}


function isTemporaryFighterEntity(f) {
  if (!f) return false;
  return Boolean(
    f.isClone ||
    f.isSummon ||
    f.ownerId ||
    f.parentId ||
    f.summonerId
  );
}

function updateDeadEntityCleanup(fighters, arena, dt) {
  for (let i=fighters.length-1;i>=0;i--) {
    const f=fighters[i];
    if (!f || !isTemporaryFighterEntity(f)) continue;
    if (f.hp>0) { f._deathTimer=0; f._despawnAlpha=1; continue; }
    f._deathTimer=(f._deathTimer||0)+dt;
    f._despawnAlpha=Math.max(0,Math.min(1,(5-f._deathTimer)/1.5));
    if (f._deathTimer>=3.5 && !f._dissolveEmitted) {
      f._dissolveEmitted=true;
      if (arena.visual?.particles!==false) {
        const list=arena.deathParticles||(arena.deathParticles=[]);
        for(let k=0;k<12 && list.length<180;k++) {
          const a=Math.random()*Math.PI*2, v=20+Math.random()*65;
          list.push({x:f.x,y:f.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:1+Math.random()*.5,color:f.color||'#e2e8f0',r:1+Math.random()*3});
        }
      }
    }
    if(f._deathTimer>=5) fighters.splice(i,1);
  }
  for(const q of arena.deathParticles||[]) {q.life-=dt;q.x+=q.vx*dt;q.y+=q.vy*dt;}
  arena.deathParticles=(arena.deathParticles||[]).filter(q=>q.life>0);
}

function getActiveMainFighters(fighters) {
  return fighters.filter(f => !f.isClone && !f.ownerId && (f.hp > 0 || f.holdMatchEnd));
}

function updatePhysics(fighters, arena, dt) {
  if (!arena.isRunning) return;

  if (arena.floatingTexts) {
    arena.floatingTexts.forEach(ft => {
      ft.y -= 28 * dt;
      ft.life -= dt;
    });
    arena.floatingTexts = arena.floatingTexts.filter(ft => ft.life > 0);
  }



  let freezeSimulation = false;
  for (const f of fighters) {
    if (callPhysicsHook(f, "onBeforeFinish", fighters, arena, dt) === "freeze") {
      freezeSimulation = true;
    }
  }
  if (freezeSimulation) return;

  // Không dừng trận ngay tại đây nữa: để arena.js chạy cửa sổ 2s kiểm tra hòa/thắng
  if (arena.winner || arena.isDraw) return;

  arena.elapsedSec += dt;
  if (arena.openingCharge && arena.elapsedSec > 4.0) {
    arena.openingCharge = false;
  }

  const snapshot = fighters.slice();
  for (const f of snapshot) {
    if (f.hp <= 0) continue;

    if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt);
    if (f.attackFlash > 0) f.attackFlash = Math.max(0, f.attackFlash - dt);
    if (f.collisionCooldown > 0) f.collisionCooldown = Math.max(0, f.collisionCooldown - dt);
    if (f.reboundTimer > 0) f.reboundTimer = Math.max(0, f.reboundTimer - dt);

    slimeEnvironmentTick(f,arena,dt);
    const stepRes = callPhysicsHook(f, "onStep", fighters, arena, dt);
    if (stepRes === "skipMovement") {
      keepInsideOctagon(f, arena);
      continue;
    }

    if ((f.stunTimer || 0) > 0) {
      f.stunTimer = Math.max(0, f.stunTimer - dt);
      f.vx = 0;
      f.vy = 0;
      keepInsideOctagon(f, arena);
      continue;
    }

    if ((f.slowTimer || 0) > 0) {
      f.slowTimer = Math.max(0, f.slowTimer - dt);
      if (f.slowTimer === 0) f.slowRatio = 0;
    }

    if (f.hpRegen > 0 && f.hp < f.maxHp) {
      f.hp = Math.min(f.maxHp, f.hp + f.hpRegen * dt);
    }
    if (f.mpRegen > 0 && f.mp < f.maxMp) {
      f.mp = Math.min(f.maxMp, f.mp + f.mpRegen * dt);
    }

    f.attackCooldown = Math.max(0, (f.attackCooldown || 0) - dt);

    const enemies = fighters.filter(other => other.hp > 0 && other.id !== f.id && (!f.side || other.side !== f.side));
    if (enemies.length > 0) {
      enemies.sort((a, b) => getDistance(f, a) - getDistance(f, b));
      const target = enemies[0];

      if (arena.openingCharge && !f.isClone) {
        const chargeAngle = Math.atan2(target.y - f.y, target.x - f.x);
        f.vx = Math.cos(chargeAngle);
        f.vy = Math.sin(chargeAngle);
      }

      applyCurrentSpeed(f, arena);
      f.x += f.vx * 60 * dt;
      f.y += f.vy * 60 * dt;
      keepInsideOctagon(f, arena);

      if (getDistance(f, target) <= f.attackRange && f.attackCooldown <= 0) {
        performAttack(f, target, arena);
        f.attackCooldown = 1 / Math.max(0.2, f.atkSpeed || 1);
      }
    }
  }

  updateProjectiles(fighters, arena, dt);

  const living = fighters.filter(f => f.hp > 0);
  for (let i = 0; i < living.length; i++) {
    for (let j = i + 1; j < living.length; j++) resolveFighterCollision(living[i], living[j], arena);
    keepInsideOctagon(living[i], arena);
  }

  for (const f of fighters) {
    callPhysicsHook(f, "onBeforeFinish", fighters, arena, 0);
  }
}

window.getDistance = getDistance;
window.addFloatingText = addFloatingText;
window.applyStun = applyStun;
window.applySlow = applySlow;
window.dealDamage = dealDamage;
window.keepInsideOctagon = keepInsideOctagon;
window.pushEnemyToEdge = pushEnemyToEdge;
window.explodeProjectile = explodeProjectile;
window.performAttack = performAttack;
window.updateProjectiles = updateProjectiles;
window.updatePhysics = updatePhysics;