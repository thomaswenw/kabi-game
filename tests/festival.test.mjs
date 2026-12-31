import test from 'node:test';
import assert from 'node:assert/strict';
import {Run,HZ,LIMIT,WEAPONS,MAX_LEVEL,draft} from './simulate.mjs';

function setup(loadout={},aspect=16/9,seed=19) {
  const events=[];
  const game=new Run(aspect,seed,(type,data)=>events.push({type,data}));
  game.mobs=[];
  game.spawn=()=>{};
  game.random=()=>.9;
  game.cool.bubble=100;
  for (const [id,level] of Object.entries(loadout)) {
    if (!game.equipped.includes(id)) game.equipped.push(id);
    game.items[id]=level;
    game.cool[id]=0;
  }
  const target=(offset=100,side=0,hp=4000)=>{
    const mob=game.addMob('matcha',game.player.x+offset,game.player.y+side);
    mob.hp=mob.maxHp=hp;
    mob.speed=0;
    return mob;
  };
  const log=type=>events.filter(event=>event.type===type).map(event=>event.data);
  const advance=(count,input)=>{for (let frame=0;frame<count;frame++) game.step(input);};
  return {game,player:game.player,target,log,advance};
}

function deal(game) {
  game.options=draft(game);
  game.status='level';
}

function evolve(game,id) {
  game.level=12;
  deal(game);
  assert.ok(game.upgrade(game.options.findIndex(card=>card.ultimate && card.id===id)));
  assert.equal(game.items[id],5);
  assert.equal(game.ultimate,id);
}

test('evolution rotates at level five and keeps healing, SSR pity, chest floors and four slots',()=>{
  const {game,player}=setup({bubble:5,bee:5,berry:4,honey:3});
  player.hp=20;
  game.dry=7;
  game.reward=2;
  game.cardRandom=()=>.93;
  game.level=13;
  deal(game);
  const first=game.options.find(card=>card.ultimate);
  assert.ok(first);
  assert.ok(game.options.some(card=>card.id==='milk'));
  assert.ok(game.reroll());
  assert.equal(game.options.length,3);
  assert.equal(game.options.filter(card=>card.rank!=='R').length,2);
  assert.ok(game.options.some(card=>card.rank==='SSR'));
  const index=game.options.findIndex(card=>card.ultimate);
  assert.notEqual(game.options[index].id,first.id);
  assert.ok(game.upgrade(index));
  assert.equal(game.dry,0);
  assert.equal(game.equipped.length,4);
  assert.equal(game.items[game.ultimate],5);
  assert.ok(!draft(game).some(card=>card.ultimate));
});

test('a final chest offers one late decision without silently evolving or breaking the level cap',()=>{
  const {game,player}=setup({bubble:4});
  game.level=MAX_LEVEL;
  game.drops.push({x:player.x,y:player.y,age:1,type:'chest',pull:true});
  game.collect(1/HZ);
  assert.equal(game.items.bubble,5);
  assert.equal(game.ultimate,null);
  assert.equal(game.status,'level');
  assert.equal(game.level,MAX_LEVEL);
  assert.equal(game.options.length,3);
  assert.ok(game.upgrade(game.options.findIndex(card=>card.ultimate)));
  game.ticks=game.nextDraft;
  game.collect(1/HZ);
  assert.equal(game.status,'playing');
  assert.equal(game.ultimate,'bubble');
});

for (const id of WEAPONS) test('ultimate has its own live attack and survives rotation: '+id,()=>{
  const {game,player,target,advance,log}=setup({[id]:5});
  const mob=target(115);
  evolve(game,id);
  advance(14);
  if (id==='bubble') {
    assert.equal(mob.swallowed,true);
    advance(58);
    assert.equal(mob.swallowed,false);
    assert.ok(log('pulse').some(event=>event.r===132));
  }
  if (id==='donut') {
    const opening=game.rings[3].radius;
    advance(35);
    assert.ok(opening>148 && game.rings[3].radius>260);
    advance(50);
    assert.ok(game.rings[3].radius<opening);
  }
  if (id==='berry') assert.ok(game.bombs.filter(bomb=>bomb.type==='lava').length>=2);
  if (id==='lightning') assert.ok(log('pulse').some(event=>event.r===107));
  if (id==='laser') assert.ok(game.satellites.length===2 && game.satellites.every(item=>item.active));
  if (id==='ice') assert.ok(game.iceField.r>300 && mob.frozen>game.ticks);
  if (id==='bee') assert.ok(game.shots.some(shot=>shot.weapon==='bee'));
  if (id==='honey') assert.ok(!player.moving && game.trail[0].r>=100);
  game.resize(9/19.5);
  advance(110);
  assert.ok(game.damage[id]>0);
  assert.ok(game.shots.length<90 && game.bombs.length<36);
  assert.ok([game.special,game.iceField,...game.satellites].filter(Boolean).every(point=>Number.isFinite(point.x+point.y)));
});

test('burst stores collected XP for exactly five active seconds, pulls candy and never drains on hurt',()=>{
  const {game,player,log,advance,target}=setup({bubble:1});
  game.charge(88);
  game.hurt(3,target());
  assert.equal(game.energy,88);
  player.shield=0;
  game.dash();
  game.checkEvade(player,28);
  assert.equal(game.energy,100);
  game.xp=game.goal;
  advance(1);
  assert.equal(game.rushes,1);
  assert.equal(game.shots.length,12);
  assert.equal(game.status,'playing');
  game.charge(100);
  assert.equal(game.energy,0);
  game.pause();
  const frozen=game.ticks;
  advance(90);
  assert.equal(game.ticks,frozen);
  game.resume();
  advance(5*HZ-1);
  assert.ok(game.rushing);
  game.drops.push({x:40,y:100,xp:3,age:1});
  game.drops.push({x:player.x,y:player.y,xp:2,age:1});
  advance(1);
  assert.ok(!game.rushing);
  assert.equal(game.status,'level');
  assert.equal(game.xp,2);
  assert.ok(game.drops[0].pull);
  assert.equal(log('rushEnd').length,1);
});

test('burst extends all seven secondary weapons and restores normal bee count',()=>{
  const first=setup({bee:1,ice:1,berry:1});
  first.target(90);
  first.game.charge(100);
  first.advance(15);
  assert.equal(first.game.bees.length,5);
  assert.ok(first.game.shots.some(shot=>shot.weapon==='ice'));
  assert.ok(first.game.bombs.some(bomb=>bomb.type==='rain'));
  first.game.ticks=first.game.rushUntil-1;
  first.advance(1);
  assert.equal(first.game.bees.length,1);
  const second=setup({donut:1,laser:1,lightning:1});
  second.target(350);
  second.game.charge(100);
  second.advance(24);
  assert.ok(second.game.rings[0].radius>130);
  assert.equal(second.log('arc').length,3);
  assert.ok(second.game.damage.laser>0);
  const honey=setup({honey:1});
  honey.target(39);
  honey.game.charge(100);
  honey.advance(5,{x:1,y:0});
  assert.ok(honey.game.damage.honey>0);
});

test('only actual king damage builds energy and a successful dodge charges once',()=>{
  const {game,player}=setup();
  game.beginBoss();
  game.hit(game.boss,4000,player);
  assert.equal(game.energy,0);
  game.boss.state='rest';
  game.hit(game.boss,game.boss.hp/2,player);
  assert.ok(Math.abs(game.energy-50)<.01);
  player.shield=0;
  game.dash();
  game.checkEvade(player,40);
  game.checkEvade(player,43);
  assert.ok(Math.abs(game.energy-62)<.01);
});

test('a graze requires leaving the near band and a returning bullet cannot charge twice',()=>{
  const {game,player,advance,log}=setup();
  const shot={x:player.x-60,y:player.y+39,dx:1,dy:0,speed:300,age:0,damage:9};
  game.orbs.push(shot);
  advance(12);
  assert.equal(game.grazes,0);
  advance(12);
  assert.equal(game.grazes,1);
  assert.equal(game.energy,5);
  shot.dx=-1;
  advance(24);
  assert.equal(log('graze').length,1);
  assert.equal(player.hp,100);
});

test('impact, barriers, reflected bullets and invincibility do not award a graze',()=>{
  for (const mode of ['impact','barrier','ring','shield','dash']) {
    const {game,player,advance}=setup();
    if (mode==='barrier') player.barrier=true;
    if (mode==='shield') player.shield=1;
    if (mode==='dash') game.dash();
    if (mode==='ring') {
      game.rings.push({x:player.x-32,y:player.y+36});
      game.legends.donut=true;
    }
    game.orbs.push({x:player.x-60,y:player.y+(['impact','barrier'].includes(mode)?0:36),dx:1,dy:0,speed:300,age:0,damage:9});
    advance(30);
    assert.equal(game.grazes,0);
    assert.equal(player.hp,mode==='impact'?91:100);
  }
});

test('frozen targets shatter under berries and crystal bubbles split without recursive shots',()=>{
  const {game,player,target,advance,log}=setup({bubble:1,ice:1,berry:1});
  const mob=target(125);
  game.cool.berry=100;
  advance(3);
  assert.ok(mob.frozen && game.shots.some(shot=>shot.icy));
  game.throwBerry(player,mob,'mini',64,1,.01);
  advance(1);
  assert.equal(mob.frozen,0);
  assert.ok(log('reaction').some(event=>event.key==='frost'));
  advance(11);
  assert.equal(log('reaction').filter(event=>event.key==='shard').length,1);
  assert.equal(game.shots.filter(shot=>shot.weapon==='ice').length,13);
});

test('lightning travels across touching pools only, even when a target overlaps two',()=>{
  const {game,player,target,advance,log}=setup({lightning:1,honey:1});
  target(110);
  const back=target(-180),far=target(-380);
  for (const offset of [60,0,-60,-120,-180,-380]) game.trail.push({x:player.x+offset,y:player.y,r:34,end:150});
  advance(1);
  assert.equal(log('reaction').filter(event=>event.key==='electric').length,1);
  assert.equal(game.trail.filter(pool=>pool.zap).length,5);
  assert.equal(back.maxHp-back.hp,28);
  assert.equal(far.hp,far.maxHp);
});

test('a crossing laser refracts once, caramelizes the pool and a passing bee grows',()=>{
  const {game,player,target,log,advance}=setup({bubble:1,honey:1,bee:1,laser:1});
  target(200);
  game.trail.push({x:player.x+28,y:player.y,r:45,end:100});
  game.trail.push({x:player.x+28,y:player.y+130,r:45,end:100});
  advance(9);
  assert.equal(log('ray').length,2);
  assert.equal(game.reactions,3);
  assert.ok(game.bees[0].big>game.ticks);
  assert.ok(game.trail[0].burn>game.ticks && !game.trail[1].burn);
});

test('a loaded donut keeps its berry until contact, then explodes once',()=>{
  const {game,player,target,advance,log}=setup({donut:1,berry:1});
  game.cool.berry=100;
  game.throwBerry(player,player,'main',100,10,.01);
  advance(1);
  const ring=game.rings[0];
  assert.ok(ring.loaded);
  target(ring.x-player.x,ring.y-player.y);
  advance(6);
  assert.ok(!ring.loaded);
  assert.equal(log('burst').filter(event=>event.type==='mini').length,1);
});

test('same seed repeats three waves and four unique variants independently of the draft stream',()=>{
  const formations=new Set(),variants=new Set();
  for (let seed=0;seed<60;seed++) {
    const {game}=setup({},16/9,seed);
    const copy=setup({},9/19.5,seed).game;
    assert.deepEqual(game.schedule,copy.schedule);
    assert.equal(new Set(game.schedule.mutants.map(event=>event.id)).size,4);
    for (const id of game.schedule.formations) formations.add(id);
    for (const event of game.schedule.mutants) variants.add(event.id);
    game.surge(0);
    assert.deepEqual(draft(game),draft(copy));
  }
  assert.equal(formations.size,6);
  assert.equal(variants.size,6);
});

for (const aspect of [16/9,9/19.5]) test('all formations telegraph, march and make space on aspect '+aspect,()=>{
  for (const [index,id] of [[0,'train'],[0,'convoy'],[1,'cherries'],[1,'escort'],[2,'shield'],[2,'party']]) {
    const {game,player,log,advance}=setup({},aspect);
    game.schedule.formations[index]=id;
    game.ticks=([45,105,160][index]-2)*HZ-1;
    game.level=MAX_LEVEL;
    player.shield=12;
    advance(1);
    assert.equal(log('formation').length,1);
    assert.equal(game.mobs.length,0);
    advance(HZ*2);
    assert.equal(log('surge')[0].name,log('formation')[0].name);
    const group=game.mobs.slice();
    assert.ok(group.length>=17 && group.length<=LIMIT);
    assert.ok(group.every(mob=>mob.state==='march'));
    const rear=group.at(-1);
    game.hit(rear,9999,player);
    assert.equal(rear.hp,rear.maxHp);
    const horizontal=aspect>1, across=horizontal?'y':'x', along=horizontal?'x':'y';
    const entry=group[0][along];
    if (id==='convoy') {
      const lanes=[...new Set(group.map(mob=>mob[across]))].sort((left,right)=>left-right);
      assert.ok(lanes.some((value,index)=>index>0 && value-lanes[index-1]>=130));
    }
    if (id==='cherries') assert.equal(new Set(group.map(mob=>mob.march.sign)).size,2);
    if (id==='escort') assert.ok(group[0].cargo && group[0].r>35);
    if (id==='shield') {
      assert.ok(group.find(mob=>mob.kind==='knight').armor>0);
      assert.ok(group.some(mob=>mob.kind==='blueberry'));
    }
    advance(30);
    assert.ok(group[0].march && Math.abs(group[0][along]-entry)>30);
    advance(47);
    if (id==='party') assert.equal(game.mobs.filter(mob=>mob.mini).length,group.filter(mob=>mob.kind==='popcorn').length*3);
    if (id==='shield') {
      const archer=group.find(mob=>mob.kind==='blueberry');
      game.hit(archer,20,player,0);
      assert.equal(archer.maxHp-archer.hp,7);
      game.hit(archer.guardian,5000,player,0);
      game.hit(archer,20,player,0);
      assert.equal(archer.maxHp-archer.hp,27);
    }
    advance(7*HZ);
    assert.ok(!game.mobs.some(mob=>mob.march));
  }
});

test('a defeated elite joins once and assists only its next surge, then returns for the king',()=>{
  const {game,player,log,advance}=setup();
  game.level=MAX_LEVEL;
  player.shield=100;
  for (const index of [0,1,2]) {
    game.beginElite(index);
    game.hit(game.elite,5000,player);
    assert.equal(game.friends.length,index+1);
    game.drops=[];
    game.surge(index);
    advance(3*HZ);
    assert.equal(log('assist').length,index+1);
  }
  assert.deepEqual(log('assist').map(data=>data.kind),['grape','lemon','crab']);
  assert.equal(log('sweep').filter(event=>event.kind==='lemon').length,3);
  assert.equal(log('sweep').filter(event=>event.kind==='crab').length,1);
  assert.equal(game.rushes,1);
  const beforeBoss=game.damage.bubble;
  game.drops=[];
  game.cool.bubble=100;
  game.beginBoss();
  game.boss.cold=game.boss.duration=2;
  advance(HZ*2);
  assert.equal(log('assist').length,3);
  advance(HZ*12);
  assert.deepEqual(log('assist').slice(3).map(data=>data.kind),['grape','lemon','crab']);
  assert.ok(game.boss.hp<game.boss.maxHp);
  assert.equal(game.damage.bubble,beforeBoss);
});

test('late captures wait for the following wave while escape grants no friend',()=>{
  const {game,player,log,advance}=setup();
  game.level=MAX_LEVEL;
  game.beginElite(0);
  game.surge(0);
  game.hit(game.elite,5000,player);
  advance(2*HZ);
  assert.equal(log('assist').length,0);
  game.surge(1);
  advance(2*HZ);
  assert.equal(log('assist').length,1);
  game.beginElite(1);
  game.ticks=120*HZ-1;
  advance(1);
  assert.equal(game.eliteResults[1],'escaped');
  assert.equal(game.friends.length,1);
});

function mutant(id) {
  const state=setup();
  const {game,log,advance}=state;
  game.schedule.mutants[0].id=id;
  game.level=MAX_LEVEL;
  game.ticks=12*HZ-1;
  advance(1);
  assert.equal(log('mutation').length,1);
  assert.equal(game.mobs.length,0);
  advance(2*HZ);
  state.mob=game.mobs[0];
  assert.equal(state.mob.variant,id);
  assert.equal(game.elite,null);
  return state;
}

test('gold, treasure and rainbow variants award their own loot, escaping yields nothing',()=>{
  for (const id of ['gold','treasure','rainbow']) {
    const {game,mob,player}=mutant(id);
    if (id!=='rainbow') assert.equal(mob.state,'flee');
    game.hit(mob,800,player);
    if (id==='gold') assert.equal(game.drops.filter(drop=>drop.pull && drop.xp===3).length,12);
    if (id==='treasure') assert.equal(game.drops.filter(drop=>drop.type==='chest').length,1);
    if (id==='rainbow') assert.ok(game.energy>=30 && game.drops.some(drop=>drop.type==='giant'));
    assert.equal(game.friends.length,0);
  }
  const {game,mob,advance}=mutant('treasure');
  game.ticks=mob.expires-1;
  advance(2);
  assert.equal(game.kills,0);
  assert.equal(game.drops.length,0);
  assert.ok(!game.mobs.includes(mob));
});

test('crystal bursts into bullets, leader grants haste then stun, bounce ricochets at arena boundaries',()=>{
  for (const id of ['crystal','leader','bounce']) {
    const {game,mob,player,advance}=mutant(id);
    if (id==='crystal') {
      game.hit(mob,900,player);
      assert.equal(game.orbs.length,8);
    }
    if (id==='leader') {
      const group=game.addMob('grape',mob.x+70,mob.y);
      advance(10);
      assert.ok(group.haste>game.ticks);
      game.hit(mob,900,player);
      assert.ok(!group.haste && group.stun>game.ticks);
      const before=group.x;
      advance(30);
      assert.equal(group.x,before);
    }
    if (id==='bounce') {
      mob.x=game.bounds().left+1;
      game.hit(mob,1,player);
      assert.ok(mob.vx<0);
      advance(2);
      assert.ok(mob.vx>0 && mob.x>game.bounds().left);
    }
  }
});
