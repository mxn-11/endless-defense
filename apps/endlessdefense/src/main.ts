
import { engineAddress, type Flyby, openFlyby } from "@flyby/sdk";
import { able, whyNot } from "../../buttons.ts";
import { GATEWAY } from "../../gateway.ts";
import { keysFor } from "../../lent.ts";
import { Trip } from "./trip.ts";

const $ = (id: string) => document.getElementById(id)!;
const say = (t: string) => { $("notice").textContent = t; };
const contracts = await (await fetch("app.json")).json();
const flyby = await openFlyby(GATEWAY, { expect: contracts }).catch((e) => void console.warn(e));
const { owner, player } = await Promise.resolve(contracts.home).then(keysFor).catch((e) => { say(whyNot(e)); throw e; });
const trip = new Trip(flyby ?? ({ status: contracts, wallet() {} } as unknown as Flyby), contracts, owner, player);
flyby?.follow({ contracts: [engineAddress(contracts.app)], take() {} });

// ---------- Endless tower defense ----------
// Client simulates the field in realtime; the Flyby session contract
// holds gold/lives/score, validates builds and settles every wave.
const cv = $("field") as HTMLCanvasElement, ctx = cv.getContext("2d")!;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const towerImg = new Image(); towerImg.src = "tower.webp";
const enemyImg = new Image(); enemyImg.src = "enemy.webp";
const PATH = [[-40,110],[300,110],[300,300],[660,300],[660,130],[1000,130]] as const;
const PADS = [[150,205],[150,45],[405,205],[405,405],[555,205],[555,405],[765,225],[765,45],[150,405],[855,330],[405,60],[855,60]] as const;
const KINDS = [
  { name:"Blaster", cost:40, range:165, dmg:9,  rate:.42, tint:"none",                 splash:0,  slow:0 },
  { name:"Frost",   cost:60, range:150, dmg:4,  rate:.7,  tint:"hue-rotate(55deg) saturate(1.6)", splash:0, slow:.55 },
  { name:"Cannon",  cost:90, range:185, dmg:30, rate:1.25,tint:"hue-rotate(-55deg) saturate(1.8)", splash:62, slow:0 },
];
type Tower = { pad:number; kind:number; level:number; cool:number; angle:number };
type Enemy = { d:number; hp:number; max:number; speed:number; kind:number; slowUntil:number; x:number; y:number };
type Shot = { x:number; y:number; tx:number; ty:number; kind:number; life:number };
let towers: Tower[] = [], enemies: Enemy[] = [], shots: Shot[] = [];
let selKind = 0, entered = false, localMode = false;
let wave = 1, lives = 20, gold = 140, score = 0, difficulty = 1;
let running = false, spawning = 0, spawnTimer = 0, kills = 0, leaked = 0, lastLeak = 0, lastFlawless = false;
let shake = 0;

function waveSize(w:number,d:number){ return 6 + w*2 + d*3; }
function posAt(d:number){
  let left = d;
  for(let i=0;i<PATH.length-1;i++){
    const [x1,y1]=PATH[i]!, [x2,y2]=PATH[i+1]!;
    const len = Math.hypot(x2-x1,y2-y1);
    if(left<=len) return { x:x1+(x2-x1)*left/len, y:y1+(y2-y1)*left/len };
    left -= len;
  }
  return { x:1000, y:130 };
}
const PATH_LEN = (()=>{let s=0;for(let i=0;i<PATH.length-1;i++)s+=Math.hypot(PATH[i+1]![0]-PATH[i]![0],PATH[i+1]![1]-PATH[i]![1]);return s;})();

function hud(){
  $("wave").textContent = String(wave); $("lives").textContent = String(lives);
  $("gold").textContent = String(gold); $("score").textContent = String(score);
}
function enable(ids:string[]){
  for(const b of document.querySelectorAll("button"))
    able(b, b.classList.contains("kind") || ids.includes(b.id));
}
function refreshButtons(){
  enable(entered ? ["over","waveBtn","commit","home"] : ["over"]);
  $("waveBtn").textContent = running ? `🌊 Wave ${wave} running…` : `🌊 Start wave ${wave}`;
}
for(const b of document.querySelectorAll(".kind")) b.addEventListener("click",()=>{
  selKind = Number(b.getAttribute("data-kind"));
  for(const x of document.querySelectorAll(".kind")) x.classList.toggle("on", x===b);
});

function spawn(){
  // AI director: leaked last wave -> more runners; flawless -> more brutes.
  const r = Math.random();
  const runnerP = lastLeak>0 ? .42 : .25, bruteP = lastFlawless ? .34 : .18;
  let kind = 0; // 0 grunt 1 runner 2 brute 3 boss
  if(wave%5===0 && spawning===1) kind=3;
  else if(r<runnerP) kind=1; else if(r<runnerP+bruteP) kind=2;
  const hpBase = 20*Math.pow(1.21,wave-1)*(1+difficulty*.55);
  const mult = [1,.55,3.1,16][kind]!, spd = [46,86,30,24][kind]!*(1+wave*.012)*(1+difficulty*.12);
  enemies.push({ d:0, hp:hpBase*mult, max:hpBase*mult, speed:spd, kind, slowUntil:0, x:-40, y:110 });
}
let last = performance.now();
function step(now:number){
  const dt = Math.min(.05,(now-last)/1000); last = now;
  if(running){
    if(spawning>0){ spawnTimer-=dt; if(spawnTimer<=0){ spawn(); spawning--; spawnTimer=Math.max(.28,.85-wave*.02-difficulty*.08); } }
    for(const e of enemies){
      const slowed = now<e.slowUntil;
      e.d += e.speed*(slowed?.45:1)*dt;
      const p = posAt(e.d); e.x=p.x; e.y=p.y;
    }
    for(const t of towers){
      t.cool-=dt;
      const [px,py]=PADS[t.pad]!, K=KINDS[t.kind]!;
      const range=K.range*(1+(t.level-1)*.12);
      const target=enemies.filter(e=>e.hp>0&&Math.hypot(e.x-px,e.y-py)<=range).sort((a,b)=>b.d-a.d)[0];
      if(target){
        t.angle=Math.atan2(target.y-py,target.x-px);
        if(t.cool<=0){
          t.cool=K.rate;
          const dmg=K.dmg*(1+(t.level-1)*.8);
          shots.push({x:px,y:py-34,tx:target.x,ty:target.y-24,kind:t.kind,life:.12});
          const hit=(e:Enemy)=>{ e.hp-=dmg; if(K.slow)e.slowUntil=now+1400; };
          if(K.splash) enemies.filter(e=>Math.hypot(e.x-target.x,e.y-target.y)<=K.splash).forEach(hit);
          else hit(target);
        }
      }
    }
    const dead=enemies.filter(e=>e.hp<=0); kills+=dead.length;
    const out=enemies.filter(e=>e.hp>0&&e.d>=PATH_LEN);
    leaked+=out.length; if(out.length&&!reduced)shake=7;
    enemies=enemies.filter(e=>e.hp>0&&e.d<PATH_LEN);
    if(spawning===0&&enemies.length===0) void settleWave();
  }
  draw(now);
  requestAnimationFrame(step);
}
async function settleWave(){
  running=false; refreshButtons();
  lastLeak=leaked; lastFlawless=leaked===0;
  try{
    if(localMode){
      lives=Math.max(0,lives-leaked);
      gold+=kills*(4+Math.floor(wave/5))+20+wave*2;
      score+=kills*10*(difficulty+1)+wave*25+(leaked===0?50:0);
      if(lives>0)wave++;
    }else{
      await trip.waveClear(BigInt(kills),BigInt(leaked));
      await refreshRecord();
    }
  }catch(e){ say(whyNot(e)); }
  $("banner").textContent = lives<=0 ? `💀 GAME OVER — survived to wave ${wave}, score ${score}`
    : lastFlawless ? `✨ Wave ${wave-1} flawless! AI director sends brutes…`
    : lastLeak>0 ? `⚠️ ${lastLeak} leaked — AI director sends runners…` : "";
  say(lives<=0 ? "Commit your score to Stellar, then start a new run." : "Build or upgrade, then start the next wave. It never ends.");
  kills=0; leaked=0; hud(); refreshButtons();
}
async function refreshRecord(){
  const s:any = await trip.record(); if(!s) return;
  score=Number(s.total); wave=Math.max(1,Number(s.wave)); lives=Number(s.lives);
  gold=Number(s.gold); difficulty=Number(s.difficulty); hud();
  if(Number(s.finished)) $("banner").textContent=`💀 GAME OVER — score ${score}`;
}
function draw(now:number){
  ctx.save();
  if(shake>0){ ctx.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake); shake*=.82; if(shake<.4)shake=0; }
  const g=ctx.createLinearGradient(0,0,0,540);
  g.addColorStop(0,"#0b1226"); g.addColorStop(.6,"#101c33"); g.addColorStop(1,"#0a0f1e");
  ctx.fillStyle=g; ctx.fillRect(-12,-12,984,564);
  for(let i=0;i<90;i++){ ctx.fillStyle=i%6?"#ffffff22":"#7dd3fc44"; ctx.fillRect((i*173)%960,(i*97)%500,2,2); }
  // path
  ctx.lineCap="round"; ctx.lineJoin="round";
  ctx.strokeStyle="#1e293b"; ctx.lineWidth=64; path(); ctx.stroke();
  ctx.strokeStyle="#334155"; ctx.lineWidth=52; path(); ctx.stroke();
  ctx.strokeStyle="#f59e0b88"; ctx.lineWidth=3; ctx.setLineDash([16,20]); ctx.lineDashOffset=reduced?0:-now/28; path(); ctx.stroke(); ctx.setLineDash([]);
  ctx.font="900 30px system-ui"; ctx.textAlign="center";
  ctx.fillText("🏰",930,118);
  // pads + towers
  PADS.forEach(([x,y],i)=>{
    const t=towers.find(t=>t.pad===i);
    if(!t){
      const pulse=reduced?.6:.45+.35*Math.sin(now/380+i);
      ctx.strokeStyle=`rgba(34,211,238,${pulse})`; ctx.lineWidth=3;
      ctx.beginPath(); ctx.ellipse(x,y,44,17,0,0,7); ctx.stroke();
      ctx.fillStyle="#22d3ee22"; ctx.fill();
      ctx.fillStyle="#a5f3fc"; ctx.font="800 22px system-ui"; ctx.fillText("+",x,y+7);
    }else{
      const K=KINDS[t.kind]!;
      ctx.strokeStyle="#ffffff14"; ctx.lineWidth=2;
      ctx.beginPath(); ctx.arc(x,y,K.range*(1+(t.level-1)*.12),0,7); ctx.stroke();
      ctx.fillStyle="#000a"; ctx.beginPath(); ctx.ellipse(x,y+8,48,14,0,0,7); ctx.fill();
      if(towerImg.complete&&towerImg.naturalWidth){
        ctx.save(); ctx.filter=K.tint;
        const s=104+t.level*10;
        ctx.drawImage(towerImg,x-s/2,y-s*.82,s,s*towerImg.naturalHeight/towerImg.naturalWidth);
        ctx.restore();
      }
      ctx.fillStyle="#fde68a"; ctx.font="900 17px system-ui";
      ctx.fillText("★".repeat(t.level),x,y+30);
    }
  });
  // enemies
  for(const e of enemies){
    const s=[74,58,104,150][e.kind]!;
    const bob=reduced?0:Math.abs(Math.sin(now/150+e.d/26))*5;
    ctx.fillStyle="#000a"; ctx.beginPath(); ctx.ellipse(e.x,e.y+6,s*.36,9,0,0,7); ctx.fill();
    if(enemyImg.complete&&enemyImg.naturalWidth){
      ctx.save();
      if(now<e.slowUntil)ctx.filter="hue-rotate(120deg) saturate(2)";
      else if(e.kind===3)ctx.filter="saturate(1.8) brightness(1.15)";
      ctx.drawImage(enemyImg,e.x-s/2,e.y-s+bob,s,s*enemyImg.naturalHeight/enemyImg.naturalWidth);
      ctx.restore();
    }
    ctx.fillStyle="#1e293b"; ctx.fillRect(e.x-26,e.y-s-12+bob,52,7);
    ctx.fillStyle=e.hp/e.max>.4?"#4ade80":"#f87171";
    ctx.fillRect(e.x-26,e.y-s-12+bob,52*Math.max(0,e.hp/e.max),7);
  }
  for(const sh of shots){
    sh.life-=.016;
    ctx.strokeStyle=["#fde68a","#67e8f9","#fb923c"][sh.kind]!; ctx.lineWidth=sh.kind===2?6:3; ctx.lineCap="round";
    ctx.beginPath(); ctx.moveTo(sh.x,sh.y); ctx.lineTo(sh.tx,sh.ty); ctx.stroke();
    ctx.fillStyle="#fff"; ctx.beginPath(); ctx.arc(sh.tx,sh.ty,sh.kind===2?13:6,0,7); ctx.fill();
  }
  shots=shots.filter(s=>s.life>0);
  ctx.restore();
}
function path(){ ctx.beginPath(); PATH.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y)); }
requestAnimationFrame(step);

cv.addEventListener("click",async(ev)=>{
  if(!entered){ say("Enter first, then build."); return; }
  const r=cv.getBoundingClientRect();
  const x=(ev.clientX-r.left)*960/r.width, y=(ev.clientY-r.top)*540/r.height;
  const pad=PADS.findIndex(([px,py])=>Math.hypot(x-px,y-py)<58);
  if(pad<0) return;
  const t=towers.find(t=>t.pad===pad);
  try{
    if(t){
      if(gold<60){ say("Upgrade needs 60 gold."); return; }
      if(!localMode){ await trip.upgrade(); await refreshRecord(); } else gold-=60;
      t.level++; say(`${KINDS[t.kind]!.name} upgraded to ★${t.level}.`);
    }else{
      const K=KINDS[selKind]!;
      if(gold<K.cost){ say(`${K.name} needs ${K.cost} gold.`); return; }
      if(!localMode){ await trip.build(BigInt(selKind)); await refreshRecord(); } else gold-=K.cost;
      towers.push({pad,kind:selKind,level:1,cool:0,angle:0});
      say(`${K.name} built.`);
    }
    hud();
  }catch(e){ say(whyNot(e)); }
});
$("waveBtn").addEventListener("click",()=>{
  if($("waveBtn").ariaDisabled==="true"||running) return;
  if(lives<=0){ say("Run over — start a new run."); return; }
  if(towers.length===0){ say("Build at least one tower first."); return; }
  running=true; kills=0; leaked=0; spawning=waveSize(wave,difficulty); spawnTimer=0;
  $("banner").textContent = wave%5===0 ? `👹 BOSS WAVE ${wave}` : `🌊 WAVE ${wave} — ${spawning} enemies`;
  say("Hold the line. You can build and upgrade mid-wave.");
  refreshButtons();
});
$("over").addEventListener("click",async()=>{
  if($("over").ariaDisabled==="true") return;
  difficulty=Number(($("difficulty") as HTMLSelectElement).value);
  enable([]); say("Entering. Stellar takes about 10 seconds.");
  try{
    if(flyby){
      if(!(await trip.resume().catch(console.warn))){ await trip.prepare(); await trip.handOver(); }
      entered=true; localMode=false;
      await trip.start(BigInt(difficulty));
      await refreshRecord();
    }else{
      entered=true; localMode=true; wave=1; lives=20; gold=140;
      say("Session unreachable — practice mode, score stays local.");
    }
    towers=[]; enemies=[]; running=false; hud(); refreshButtons();
    if(!localMode) say("Run started. Build towers, then start wave 1.");
    $("banner").textContent="";
  }catch(e){ say(whyNot(e)); enable(["over","home"]); }
});
$("commit").addEventListener("click",async()=>{
  if($("commit").ariaDisabled==="true") return;
  try{ say("Committing score to Stellar…"); $("there").textContent=String(await trip.commit()); say("Score settled on Stellar testnet."); }
  catch(e){ say(whyNot(e)); }
});
$("home").addEventListener("click",async()=>{
  if($("home").ariaDisabled==="true") return; running=false;
  try{ say("Bringing it home…"); $("there").textContent=String(await trip.bringHome()); entered=false; trip.delegation=undefined; enable(flyby?["over"]:[]); say("Home on Stellar."); }
  catch(e){ say(whyNot(e)); }
});

hud(); enable([]);
say("Looking for the session…");
try{
  const { away:isLent, asked } = await trip.loan();
  await trip.there().then(w=>{ $("there").textContent=String(w); },console.warn);
  if(flyby&&isLent&&!asked&&await trip.resume().catch(console.warn)){
    entered=true; await refreshRecord(); refreshButtons();
    say("Run resumed on the session. Build, then start the wave.");
  }else if(isLent){ say("The session doesn't have your run ready. Bring it home first."); enable(["home"]); }
  else if(flyby){ say("Pick difficulty, then enter and start the run."); enable(["over"]); }
  else { say("Can't reach the session — practice mode available."); enable(["over"]); }
}catch(e){ say(whyNot(e)); enable(["home"]); }
