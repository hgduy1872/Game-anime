// All damage uses one elemental table. Environment locked during a match.
const SLIME_ELEMENTS={fire:'Lửa',water:'Nước',grass:'Cỏ'};
const SLIME_MATRIX={fire:{fire:.95,water:.8,grass:1.25},water:{fire:1.25,water:.95,grass:.8},grass:{fire:.8,water:1.25,grass:.95}};
const SLIME_ENV={classic:{description:'Trung tính · Không buff'},lava:{description:'Nham thạch · Lửa +10% sát thương',element:'fire',damage:1.1},water:{description:'Hồ thủy tinh · Nước +15% hồi MP',element:'water',mana:1.15},forest:{description:'Rừng linh lực · Cỏ hồi thêm 1% HP / 3s',element:'grass',heal:.01/3}};
function slimeMultiplier(a,b){return SLIME_MATRIX[a]?.[b]??1;}
function slimeEnvironmentDamage(f,a){const e=SLIME_ENV[a.visual?.theme];return f&&e?.element===f.element?e.damage??1:1;}
function slimeEnvironmentTick(f,a,dt){const e=SLIME_ENV[a.visual?.theme];if(e?.element!==f.element)return;if(e.mana)f.mp=Math.min(f.maxMp,f.mp+f.mpRegen*(e.mana-1)*dt);if(e.heal)f.hp=Math.min(f.maxHp,f.hp+f.maxHp*e.heal*dt);}
function slimeShot(f,t,a,damage,opts={}){const angle=Math.atan2(t.y-f.y,t.x-f.x), speed=opts.speed??5; a.projectiles.push({type:'linear',ownerId:f.id,side:f.side,source:f,x:f.x+Math.cos(angle)*(f.radius+5),y:f.y+Math.sin(angle)*(f.radius+5),vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,angle,radius:opts.radius??9,damage,life:2.3,sweptHit:true,color:f.color,...opts});f.attackFlash=.2;}
function slimeEnemy(f,all){return all.filter(t=>t.hp>0&&t.side!==f.side).sort((a,b)=>getDistance(f,a)-getDistance(f,b))[0];}
function slimeHeal(f,amount,a){const old=f.hp;f.hp=Math.min(f.maxHp,f.hp+amount);if(f.hp-old>.1)addFloatingText(a,f.x,f.y-f.radius-20,'+'+Math.round(f.hp-old),'#a3e635');}
