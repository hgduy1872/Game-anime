const canvas = document.getElementById("gameCanvas");
const ctx = canvas ? canvas.getContext("2d") : null;

const END_GRACE_DURATION = 2.0;

const arena = {
  width: canvas ? canvas.width : 1100,
  height: canvas ? canvas.height : 650,
  cx: (canvas ? canvas.width : 1100) / 2,
  cy: (canvas ? canvas.height : 650) / 2,
  radius: 245,
  elapsedSec: 0,
  isRunning: false,
  openingCharge: false,
  winner: null,
  isDraw: false,
  endGraceTimer: 0,
  floatingTexts: [],
  projectiles: [],
  izanagiFreezeTimer: 0,
  izanagiFreezeDuration: 0,
  izanagiFreezeOwnerId: null
};

arena.visual={theme:'classic',labels:'compact',particles:true};
try { const v=JSON.parse(localStorage.getItem('slimeVisual10')); if(v) Object.assign(arena.visual,v); } catch {}
for(const [id,key] of [['arenaTheme','theme'],['combatLabels','labels'],['deathParticles','particles']]){
 const el=document.getElementById(id);if(!el)continue;
 if(el.type==='checkbox')el.checked=arena.visual[key];else el.value=arena.visual[key];
 el.addEventListener('change',()=>{arena.visual[key]=el.type==='checkbox'?el.checked:el.value;try{localStorage.setItem('slimeVisual10',JSON.stringify(arena.visual));}catch{}});
}
let fighters = [];
let lastTime = performance.now();

function getRendererApi() {
  return typeof window !== "undefined" ? window.ARENA_RENDERER : null;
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

function callFighterHook(fighter, path, ...args) {
  const mod = getFighterModule(fighter);
  if (!mod) return undefined;
  const parts = path.split(".");
  let cur = mod;
  for (const part of parts) {
    if (!cur || typeof cur !== "object") return undefined;
    cur = cur[part];
  }
  return typeof cur === "function" ? cur(fighter, ...args) : undefined;
}

function isFighterAlive(fighter) {
  if (!fighter) return false;
  if (fighter.isDead === true || fighter.alive === false) return false;
  if (typeof fighter.hp === "number" && fighter.hp <= 0) return false;
  return true;
}

function resetMatchOutcomeState() {
  arena.winner = null;
  arena.isDraw = false;
  arena.endGraceTimer = 0;
}

function resolveMatchEndIfNeeded(dt) {
  if (!arena.isRunning || arena.winner || arena.isDraw) return;
  if (!Array.isArray(fighters) || fighters.length === 0) return;

  const aliveFighters = fighters.filter(f => !f.isClone && !f.isSummon && !f.ownerId && isFighterAlive(f));

  // Cả 2 cùng chết (hoặc không còn ai sống) -> Hòa
  if (aliveFighters.length === 0) {
    arena.isDraw = true;
    arena.winner = "draw";
    arena.endGraceTimer = 0;
    arena.isRunning = false;
    return;
  }

  // Chỉ còn 1 đấu sĩ sống -> mở cửa sổ 2s chờ xem bên kia có chết theo không
  if (aliveFighters.length === 1) {
    if (arena.endGraceTimer <= 0) {
      arena.endGraceTimer = END_GRACE_DURATION;
    } else {
      arena.endGraceTimer = Math.max(0, arena.endGraceTimer - dt);
    }

    // Hết 2s mà đấu sĩ còn lại vẫn sống -> xác định người thắng
    if (arena.endGraceTimer === 0) {
      const stillAlive = fighters.filter(f => !f.isClone && !f.isSummon && !f.ownerId && isFighterAlive(f));
      if (stillAlive.length === 0) {
        arena.isDraw = true;
        arena.winner = "draw";
      } else {
        arena.isDraw = false;
        arena.winner = stillAlive[0];
      }
      arena.isRunning = false;
    }
    return;
  }

  // Nếu cả 2 còn sống (ví dụ được hồi sinh trong khoảng thời gian chờ) -> hủy đếm ngược 2s
  arena.endGraceTimer = 0;
}

function spawnFighters() {
  if (typeof createFighterRandom !== "function") {
    console.warn("createFighterRandom chưa được định nghĩa. Kiểm tra characters.js.");
    fighters = [];
    return;
  }

  try {
    const selected = Array.isArray(window.SELECTED_FIGHTERS) && window.SELECTED_FIGHTERS.length >= 2
      ? window.SELECTED_FIGHTERS.slice(0, 2)
      : ["flare", "aqua"];

    const f1 = createFighterRandom(selected[0], arena, []);
    f1.side = "left";

    const f2 = createFighterRandom(selected[1], arena, [f1]);
    f2.side = f1.side === "left" ? "right" : "left";

    fighters = [f1, f2];

    fighters.forEach(f => {
      callFighterHook(f, "physics.onInit", arena);
      callFighterHook(f, "render.onInit", arena);
      callFighterHook(f, "hud.onInit", arena);
    });

    if (fighters[0] && fighters[1]) {
      fighters[0].aimAngle = Math.atan2(fighters[1].y - fighters[0].y, fighters[1].x - fighters[0].x);
      fighters[1].aimAngle = Math.atan2(fighters[0].y - fighters[1].y, fighters[0].x - fighters[1].x);
    }

    resetMatchOutcomeState();
    arena.floatingTexts = [];
    arena.projectiles = [];
    arena.deathParticles = [];
    arena.openingCharge = false;
    arena.izanagiFreezeTimer = 0;
    arena.izanagiFreezeDuration = 0;
    arena.izanagiFreezeOwnerId = null;
  } catch (err) {
    console.error("Lỗi khi tạo đấu sĩ:", err);
    fighters = [];
  }
}

function drawOctagon(cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = (Math.PI / 4) * i + Math.PI / 8;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}


const arenaThemes={
 cosmic:['#060914','#172a49','#263c60','#101827','#facc15','#93c5fd'],
 neon:['#09051b','#29144b','#31265b','#100d27','#22d3ee','#e879f9'],
 water:['#061923','#10425a','#235c75','#102c45','#67e8f9','#bae6fd'],
 forest:['#07140e','#173b2d','#304b36','#10251c','#86efac','#d9f99d'],
 lava:['#180907','#492019','#57332a','#25100e','#fb923c','#fde68a'],
 classic:['#121622','#121622','#232b42','#232b42','#facc15','#94a3b8']
};
let arenaBackground=null, arenaBackgroundKey='';
function drawArenaBase(){
  if(!ctx||!canvas)return;
  arena.width=canvas.width;arena.height=canvas.height;arena.cx=arena.width/2;arena.cy=arena.height/2;
  const theme=arena.visual.theme, key=[theme,arena.width,arena.height,arena.radius].join(':');
  if(key!==arenaBackgroundKey){
    const c=document.createElement('canvas');c.width=arena.width;c.height=arena.height;
    const g=c.getContext('2d'), [dark,light,floor,edge,accent,secondary]=arenaThemes[theme]||arenaThemes.cosmic;
    const x=arena.cx,y=arena.cy,r=arena.radius;
    const poly=(radius)=>{g.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4+Math.PI/8;g[i?'lineTo':'moveTo'](x+Math.cos(a)*radius,y+Math.sin(a)*radius);}g.closePath();};
    let grad=g.createRadialGradient(x,y,30,x,y,Math.max(c.width,c.height)*.65);grad.addColorStop(0,light);grad.addColorStop(1,dark);g.fillStyle=grad;g.fillRect(0,0,c.width,c.height);
    if(theme!=='classic'){
      g.fillStyle=secondary;for(let i=0;i<90;i++){let px=(i*137.508%360)/360*c.width,py=(i*97.31%360)/360*c.height;g.globalAlpha=.08+(i%5)*.055;g.beginPath();g.arc(px,py,1+i%3*.6,0,Math.PI*2);g.fill();}g.globalAlpha=1;
      poly(r+13);g.strokeStyle=accent+'33';g.lineWidth=12;g.stroke();poly(r+8);g.lineWidth=1;g.stroke();
    }
    poly(r);grad=g.createRadialGradient(x,y,0,x,y,r);grad.addColorStop(0,floor);grad.addColorStop(1,edge);g.fillStyle=grad;g.fill();
    g.save();poly(r);g.clip();g.strokeStyle=secondary+'18';g.lineWidth=1;
    for(let i=-8;i<=8;i++){g.beginPath();g.moveTo(x+i*32,y-r);g.lineTo(x+i*32,y+r);g.moveTo(x-r,y+i*32);g.lineTo(x+r,y+i*32);g.stroke();}
    for(const rr of [48,105,175]){g.beginPath();g.arc(x,y,rr,0,Math.PI*2);g.strokeStyle=secondary+'30';g.stroke();}
    for(let i=0;i<8;i++){let a=i*Math.PI/4;g.beginPath();g.moveTo(x+Math.cos(a)*105,y+Math.sin(a)*105);g.lineTo(x+Math.cos(a)*220,y+Math.sin(a)*220);g.stroke();}g.restore();
    poly(r);g.strokeStyle=accent;g.lineWidth=4;g.stroke();poly(r-7);g.strokeStyle=accent+'55';g.lineWidth=1;g.stroke();
    arenaBackground=c;arenaBackgroundKey=key;
  }
  ctx.drawImage(arenaBackground,0,0);ctx.save();ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.font='bold 18px Arial';ctx.fillStyle='#facc15';ctx.fillText(`⏱ ${arena.elapsedSec.toFixed(1)}s`,arena.cx,32);ctx.restore();
}

function drawScene(dt) {
  if (!ctx || !canvas) return;

  drawArenaBase();

  const renderer = getRendererApi();
  if (renderer && typeof renderer.renderScene === "function") {
    renderer.renderScene({ ctx, canvas, arena, fighters, dt, callFighterHook });
  }
}

function gameLoop(now) {
  const rawDt = (now - lastTime) / 1000;
  const dt = Math.max(0, Math.min(0.05, rawDt));
  lastTime = now;

  if(arena.isRunning) fighters.forEach(f => callFighterHook(f, "physics.onPrePhysics", arena, dt));

  if (typeof updatePhysics === "function") {
    updatePhysics(fighters, arena, dt);
  }

  if(arena.isRunning) fighters.forEach(f => callFighterHook(f, "physics.onPostPhysics", arena, dt));

  if(arena.isRunning || arena.winner || arena.isDraw) updateDeadEntityCleanup(fighters,arena,dt);
  resolveMatchEndIfNeeded(dt);
  if(arena.isRunning && arena.elapsedSec>=180){ arena.isDraw=true;arena.winner="draw";arena.isRunning=false;arena.endGraceTimer=0;}
  const map=document.getElementById("arenaTheme"); if(map)map.disabled=arena.isRunning || (arena.elapsedSec>0&&!arena.winner);
  const info=document.getElementById("environmentInfo");if(info)info.textContent=SLIME_ENV[arena.visual.theme]?.description||SLIME_ENV.classic.description;
  const count=document.getElementById('entityCount');
  if(count){const temporary=fighters.filter(isTemporaryFighterEntity);const text=`Triệu hồi sống: ${temporary.filter(f=>f.hp>0).length} · Đang tan: ${temporary.filter(f=>f.hp<=0).length}`;if(count.textContent!==text)count.textContent=text;}
  if (typeof window.syncFighterPicker === "function") window.syncFighterPicker();

  drawScene(dt);
  requestAnimationFrame(gameLoop);
}

const btnStart = document.getElementById("btnStart");
const btnPause = document.getElementById("btnPause");
const btnReset = document.getElementById("btnReset");

if (btnStart) {
  btnStart.addEventListener("click", () => {
    const hasFinishedMatch = Boolean(arena.winner) || arena.isDraw;
    const isFreshMatch = hasFinishedMatch || arena.elapsedSec === 0;
    if (hasFinishedMatch) {
      arena.elapsedSec = 0;
      spawnFighters();
    }
    if (isFreshMatch) {
      arena.openingCharge = true;
    }
    arena.isRunning = true;
  });
}

if (btnPause) {
  btnPause.addEventListener("click", () => {
    arena.isRunning = false;
  });
}

if (btnReset) {
  btnReset.addEventListener("click", () => {
    arena.isRunning = false;
    arena.elapsedSec = 0;
    spawnFighters();
  });
}

window.arena = arena;
window.getFighters = () => fighters;
window.spawnFighters = spawnFighters;

spawnFighters();
requestAnimationFrame(now => {
  lastTime = now;
  gameLoop(now);
});