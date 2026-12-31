import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { Run, HZ, CREATURE, LIMIT, simulate, ELITES, MAX_LEVEL, draft, rollQuality, shares, gradeFor, DODGE, WEAPONS } from './simulate.mjs';

function empty(events = []) {
  const g = new Run(16/9,123,(name,data)=>events.push({name,data}));
  g.mobs.length=0;
  return g;
}
const step = (g,n,input) => { for(let i=0;i<n;i++) g.step(input); };
const close = (a,b) => assert.ok(Math.abs(a-b)<0.01,a+' ≈ '+b);

test('build is up-to-date and independent of external resources', () => {
  execFileSync(process.execPath,['tools/build.mjs','--check']);
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.equal(readFileSync(new URL('../糯米大作战.html',import.meta.url),'utf8'),html);
  assert.doesNotMatch(html,/\b(?:src|href)=["']https?:|<script [^>]*src=|\bfetch\(/i);
  const data=JSON.parse(html.match(/id="media">(.+)<\/script>/)[1]);
  for (const item of ['meadow','portrait','square','logo','arena','music','cues']) {
    const bytes=Buffer.from(data[item].split(',')[1],'base64');
    assert.ok(bytes.length>30000);
    if (data[item].startsWith('data:image/')) assert.equal(bytes.subarray(8,12).toString(),'WEBP');
    else assert.ok(data[item].startsWith('data:audio/mpeg;base64,'));
  }
});

test('movement is independent of direction, and cannot leave the arena', () => {
  const g=empty(), p=g.player;
  const start={...p};
  step(g,HZ,{x:1,y:1});
  close(Math.hypot(p.x-start.x,p.y-start.y),220);
  for(let i=0;i<4*HZ;i++)g.move({x:-1,y:0},1/HZ);
  close(p.x,g.bounds().left);
  for(let i=0;i<3*HZ;i++)g.move({x:0,y:-1},1/HZ);
  close(p.y,g.bounds().top);
});

test('pause freezes all time, input, enemies and attack cooldowns', () => {
  const g=new Run();
  step(g,35);
  g.pause();
  const before=JSON.stringify(g);
  step(g,HZ*20,{x:1,y:0});
  assert.equal(JSON.stringify(g),before);
  g.resume();g.step();
  assert.equal(g.ticks,36);
});

test('contact damage has an invulnerability window, death stops simulation', () => {
  const g=empty(), p=g.player, m={x:p.x+25,y:p.y};
  g.hurt(10,m);g.hurt(10,m);
  assert.equal(p.hp,90);
  step(g,Math.floor(0.75*HZ));
  g.hurt(10,m);assert.equal(p.hp,90);
  step(g,5);
  g.hurt(120,m);
  assert.equal(g.status,'lost');
  assert.equal(p.hp,0);
  const t=g.ticks;
  step(g,60);
  assert.equal(g.ticks,t);
  assert.ok(!g.upgrade(0));
});

test('auto aim chooses nearest enemy and a bubble cannot hit twice', () => {
  const g=empty(), p=g.player;
  const far=g.addMob('grape',p.x+265,p.y);
  const near=g.addMob('matcha',p.x-125,p.y);
  g.items.bubble=4;
  g.cool.bubble=0;
  g.updateShots(1/HZ);
  assert.equal(g.shots.length,3);
  assert.ok(g.shots.every(s=>s.vx<0));
  for(let i=0;i<18;i++)g.updateShots(1/HZ);
  assert.ok(near.hp < near.maxHp);
  assert.ok(g.shots.every(s=>s.hit.length===1 && s.hit[0]===near.id));
  assert.equal(far.hp,far.maxHp);
});

test('kills drop candy, pickup pauses for exactly one valid choice and carries XP', () => {
  const g=empty(), p=g.player;
  const m=g.addMob('matcha',p.x+32,p.y);
  g.xp=g.goal-1;
  g.hit(m,1000,p);
  assert.equal(g.kills,1);assert.equal(g.drops.length,1);
  step(g,16);
  assert.equal(g.status,'level');
  assert.equal(g.options.length,3);
  assert.equal(g.xp,2);assert.equal(g.level,2);
  const t=g.ticks;
  step(g,HZ); assert.equal(g.ticks,t);
  assert.equal(g.upgrade(-1),false);
  const selected=g.options[1].id;
  assert.equal(g.upgrade(1),true);
  assert.equal(g.upgrade(0),false);
  assert.equal(g.items[selected],1);
  assert.deepEqual(g.equipped,['bubble',selected]);
  assert.equal(g.status,'playing');
  assert.ok(p.shield>0);
});

test('after evolution a maxed arsenal always offers three different usable supply cards', () => {
  const g=empty();
  g.equipped.push('donut','berry','ice');
  Object.assign(g.items,{bubble:5,donut:5,berry:5,ice:5});
  g.ultimate='bubble';
  g.xp=g.goal;g.step();
  assert.ok(g.options.every(o=>o.treat));
  assert.equal(new Set(g.options.map(o=>o.id)).size,3);
  assert.ok(g.upgrade(0));assert.equal(g.status,'playing');
  assert.equal(g.rings.length,6);
  const a=g.rings[0].angle,b=g.rings[3].angle;
  g.updateRings(1/HZ);
  assert.ok(g.rings[0].angle>a && g.rings[3].angle<b);
});

test('berry targets dense clusters, splits and chains with bounded lifetime', () => {
  const g=empty();
  const target=g.addMob('matcha',300,350);
  for(let i=0;i<4;i++) g.addMob('grape',310+i*14,370);
  g.addMob('grape',900,100);
  g.items.berry=5;
  g.launchBerries(5);
  assert.equal(g.bombs.length,2);
  assert.ok(g.bombs[0].target.x<400);
  assert.ok(g.bombs[1].target.x>800);
  for(let i=0;i<32;i++)g.updateBombs(1/HZ);
  assert.ok(target.hp<target.maxHp);
  assert.equal(g.bombs.filter(b=>b.type==='mini').length,3);
  assert.equal(g.bombs.filter(b=>b.type==='echo').length,1);
  for(let i=0;i<65;i++)g.updateBombs(1/HZ);
  assert.equal(g.bombs.length,0);
});

test('all eight regular monsters join in stages and respect the cap', () => {
  const g=empty();
  const schedule={grape:0,lemon:15,cherry:15,matcha:38,blueberry:60,pepper:75,knight:120,popcorn:130};
  for(const time of [0,14,15,38,60,75,120,130]) {
    g.mobs.length=0;
    g.ticks=time*HZ;
    g.updateWave(1/HZ);
    for(let i=0;i<500;i++)g.spawn();
    const set=new Set(g.mobs.map(m=>m.kind));
    for (const [id,at] of Object.entries(schedule)) assert.equal(set.has(id),time>=at,id+' at '+time);
    assert.equal(g.mobs.length,LIMIT);
  }
  assert.ok(CREATURE.matcha.hp>CREATURE.grape.hp);
  assert.ok(CREATURE.matcha.speed<CREATURE.grape.speed);
});

test('lemon telegraphs a locked direction then dashes and rests', () => {
  const g=empty();
  const m=g.addMob('lemon',g.player.x-270,g.player.y);
  m.cold=0;
  g.updateLemon(m,1/HZ);
  assert.equal(m.state,'aim');
  g.player.y+=140;
  const y=m.y;
  for(let i=0;i<40;i++)g.updateLemon(m,1/HZ);
  assert.equal(m.state,'dash');
  close(m.y,y);
  for(let i=0;i<44;i++)g.updateLemon(m,1/HZ);
  assert.equal(m.state,'tired');
  assert.ok(m.x>g.player.x,'the full dash reaches the original target');
});

test('180 seconds starts a single encounter, landing is telegraphed and avoidable', () => {
  const log=[],g=empty(log);
  g.ticks=180*HZ-2;
  g.step(); assert.equal(g.boss,null);
  g.step();
  assert.equal(g.wave,3);
  const k=g.boss;
  assert.equal(g.mobs.length,1);
  assert.equal(k.state,'air');
  g.hit(k,1e6,g.player);
  assert.equal(k.hp,k.maxHp);
  step(g,100);
  assert.equal(g.player.hp,100);
  k.state='walk';k.cold=0;g.step();
  assert.equal(k.state,'aim');
  const oldX=k.target.x;
  step(g,101,{x:1,y:0});
  close(k.target.x,oldX);
  assert.ok(g.mobs.some(mob=>mob.mini));
  assert.equal(g.orbs.length,0);
  assert.equal(g.player.hp,100);
  assert.equal(log.filter(e=>e.name==='slam').length,2);
  g.hit(k,1e6,g.player);
  assert.equal(g.status,'won');
  assert.equal(g.orbs.length,0);
});

test('orientation changes preserve run, items, landing targets and play bounds', () => {
  const g=empty();
  g.ticks=180*HZ-1;g.step();
  g.items.donut=5;
  g.throwBerry(g.player,g.boss,'main',125,44,0.5);
  for (const ratio of [9/20,1,19/9,0.4,16/9]) {
    g.resize(ratio);
    const p=g.player,b=g.bounds();
    assert.ok(p.x>=b.left && p.x<=b.right && p.y>=b.top && p.y<=b.bottom);
    assert.ok(g.boss.target.x>=b.left && g.boss.target.y>=b.top);
    assert.ok(g.bombs[0].from.x<g.w);
    assert.equal(g.rings.length,6);
    assert.equal(g.ticks,180*HZ);
  }
});

test('seeded full round is repeatable, winnable and not idle-proof', () => {
  const a=simulate(115,'balanced',16/9,'dash');
  assert.deepEqual(a,simulate(115,'balanced',16/9,'dash'));
  assert.equal(a.status,'won');assert.ok(a.time>180 && a.jumps>2);
  assert.equal(simulate(115,'balanced',9/19.5,'dash').status,'won');
  assert.equal(simulate(115,'balanced',16/9,'idle').status,'lost');
});

test('dash moves 130 units with a short invulnerability window then a fixed cooldown',()=>{
  const g=empty(), p=g.player;
  const x=p.x,y=p.y;
  assert.equal(g.dash({x:0,y:-1}),true);
  assert.equal(g.dash(),false);
  step(g,11);
  close(p.x,x);close(y-p.y,130);
  step(g,4);
  g.hurt(10,{x:0,y:0});assert.equal(p.hp,100);
  g.step();g.hurt(10,{x:0,y:0});assert.equal(p.hp,90);
  g.pause();
  const left=g.dashWait;
  step(g,HZ);assert.equal(g.dashWait,left);
  g.resume();step(g,left-1);assert.ok(!g.dash());g.step();
  assert.ok(g.dash());
  assert.equal(g.dashWait,DODGE.cooldown);
  assert.equal(p.dirY,-1);
});

test('crossing a threat is one perfect dodge, with candy attraction and two seconds of bonus damage',()=>{
  const g=empty(), p=g.player;
  g.addDrop({x:p.x+220,y:p.y,xp:1,age:0,pull:false});
  const threat={x:p.x-1,y:p.y};
  g.dash();step(g,2);
  for(let i=0;i<5;i++)assert.ok(!g.checkEvade(threat,10));
  assert.equal(g.perfects,1);assert.equal(g.power,1.35);
  assert.ok(g.slow>0&&g.drops[0].pull);
  step(g,121);assert.equal(g.power,1);
});

test('base rarity is 70/25/5, eighth upgrade pity survives a free reroll',()=>{
  const values=Array.from({length:100},(_,i)=>rollQuality((i+0.5)/100));
  assert.deepEqual(['R','SR','SSR'].map(k=>values.filter(v=>v===k).length),[70,25,5]);
  const g=empty();
  g.cardRandom=()=>0.91;
  for(let i=1;i<=8;i++){
    g.level++;g.options=draft(g);g.status='level';
    assert.equal(g.options.some(o=>o.rank==='SSR'),i===8);
    if (i===8) {
      assert.ok(g.reroll());assert.ok(!g.reroll());
      assert.ok(g.options.some(o=>o.rank==='SSR'));
    }
    assert.ok(g.upgrade(0));
  }
  assert.equal(g.dry,0);
});

test('early, normal and late elite kills give the stated reward, escape never blocks the next wave',()=>{
  for(const [i,spec] of ELITES.entries()){
    for(const seconds of [15,16]){
      const g=empty();
      g.ticks=spec.at*HZ-1;g.step();
      const enemy=g.elite;
      assert.equal(enemy.name,spec.name);
      g.ticks+=seconds*HZ;
      g.hit(enemy,10000,g.player);
      assert.equal(g.eliteKills,1);assert.equal(g.elite,null);
      assert.equal(g.reward,seconds===15?2:1);
      g.cardRandom=()=>0.7;
      const cards=draft(g);
      assert.equal(cards.filter(o=>o.rank!=='R').length,seconds===15?2:1);
      assert.equal(g.reward,0);
    }
    const g=empty();g.ticks=spec.at*HZ-1;g.step();
    g.ticks=(i+1)*60*HZ-1;g.step();
    assert.equal(g.elite,null);assert.equal(g.eliteResults[i],'escaped');
    assert.equal(g.wave,i+1);
  }
});

test('elite skills summon, triple dash and snap across alternating lanes',()=>{
  const g=empty();g.beginElite(0);
  for(let i=0;i<95;i++)g.updateGrape(g.elite,1/HZ);
  assert.equal(g.mobs.filter(m=>m.mini).length,3);
  assert.equal(g.orbs.length,5);
  g.beginElite(1);
  let count=0;
  for(let i=0;i<320;i++){
    const old=g.elite.state;g.updateFlash(g.elite,1/HZ);
    if(old==='aim'&&g.elite.state==='dash')count++;
  }
  assert.equal(count,3);
  g.beginElite(2);
  const crab=g.elite;
  assert.equal(crab.kind,'crab');
  assert.equal(CREATURE.crab,undefined);
  const lanes=[];
  for(let frame=0;frame<HZ*3;frame++){
    const before=crab.state;
    g.updateCrab(crab,1/HZ);
    assert.notEqual(crab.state,'air');
    if(before==='pinch' && crab.state==='snap')lanes.push(crab.axis);
  }
  assert.deepEqual(lanes,['y','x']);
  assert.equal(g.shocks.length,0);
});

test('weapon legends add homing shots, reflect orbs and trigger berry chains',()=>{
  const g=empty(),p=g.player;
  Object.assign(g.legends,{bubble:true,donut:true,berry:true});
  const m=g.addMob('matcha',p.x+210,p.y);
  for(let i=0;i<3;i++)g.fireBubbles(m);
  assert.equal(g.shots.filter(s=>s.homing).length,5);
  g.items.donut=1;g.updateRings(0);
  g.orbs.push({...g.rings[0],dx:0,dy:0,speed:0,age:0,damage:10});
  g.updateMobs(1/HZ);
  assert.equal(g.orbs.length,0);assert.equal(g.shots.at(-1).weapon,'donut');
  g.items.berry=1;g.cool.berry=0;
  for(let i=0;i<23;i++)g.updateBombs(1/HZ);
  assert.ok(g.bombs.some(b=>b.type==='chain'));
});

test('draft remains legal for every level and the last level caps XP',()=>{
  for(let seed=0;seed<90;seed++){
    const g=new Run(16/9,seed);
    g.mobs=[];
    while(g.level<MAX_LEVEL){
      g.ticks=g.nextDraft;
      g.xp=g.goal;g.collect(1/HZ);
      if(g.level===2+seed%(MAX_LEVEL-1))g.reroll();
      assert.equal(new Set(g.options.map(o=>o.id)).size,3);
      assert.ok(g.options.every(o=>o.detail&&o.name));
      assert.ok(g.options.every(card=>card.treat || (card.ultimate? !g.ultimate && card.level>=4 :
        card.level<5 && (card.level>0 || g.equipped.length<4))));
      assert.ok(g.upgrade((seed+g.level)%3));
    }
    assert.ok(WEAPONS.every(w=>g.items[w]<=5));
    assert.equal(g.level,21);
    assert.ok(g.equipped.length<=4);
    assert.equal(g.goal,0);assert.equal(g.xp,0);
  }
});

test('damage breakdown counts actual HP and totals 100%, grades reflect achievements',()=>{
  const g=empty(),m=g.addMob('grape',110,110);
  g.hit(m,500,g.player,0,'berry');
  assert.equal(g.damage.berry,15);
  assert.deepEqual(shares(g.damage,['bubble','ice','berry','laser']),[0,0,100,0]);
  assert.deepEqual(shares({bubble:1,donut:1,berry:1}),[34,33,33]);
  g.status='lost';assert.equal(gradeFor(g),'D');
  g.wave=1;assert.equal(gradeFor(g),'C');
  g.boss={};assert.equal(gradeFor(g),'B');
  g.status='won';assert.equal(gradeFor(g),'A');
  g.eliteKills=3;g.perfects=3;assert.equal(gradeFor(g),'S');
});
