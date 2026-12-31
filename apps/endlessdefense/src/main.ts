import { engineAddress, type Flyby, openFlyby } from "@flyby/sdk";
import { able, whyNot } from "../../buttons.ts";
import { GATEWAY } from "../../gateway.ts";
import { keysFor } from "../../lent.ts";
import { Trip } from "./trip.ts";

const $ = (id: string) => document.getElementById(id)!;
const say = (t: string) => { $("notice").textContent = t; };

// Bootstrap must never dead-end the page: if the session config or the
// browser's stored keys are unavailable, practice mode still works and
// says so plainly.
let contracts: any = null, flyby: Flyby | null = null, trip: Trip | null = null;
let practiceWhy = "";
try {
  const r = await fetch("app.json");
  if (!r.ok) throw new Error(`app.json ${r.status}`);
  contracts = await r.json();
} catch (e) { console.warn(e); practiceWhy = "Session config missing — practice mode, score stays local."; }
if (contracts) {
  flyby = await openFlyby(GATEWAY, { expect: contracts }).catch((e) => { console.warn(e); return null; });
  if (flyby) {
    try {
      const { owner, player } = keysFor(contracts.home);
      trip = new Trip(flyby, contracts, owner, player);
      flyby.follow({ contracts: [engineAddress(contracts.app)], take() {} });
    } catch (e) {
      flyby = null;
      practiceWhy = `${whyNot(e)} Practice mode is available meanwhile.`;
    }
  } else practiceWhy = "Can't reach the session — practice mode, score stays local.";
}

// ---------- Endless tower defense ----------
// Client simulates the field in realtime; the Flyby session contract
// holds gold/lives/score, validates builds and settles every wave.
const cv = $("field") as HTMLCanvasElement, ctx = cv.getContext("2d")!;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const towerImg = new Image(); towerImg.src = "tower.webp";
const enemyImg = new Image(); enemyImg.src = "enemy.webp";
const bossImg = new Image(); bossImg.src = "boss.webp";
// Native sprite facing: the enemy art faces left, the boss art faces
// right. Sprites are mirrored whenever travel direction disagrees.
const NATIVE_FACE = [-1, -1, -1, 1];
// H carries 130px of headroom above the top pads so a tower sprite
// (idle top ≈ pad-93, turret aiming straight up ≈ pad-169 at max level)
// never clips the canvas top; right pads sit at x=840 so the barrel
// (extent ≈113) stays inside W when aiming right.
const W = 960, H = 810;
const PATH = [[-50,260],[310,260],[310,495],[650,495],[650,280],[1010,280]] as const;
// Pads sit at strategic points, not on a grid: inside/outside each
// bend so one tower covers two path segments, spread early/mid/late.
// Verified geometry: min inter-pad 152px (tap radius 66, pad ellipse
// 104 wide — no overlap, no ambiguous taps), path distance 85-140px,
// and a ★3 sprite stays inside the canvas on every pad (top margin
// 6px aiming straight up, left 12, right 32, bottom 136).
const PADS = [[125,175],[305,175],[190,385],[230,585],[410,400],[555,355],[420,630],[575,630],[560,190],[775,180],[815,420]] as const;
const KINDS = [
  { name:"Blaster", cost:40, range:190, dmg:9,  rate:.42, tint:"none",                 splash:0,  slow:0 },
  { name:"Frost",   cost:60, range:175, dmg:4,  rate:.7,  tint:"hue-rotate(55deg) saturate(1.6)", splash:0, slow:.55 },
  { name:"Cannon",  cost:90, range:215, dmg:30, rate:1.25,tint:"hue-rotate(-55deg) saturate(1.8)", splash:70, slow:0 },
];
// Upgrade stats by star level (1-3, hard cap). Damage and range
// already scaled before; fire rate, slow and splash now scale too.
// Cost stays the contract's flat 60 gold per upgrade.
const MAX_LEVEL = 3, UPGRADE_COST = 60;
const DMG_MULT = [1, 1.8, 2.6], RANGE_MULT = [1, 1.12, 1.24];
const RATE_MULT = [1, .92, .85];            // cooldown multiplier (lower = faster)
const SLOW_MS = [1400, 1750, 2100];         // Frost slow duration
const SPLASH_MULT = [1, 1.2, 1.4];          // Cannon splash radius
const LEVEL_W = [137, 154, 174];            // sprite width per level
const LEVEL_GLOW = ["", "#f59e0b", "#facc15"];
const dmgOf = (kind:number, level:number) => KINDS[kind]!.dmg * DMG_MULT[level-1]!;
const rangeOf = (kind:number, level:number) => KINDS[kind]!.range * RANGE_MULT[level-1]!;
type Tower = { pad:number; kind:number; level:number; cool:number; angle:number; recoil:number; flash:number; rangeUntil:number };
type Enemy = { d:number; hp:number; max:number; speed:number; kind:number; slowUntil:number; x:number; y:number; lane:number; face:number };
type Shot = { x:number; y:number; px:number; py:number; target:Enemy; tx:number; ty:number; kind:number; dmg:number; age:number; splash:number; slowMs:number };
type Fx = { x:number; y:number; r:number; max:number; age:number; ttl:number; color:string };
let towers: Tower[] = [], enemies: Enemy[] = [], shots: Shot[] = [], effects: Fx[] = [];
let selKind = 0, entered = false, localMode = false;
// busy serializes every async action (build, upgrade, settle, enter,
// commit, home) so a double tap or a tap during settlement can never
// double-spend, over-level a tower, or start a wave on stale state.
let busy = true; // until the initial session check finishes
let lentBlocked = false, canHome = false;
let wave = 1, lives = 20, gold = 140, score = 0, difficulty = 1;
// The contract's total never resets (Stellar's never-goes-down rule);
// the HUD shows this run's score above the total at run start.
let scoreBase = 0;
let running = false, spawning = 0, spawnTimer = 0, kills = 0, leaked = 0, lastLeak = 0, lastFlawless = false;
let shake = 0, hoverPad = -1, lastLeft = -1;
// Game clock for slows: pauses with the tab instead of expiring in
// wall-clock time while requestAnimationFrame is suspended.
let gameNow = 0;

function waveSize(w:number,d:number){ return 6 + w*2 + d*3; }
function posAt(d:number){
  let left = d;
  for(let i=0;i<PATH.length-1;i++){
    const [x1,y1]=PATH[i]!, [x2,y2]=PATH[i+1]!;
    const len = Math.hypot(x2-x1,y2-y1);
    if(left<=len) return { x:x1+(x2-x1)*left/len, y:y1+(y2-y1)*left/len, dx:(x2-x1)/len, dy:(y2-y1)/len };
    left -= len;
  }
  return { x:1010, y:280, dx:1, dy:0 };
}
function place(e:Enemy){
  const p=posAt(e.d); e.x=p.x-p.dy*e.lane; e.y=p.y+p.dx*e.lane;
  // Face the way we walk; on vertical segments keep the last
  // horizontal facing instead of snapping.
  if(p.dx>.1) e.face=1; else if(p.dx<-.1) e.face=-1;
}
const PATH_LEN = (()=>{let s=0;for(let i=0;i<PATH.length-1;i++)s+=Math.hypot(PATH[i+1]![0]-PATH[i]![0],PATH[i+1]![1]-PATH[i]![1]);return s;})();

// The contract tracks gold/towers count but not where towers stand,
// so the field is kept in this browser: a refresh mid-run restores
// the same towers instead of stranding spent gold with an empty field.
const SAVE_KEY = contracts ? `endless-defense ${contracts.home}` : "";
function saveLocal(){
  if(localMode || !SAVE_KEY) return;
  try{ localStorage.setItem(SAVE_KEY, JSON.stringify({
    towers: towers.map(t=>({pad:t.pad,kind:t.kind,level:t.level})),
    scoreBase, wave, difficulty,
  })); }catch{ /* storage full/blocked: resume just won't restore */ }
}
function loadLocal(): { towers:{pad:number,kind:number,level:number}[], scoreBase:number, wave:number, difficulty:number } | null {
  if(!SAVE_KEY) return null;
  try{
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null");
    if(!s || !Array.isArray(s.towers)) return null;
    const seen = new Set<number>();
    for(const t of s.towers){
      if(!Number.isInteger(t.pad) || t.pad<0 || t.pad>=PADS.length || seen.has(t.pad)) return null;
      if(!Number.isInteger(t.kind) || t.kind<0 || t.kind>2) return null;
      if(!Number.isInteger(t.level) || t.level<1 || t.level>MAX_LEVEL) return null;
      seen.add(t.pad);
    }
    return s;
  }catch{ return null; }
}
function clearSave(){ try{ if(SAVE_KEY) localStorage.removeItem(SAVE_KEY); }catch{ /* ignore */ } }

function hud(){
  if(!entered){
    for(const id of ["wave","lives","gold","score"]) $(id).textContent = "–";
    return;
  }
  $("wave").textContent = String(wave); $("lives").textContent = String(lives);
  $("gold").textContent = String(gold); $("score").textContent = String(score);
}
function enable(ids:string[]){
  for(const b of document.querySelectorAll("button"))
    able(b, b.classList.contains("kind") || ids.includes(b.id));
}
const ic=(n:string)=>`<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
function refreshButtons(){
  let ids: string[] = [];
  if(!busy){
    if(entered) ids = localMode ? ["over","waveBtn"] : ["over","waveBtn","commit","home"];
    else if(lentBlocked) ids = ["home"];
    else ids = canHome ? ["over","home"] : ["over"];
  }
  enable(ids);
  $("waveBtn").innerHTML = ic("waves") + (running ? `Wave ${wave} running…` : `Start wave ${wave}`);
  $("over").innerHTML = entered ? ic("rotate")+"Restart run" : ic("play")+"Enter & start run";
  ($("difficulty") as HTMLSelectElement).disabled = busy || running;
}
for(const b of document.querySelectorAll(".kind")) b.addEventListener("click",()=>{
  selKind = Number(b.getAttribute("data-kind"));
  for(const x of document.querySelectorAll(".kind")) x.classList.toggle("on", x===b);
});
$("difficulty").addEventListener("change",()=>{
  if(entered) say("Difficulty applies to the next run — Restart to use it.");
});

function spawn(){
  // AI director: leaked last wave -> more runners; flawless -> more brutes.
  const r = Math.random();
  const runnerP = lastLeak>0 ? .42 : .25, bruteP = lastFlawless ? .34 : .18;
  let kind = 0; // 0 grunt 1 runner 2 brute 3 boss
  if(wave%5===0 && spawning===1) kind=3;
  else if(r<runnerP) kind=1; else if(r<runnerP+bruteP) kind=2;
  // Tuned by headless simulation of this exact loop (greedy spend,
  // several seeds): at 20×1.21 every difficulty was flawless to ~wave
  // 15-20 and gold saturated once towers maxed. 24×1.25 makes the
  // wave-5 boss the first real threat on Normal/Hard, first leaks
  // ~wave 5-10 Normal / ~19 Easy, game over ~wave 18-22.
  const hpBase = 24*Math.pow(1.25,wave-1)*(1+difficulty*.55);
  const mult = [1,.55,3.1,16][kind]!, spd = [46,86,30,24][kind]!*(1+wave*.012)*(1+difficulty*.12);
  const e:Enemy={ d:0, hp:hpBase*mult, max:hpBase*mult, speed:spd, kind, slowUntil:0, x:-50, y:260,
    lane: kind===3?0:(Math.random()*2-1)*15, face:1 };
  place(e); enemies.push(e);
  return spd;
}
function fx(x:number,y:number,max:number,color:string,ttl=.45){
  if(!reduced) effects.push({x,y,r:6,max,age:0,ttl,color});
}
let last = performance.now();
function step(now:number){
  const dt = Math.min(.05,(now-last)/1000); last = now;
  // Flash/recoil always decay, even between waves, so a tower never
  // looks frozen mid-shot once the wave ends.
  for(const t of towers){ t.recoil=Math.max(0,t.recoil-dt*6); t.flash=Math.max(0,t.flash-dt*13); }
  for(const f of effects){ f.age+=dt; f.r=6+(f.max-6)*Math.min(1,f.age/f.ttl); }
  effects=effects.filter(f=>f.age<f.ttl);
  if(running){
    gameNow += dt*1000;
    if(spawning>0){ spawnTimer-=dt; if(spawnTimer<=0){
      // stagger by speed so each enemy enters ~64px behind the previous
      const spd=spawn(); spawning--;
      spawnTimer=Math.min(1.8,Math.max(.72,64/spd));
    } }
    // Advance front-first; nobody passes or piles onto the enemy
    // ahead (slows, corners), and nobody is pushed backwards.
    const sorted=[...enemies].sort((a,b)=>b.d-a.d);
    for(let i=0;i<sorted.length;i++){
      const e=sorted[i]!;
      const slowed = gameNow<e.slowUntil;
      let nd = e.d + e.speed*(slowed?.45:1)*dt;
      if(i>0){
        const gap=sorted[i-1]!.kind===3?88:52;
        nd = Math.min(nd, Math.max(e.d, sorted[i-1]!.d-gap));
      }
      e.d = nd;
    }
    for(const e of enemies) place(e);
    for(const t of towers){
      t.cool-=dt;
      const [px,py]=PADS[t.pad]!, K=KINDS[t.kind]!;
      const pivotY=py-56, range=rangeOf(t.kind,t.level);
      const cand=enemies.filter(e=>e.hp>0&&Math.hypot(e.x-px,e.y-pivotY)<=range);
      // First (furthest along) — except Frost, which prefers a target
      // that isn't already slowed so the slow spreads.
      cand.sort((a,b)=> t.kind===1
        ? (Number(gameNow<a.slowUntil)-Number(gameNow<b.slowUntil)) || (b.d-a.d)
        : b.d-a.d);
      const target=cand[0];
      const want=target?Math.atan2((target.y-30)-pivotY,target.x-px)
        :(reduced?-.15:Math.sin(now/1600+t.pad*1.7)*.45-.1);
      let diff=want-t.angle;
      while(diff>Math.PI)diff-=Math.PI*2; while(diff<-Math.PI)diff+=Math.PI*2;
      t.angle+=Math.max(-dt*7,Math.min(dt*7,diff));
      if(target&&t.cool<=0&&Math.abs(diff)<.35){
        t.cool=K.rate*RATE_MULT[t.level-1]!; t.recoil=1; t.flash=1;
        const mx=px+Math.cos(t.angle)*74, my=pivotY+Math.sin(t.angle)*74;
        shots.push({x:mx,y:my,px:mx,py:my,target,tx:target.x,ty:target.y-30,
          kind:t.kind,dmg:dmgOf(t.kind,t.level),age:0,
          splash:K.splash*SPLASH_MULT[t.level-1]!,slowMs:SLOW_MS[t.level-1]!});
      }
    }
    // projectiles fly, then damage lands; a shot whose target died or
    // leaked mid-flight keeps going to the last point, then vanishes
    // (age cap guarantees nothing can hang in the air)
    for(const sh of shots){
      const K=KINDS[sh.kind]!;
      sh.age+=dt; if(sh.age>2.5){ sh.dmg=-1; continue; }
      if(sh.target.hp>0&&sh.target.d<PATH_LEN){ sh.tx=sh.target.x; sh.ty=sh.target.y-30; }
      sh.px=sh.x; sh.py=sh.y;
      const dx=sh.tx-sh.x, dy=sh.ty-sh.y, dist=Math.hypot(dx,dy), stepBy=640*dt;
      if(dist<=Math.max(stepBy,14)){
        sh.x=sh.tx; sh.y=sh.ty;
        const hit=(e:Enemy)=>{ e.hp-=sh.dmg; if(K.slow)e.slowUntil=gameNow+sh.slowMs; };
        if(sh.splash){
          enemies.filter(e=>e.hp>0&&Math.hypot(e.x-sh.tx,(e.y-30)-sh.ty)<=sh.splash).forEach(hit);
          fx(sh.tx,sh.ty,sh.splash,"#fb923c",.35);
        }
        else if(sh.target.hp>0) hit(sh.target);
        sh.dmg=-1; // arrived
      }else{ sh.x+=dx/dist*stepBy; sh.y+=dy/dist*stepBy; }
    }
    shots=shots.filter(sh=>sh.dmg>=0);
    const dead=enemies.filter(e=>e.hp<=0); kills+=dead.length;
    for(const e of dead) fx(e.x,e.y-30,e.kind===3?90:44,e.kind===3?"#f87171":"#fde68a",.5);
    const out=enemies.filter(e=>e.hp>0&&e.d>=PATH_LEN);
    leaked+=out.length;
    if(out.length){ if(!reduced)shake=7; fx(928,280,64,"#f87171",.6); }
    enemies=enemies.filter(e=>e.hp>0&&e.d<PATH_LEN);
    const left=spawning+enemies.length;
    if(left!==lastLeft){
      lastLeft=left;
      $("banner").textContent = wave%5===0 ? `BOSS WAVE ${wave} — ${left} left` : `WAVE ${wave} — ${left} left`;
    }
    // Settlement waits for any in-flight action (build/commit/home)
    // so it can never race a spend or a restart.
    if(spawning===0&&enemies.length===0&&!busy) void settleWave();
  }
  draw(now);
  requestAnimationFrame(step);
}
async function settleWave(){
  running=false; busy=true; refreshButtons();
  // Wave over (or game over): nothing stays frozen in the air.
  shots=[]; for(const t of towers){ t.flash=0; t.recoil=0; }
  const prevWave=wave, k=kills, l=leaked;
  let ok=true;
  try{
    if(localMode){
      lives=Math.max(0,lives-l);
      gold+=k*(4+Math.floor(wave/5))+20+wave*2;
      score+=k*10*(difficulty+1)+wave*25+(l===0?50:0);
      if(lives>0)wave++;
    }else{
      await trip!.waveClear(BigInt(k),BigInt(l));
      const s:any = await refreshRecord().catch(()=>null);
      // wave_clear silently no-ops on a finished/unstarted record;
      // a settled wave always advances the wave or ends the run.
      if(!s || (wave===prevWave && lives>0)) ok=false;
    }
  }catch(e){ ok=false; say(whyNot(e)); }
  kills=0; leaked=0; lastLeft=-1;
  if(ok){
    lastLeak=l; lastFlawless=l===0;
    $("banner").textContent = lives<=0 ? `GAME OVER — survived to wave ${prevWave}, score ${score}`
      : lastFlawless ? `Wave ${prevWave} flawless! AI director sends brutes…`
      : lastLeak>0 ? `${lastLeak} leaked — AI director sends runners…` : "";
    say(lives<=0 ? (localMode ? "Run over. Restart to play again." : "Commit your score to Stellar, then start a new run.")
      : "Build or upgrade, then start the next wave. It never ends.");
    saveLocal();
  }else{
    $("banner").textContent = "Wave not settled";
    say("That wave didn't settle on the session, so nothing was paid. Start it again to retry.");
  }
  busy=false; hud(); refreshButtons();
}
async function refreshRecord(): Promise<any> {
  if(!trip) return null;
  const s:any = await trip.record(); if(!s) return null;
  score=Math.max(0,Number(s.total)-scoreBase);
  wave=Math.max(1,Number(s.wave)); lives=Number(s.lives);
  gold=Number(s.gold); difficulty=Number(s.difficulty);
  ($("difficulty") as HTMLSelectElement).value=String(difficulty);
  hud();
  if(Number(s.finished)) $("banner").textContent=`GAME OVER — score ${score}`;
  return s;
}
function draw(now:number){
  ctx.save();
  if(shake>0){ ctx.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake); shake*=.82; if(shake<.4)shake=0; }
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,"#0b1226"); g.addColorStop(.6,"#101c33"); g.addColorStop(1,"#0a0f1e");
  ctx.fillStyle=g; ctx.fillRect(-12,-12,W+24,H+24);
  for(let i=0;i<110;i++){ ctx.fillStyle=i%6?"#ffffff22":"#7dd3fc44"; ctx.fillRect((i*173)%W,(i*97)%(H-30),2,2); }
  // path
  ctx.lineCap="round"; ctx.lineJoin="round";
  ctx.strokeStyle="#1e293b"; ctx.lineWidth=76; path(); ctx.stroke();
  ctx.strokeStyle="#334155"; ctx.lineWidth=62; path(); ctx.stroke();
  ctx.strokeStyle="#f59e0b88"; ctx.lineWidth=3; ctx.setLineDash([16,20]); ctx.lineDashOffset=reduced?0:-now/28; path(); ctx.stroke(); ctx.setLineDash([]);
  // The keep at the path's end, drawn — no emoji on the field.
  ctx.fillStyle="#334155"; ctx.fillRect(908,246,40,34);
  ctx.fillRect(904,234,12,46); ctx.fillRect(940,234,12,46);
  ctx.fillStyle="#475569"; ctx.fillRect(904,228,12,8); ctx.fillRect(940,228,12,8);
  ctx.fillStyle="#0b1220"; ctx.fillRect(922,260,12,20);
  ctx.strokeStyle="#94a3b8"; ctx.lineWidth=2;
  ctx.beginPath(); ctx.moveTo(928,246); ctx.lineTo(928,222); ctx.stroke();
  ctx.fillStyle="#f59e0b"; ctx.beginPath();
  ctx.moveTo(928,222); ctx.lineTo(944,227); ctx.lineTo(928,233); ctx.closePath(); ctx.fill();
  // pads + towers
  PADS.forEach(([x,y],i)=>{
    const t=towers.find(t=>t.pad===i);
    if(!t){
      const pulse=reduced?.6:.45+.35*Math.sin(now/380+i);
      ctx.strokeStyle=`rgba(34,211,238,${pulse})`; ctx.lineWidth=3;
      ctx.beginPath(); ctx.ellipse(x,y,52,20,0,0,7); ctx.stroke();
      ctx.fillStyle="#22d3ee22"; ctx.fill();
      ctx.fillStyle="#a5f3fc"; ctx.font="800 22px system-ui"; ctx.fillText("+",x,y+7);
    }else{
      const K=KINDS[t.kind]!;
      // Range ring only for the hovered / just-built tower, so eleven
      // overlapping circles don't bury the field.
      if(i===hoverPad || now<t.rangeUntil){
        ctx.strokeStyle=["#ffffff2e","#f59e0b55","#facc1566"][t.level-1]!; ctx.lineWidth=Math.max(1.5,t.level);
        ctx.beginPath(); ctx.arc(x,y,rangeOf(t.kind,t.level),0,7); ctx.stroke();
      }
      if(t.level>1){ // upgrade glow ring under the tower
        ctx.save(); ctx.shadowColor=LEVEL_GLOW[t.level-1]!; ctx.shadowBlur=18*t.level;
        ctx.strokeStyle=LEVEL_GLOW[t.level-1]!; ctx.lineWidth=3;
        ctx.beginPath(); ctx.ellipse(x,y+12,58+t.level*6,17+t.level*2,0,0,7); ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle="#000a"; ctx.beginPath(); ctx.ellipse(x,y+10,54,15,0,0,7); ctx.fill();
      if(towerImg.complete&&towerImg.naturalWidth){
        const iw=towerImg.naturalWidth, ih=towerImg.naturalHeight;
        const w=LEVEL_W[t.level-1]!, h=w*ih/iw, top=y+16-h, pivotY=y-56;
        const pivX=iw*.36, pivY=ih*.30, split=ih*.40;
        ctx.save(); ctx.filter=(K.tint==="none"?"":K.tint+" ")+["","brightness(1.12) saturate(1.25)","brightness(1.25) saturate(1.5)"][t.level-1]!;
        // static base (below the turret split)
        ctx.drawImage(towerImg,0,split,iw,ih-split,x-w/2,top+h*split/ih,w,h*(ih-split)/ih);
        // turret top rotates to aim, recoils on fire; mirrored when aiming left
        ctx.save();
        ctx.translate(x,pivotY); ctx.rotate(t.angle);
        if(Math.cos(t.angle)<0) ctx.scale(1,-1);
        ctx.translate(-t.recoil*8,0);
        ctx.drawImage(towerImg,0,0,iw,split+ih*.06,-w*pivX/iw,-h*pivY/ih,w,h*(split+ih*.06)/ih);
        ctx.restore();
        // muzzle flash
        if(t.flash>0){
          const mx=x+Math.cos(t.angle)*78, my=pivotY+Math.sin(t.angle)*78;
          ctx.globalAlpha=t.flash;
          ctx.fillStyle="#fff7cc"; ctx.beginPath(); ctx.arc(mx,my,13*t.flash+4,0,7); ctx.fill();
          ctx.strokeStyle=["#fde68a","#67e8f9","#fb923c"][t.kind]!; ctx.lineWidth=4; ctx.lineCap="round";
          for(let i=0;i<4;i++){ const a=t.angle+(i-1.5)*.5;
            ctx.beginPath(); ctx.moveTo(mx,my);
            ctx.lineTo(mx+Math.cos(a)*30*t.flash,my+Math.sin(a)*30*t.flash); ctx.stroke(); }
          ctx.globalAlpha=1;
        }
        ctx.restore();
      }
      ctx.fillStyle="#0b1226cc";
      ctx.beginPath(); ctx.roundRect(x-34,y+20,68,24,12); ctx.fill();
      ctx.font="900 18px system-ui";
      for(let i=0;i<MAX_LEVEL;i++){
        ctx.fillStyle=i<t.level?(t.level===MAX_LEVEL?"#facc15":"#fde68a"):"#475569";
        ctx.fillText(i<t.level?"★":"☆",x+(i-1)*21,y+38);
      }
    }
  });
  // enemies
  for(const e of [...enemies].sort((a,b)=>a.y-b.y)){
    const img=e.kind===3?bossImg:enemyImg;
    const eh=[80,66,114,152][e.kind]!, ew=eh*img.naturalWidth/Math.max(1,img.naturalHeight);
    const bob=reduced?0:Math.abs(Math.sin(now/170+e.d/30))*4;
    ctx.fillStyle="#000a"; ctx.beginPath(); ctx.ellipse(e.x,e.y+8,ew*.42,9,0,0,7); ctx.fill();
    if(img.complete&&img.naturalWidth){
      ctx.save();
      // runner/brute are tint+scale variants; the boss has its own art
      if(gameNow<e.slowUntil)ctx.filter="hue-rotate(120deg) saturate(2)";
      else if(e.kind===1)ctx.filter="hue-rotate(-35deg) saturate(1.7)";
      else if(e.kind===2)ctx.filter="brightness(.72) saturate(1.5)";
      // mirror so the sprite faces its direction of travel
      ctx.translate(e.x,0);
      if(e.face!==NATIVE_FACE[e.kind]) ctx.scale(-1,1);
      ctx.drawImage(img,-ew/2,e.y-eh+12-bob,ew,eh);
      ctx.restore();
    }
    const bw=Math.max(40,ew*.8);
    ctx.fillStyle="#1e293b"; ctx.fillRect(e.x-bw/2,e.y-eh-2-bob,bw,7);
    ctx.fillStyle=e.hp/e.max>.4?"#4ade80":"#f87171";
    ctx.fillRect(e.x-bw/2,e.y-eh-2-bob,bw*Math.max(0,e.hp/e.max),7);
  }
  for(const f of effects){
    ctx.globalAlpha=Math.max(0,1-f.age/f.ttl)*.8;
    ctx.strokeStyle=f.color; ctx.lineWidth=4;
    ctx.beginPath(); ctx.arc(f.x,f.y,f.r,0,7); ctx.stroke();
    ctx.globalAlpha=1;
  }
  for(const sh of shots){
    const col=["#fde68a","#67e8f9","#fb923c"][sh.kind]!;
    ctx.strokeStyle=col; ctx.globalAlpha=.55; ctx.lineWidth=sh.kind===2?7:4; ctx.lineCap="round";
    ctx.beginPath(); ctx.moveTo(sh.px,sh.py); ctx.lineTo(sh.x,sh.y); ctx.stroke();
    ctx.globalAlpha=1; ctx.fillStyle=col;
    ctx.beginPath(); ctx.arc(sh.x,sh.y,sh.kind===2?10:6,0,7); ctx.fill();
    ctx.fillStyle="#fff"; ctx.beginPath(); ctx.arc(sh.x,sh.y,sh.kind===2?5:3,0,7); ctx.fill();
  }
  ctx.restore();
}
function path(){ ctx.beginPath(); PATH.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y)); }
requestAnimationFrame(step);

function padAt(ev:PointerEvent|MouseEvent){
  const r=cv.getBoundingClientRect();
  const x=(ev.clientX-r.left)*W/r.width, y=(ev.clientY-r.top)*H/r.height;
  return PADS.findIndex(([px,py])=>Math.hypot(x-px,y-py)<66);
}
cv.addEventListener("mousemove",(ev)=>{ hoverPad=padAt(ev); });
cv.addEventListener("mouseleave",()=>{ hoverPad=-1; });
cv.addEventListener("click",async(ev)=>{
  if(busy) return;
  if(!entered){ say("Enter first, then build."); return; }
  if(lives<=0){ say("Run over — restart to build again."); return; }
  const pad=padAt(ev);
  if(pad<0) return;
  const t=towers.find(t=>t.pad===pad);
  if(t && t.level>=MAX_LEVEL){ say(`${KINDS[t.kind]!.name} is ★★★ max — dmg ${Math.round(dmgOf(t.kind,t.level))}, range ${Math.round(rangeOf(t.kind,t.level))}.`); return; }
  const cost=t?UPGRADE_COST:KINDS[selKind]!.cost;
  if(gold<cost){ say(`${t?`Upgrade to ★${t.level+1}`:KINDS[selKind]!.name} needs ${cost} gold.`); return; }
  busy=true; refreshButtons();
  try{
    if(!localMode){
      // The contract's build/upgrade return nothing and silently
      // refuse a spend they can't take (broke, finished, desync).
      // Sync first, spend, then verify the record actually moved
      // before touching the field — never a free tower.
      const before:any = await refreshRecord();
      if(gold<cost){ say(`Needs ${cost} gold — you have ${gold}.`); return; }
      if(t) await trip!.upgrade(); else await trip!.build(BigInt(selKind));
      const after:any = await refreshRecord();
      const applied = t
        ? after && Number(after.gold) <= Number(before?.gold ?? gold+cost)-cost
        : after && Number(after.towers) > Number(before?.towers ?? 0);
      if(!applied){ say("The session refused that spend, so nothing changed. Gold shown is the session's."); return; }
    } else gold-=cost;
    if(t){
      t.level++; t.rangeUntil=performance.now()+2500;
      say(`${KINDS[t.kind]!.name} ★${t.level} — dmg ${Math.round(dmgOf(t.kind,t.level))}, range ${Math.round(rangeOf(t.kind,t.level))}${t.level>=MAX_LEVEL?" (max)":""}.`);
    }else{
      towers.push({pad,kind:selKind,level:1,cool:0,angle:-.15,recoil:0,flash:0,rangeUntil:performance.now()+2500});
      say(`${KINDS[selKind]!.name} built.`);
    }
    saveLocal(); hud();
  }catch(e){ say(whyNot(e)); }
  finally{ busy=false; refreshButtons(); }
});
$("waveBtn").addEventListener("click",()=>{
  if(busy||running||$("waveBtn").ariaDisabled==="true") return;
  if(lives<=0){ say("Run over — start a new run."); return; }
  if(towers.length===0&&gold>=KINDS[0]!.cost){ say("Build at least one tower first."); return; }
  running=true; kills=0; leaked=0; enemies=[]; shots=[]; effects=[];
  spawning=waveSize(wave,difficulty); spawnTimer=.25; lastLeft=-1;
  $("banner").textContent = wave%5===0 ? `BOSS WAVE ${wave}` : `WAVE ${wave} — ${spawning} enemies`;
  say(towers.length===0 ? "No towers and no gold — leak this wave for its gold, or restart."
    : "Hold the line. You can build and upgrade mid-wave.");
  refreshButtons();
});
$("over").addEventListener("click",async()=>{
  if(busy||$("over").ariaDisabled==="true") return;
  if(entered&&(towers.length||wave>1||score>0||running)
    &&!confirm("Restart? The current run, its towers and uncommitted score are lost.")) return;
  difficulty=Number(($("difficulty") as HTMLSelectElement).value);
  busy=true; running=false; refreshButtons();
  say(flyby&&trip ? "Entering. Stellar takes about 10 seconds." : "Starting practice run…");
  try{
    if(flyby&&trip){
      if(!(await trip.resume().catch(console.warn))){ await trip.prepare(); await trip.handOver(); }
      entered=true; localMode=false;
      await trip.start(BigInt(difficulty));
      const s:any = await refreshRecord();
      scoreBase=Number(s?.total ?? 0); score=0;
    }else{
      entered=true; localMode=true; wave=1; lives=20; gold=140; score=0; scoreBase=0;
    }
    towers=[]; enemies=[]; shots=[]; effects=[];
    kills=0; leaked=0; lastLeak=0; lastFlawless=false; lastLeft=-1;
    lentBlocked=false; canHome=!localMode;
    saveLocal(); hud();
    $("banner").textContent="";
    say(localMode ? "Practice mode — score stays local. Build towers, then start wave 1."
      : "Run started. Build towers, then start wave 1.");
  }catch(e){
    say(whyNot(e));
    if(!entered) canHome=true; // it may be lent already; offer the way home
  }
  finally{ busy=false; refreshButtons(); }
});
$("commit").addEventListener("click",async()=>{
  if(busy||$("commit").ariaDisabled==="true") return;
  if(localMode||!trip){ say("Practice score stays local — nothing to commit."); return; }
  busy=true; refreshButtons();
  try{ say("Committing score to Stellar…"); $("there").textContent=String(await trip.commit()); say("Score settled on Stellar testnet."); }
  catch(e){ say(whyNot(e)); }
  finally{ busy=false; refreshButtons(); }
});
$("home").addEventListener("click",async()=>{
  if(busy||$("home").ariaDisabled==="true") return;
  if(localMode||!trip){ say("Practice run is already home."); return; }
  busy=true; refreshButtons();
  try{
    say("Bringing it home…");
    $("there").textContent=String(await trip.bringHome());
    // Only tear the field down once it is actually home; a failed
    // trip home leaves the wave running where it was.
    running=false; entered=false; lentBlocked=false; canHome=false;
    towers=[]; enemies=[]; shots=[]; effects=[]; lastLeft=-1;
    trip.delegation=undefined; clearSave(); hud();
    $("banner").textContent="";
    say("Home on Stellar. Enter to start a new run.");
  }catch(e){ say(whyNot(e)); }
  finally{ busy=false; refreshButtons(); }
});

hud(); refreshButtons();
say("Looking for the session…");
try{
  if(!flyby||!trip){
    say(practiceWhy || "Can't reach the session — practice mode available.");
  }else{
    const { away:isLent, asked } = await trip.loan();
    await trip.there().then(w=>{ $("there").textContent=String(w); },console.warn);
    if(isLent&&!asked&&await trip.resume().catch(console.warn)){
      entered=true; localMode=false; canHome=true;
      const s:any = await refreshRecord();
      // Restore this browser's field if it matches the session record.
      const saved=loadLocal();
      let restored=false;
      if(s&&saved&&saved.difficulty===difficulty&&saved.towers.length===Number(s.towers)
        &&(saved.wave===wave||saved.wave===wave-1)){
        towers=saved.towers.map(t=>({...t,cool:0,angle:-.15,recoil:0,flash:0,rangeUntil:0}));
        scoreBase=saved.scoreBase||0;
        score=Math.max(0,Number(s.total)-scoreBase); hud();
        restored=towers.length>0;
      }
      if(lives<=0) say("That run is over. Commit your score, or restart.");
      else if(restored) say("Run resumed with your towers. Start the wave when ready.");
      else if(Number(s?.towers??0)>0&&gold<KINDS[0]!.cost)
        say("Run resumed, but its towers were built in another browser and gold is short. Leak a wave for gold, or restart.");
      else say("Run resumed on the session. Build, then start the wave.");
    }else if(isLent){
      lentBlocked=true; canHome=true;
      say("The session doesn't have your run ready. Bring it home first.");
    }else say("Pick difficulty, then enter and start the run.");
  }
}catch(e){ say(whyNot(e)); lentBlocked=true; canHome=true; }
finally{ busy=false; refreshButtons(); }
