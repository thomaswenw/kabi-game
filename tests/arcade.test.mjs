import test from 'node:test';
import assert from 'node:assert/strict';
import {Run,HZ,MODES,WEAPONS,draft,shares} from './simulate.mjs';

function setup(mode='normal',seed=16) {
  const events=[];
  const game=new Run(16/9,seed,(type,data)=>events.push({type,data}),mode);
  game.mobs.length=0;
  game.cool.bubble=100;
  game.random=()=>.8;
  return {game,player:game.player,events};
}

function equip(game,id,level) {
  if (!game.equipped.includes(id)) game.equipped.push(id);
  game.items[id]=level;
  game.cool[id]=0;
}

function advance(game,frames,input) {
  for (let frame=0;frame<frames;frame++) game.step(input);
}

function dummy(game,offset,side=0) {
  const mob=game.addMob('matcha',game.player.x+offset,game.player.y+side);
  mob.hp=mob.maxHp=2000;
  mob.speed=0;
  return mob;
}

function pickup(game,type) {
  game.addDrop({x:game.player.x,y:game.player.y,age:1,type,xp:0});
  game.collect(1/HZ);
}

test('normal is the default and nightmare shares its controls',()=>{
  assert.deepEqual(Object.keys(MODES),['normal','nightmare']);
  assert.equal(new Run().mode,MODES.normal);
  for (const mode of Object.keys(MODES)) {
    const {game}=setup(mode);
    assert.equal(game.dashTicks,HZ*3);
    const first=game.spawnScale;
    game.wave=2;
    assert.equal(game.spawnScale>first,mode==='nightmare');
  }
  for (const field of ['hp','growth','speed','spawn','damage','king','bullets'])
    assert.ok(MODES.nightmare[field]>MODES.normal[field]);
});

test('first choice by nine seconds gives three new weapons and three more on a free reroll',()=>{
  const seen=new Set();
  for (let seed=0;seed<16;seed++) {
    const {game}=setup('normal',seed);
    advance(game,HZ*9);
    assert.equal(game.status,'level');
    const first=game.options.map(card=>card.id);
    assert.ok(game.reroll());
    const all=[...first,...game.options.map(card=>card.id)];
    assert.equal(new Set(all).size,6);
    for (const id of all) { assert.ok(WEAPONS.includes(id) && id!=='bubble'); seen.add(id); }
    assert.ok(game.upgrade(0));
    assert.equal(game.equipped.length,2);
    assert.equal(game.rerolls,0);
  }
  assert.equal(seen.size,7);
});

test('full slots keep the last possible weapon upgrade before switching to supplies',()=>{
  const {game,events}=setup();
  for (const id of ['bubble','bee','honey','ice']) equip(game,id,5);
  game.items.honey=4;
  game.items.bolt=4;
  game.level=18;
  game.options=draft(game);
  game.status='level';
  for (const again of [false,true]) {
    if (again) game.reroll();
    assert.deepEqual(game.options.filter(card=>!card.treat && !card.ultimate).map(card=>card.id),['honey']);
    assert.equal(game.options.filter(card=>card.ultimate).length,1);
    assert.ok(game.options.every(card=>card.id!=='bolt'));
  }
  game.upgrade(game.options.findIndex(card=>card.id==='honey'));
  assert.ok(events.some(event=>event.type==='mastery' && event.data.id==='honey'));
  game.options=draft(game);
  game.status='level';
  assert.ok(game.upgrade(game.options.findIndex(card=>card.ultimate)));
  assert.ok(game.ultimate);
  assert.equal(game.items.honey,5);
  assert.deepEqual(draft(game).map(card=>card.id).sort(),['milk','mint','star']);
});

test('excess candy is preserved without interrupting play every frame',()=>{
  const {game}=setup();
  game.xp=500;
  for (const level of [2,3,4,5,6]) {
    const expected=game.xp-game.goal;
    game.collect(1/HZ);
    assert.equal(game.level,level);
    assert.equal(game.xp,expected);
    game.upgrade(0);
    game.ticks+=HZ*(level<5?5:7)-1;
    game.collect(1/HZ);
    assert.equal(game.status,'playing');
    game.ticks++;
  }
});

test('low health reserves a healing choice alongside the last weapon upgrade',()=>{
  const {game,player}=setup();
  player.hp=28;
  for (const id of ['bubble','bee','laser','ice']) equip(game,id,5);
  game.items.ice=4;
  game.level=17;
  game.options=draft(game);
  game.status='level';
  assert.ok(game.options.some(card=>card.id==='ice'));
  assert.ok(game.upgrade(game.options.findIndex(card=>card.id==='milk')));
  assert.equal(player.maxHp,112);
  assert.ok(player.hp>=60);
});

test('level three bubbles pierce two rows and level five emits a fan',()=>{
  const {game}=setup();
  const target=dummy(game,190);
  game.items.bubble=3;
  game.fireBubbles(target);
  assert.equal(game.shots.length,3);
  assert.ok(game.shots.every(shot=>shot.left===2));
  game.shots.length=0;
  game.items.bubble=5;
  game.fireBubbles(target);
  assert.equal(new Set(game.shots.map(shot=>shot.vy)).size,5);
  assert.ok(game.shots.every(shot=>shot.left===3));
});

test('close-range targeting allows distant monsters to enter before the first volley',()=>{
  const {game}=setup();
  for (const id of ['bubble','lightning','berry']) equip(game,id,1);
  const target=dummy(game,510);
  game.step();
  assert.equal(game.shots.length+game.bombs.length,0);
  assert.equal(game.damage.lightning,0);
  target.x=game.player.x+320;
  game.step();
  assert.equal(game.shots.length,1);
  assert.equal(game.bombs.length,1);
  assert.equal(game.damage.lightning,0);
  target.x=game.player.x+165;
  game.step();
  assert.ok(game.damage.lightning>0);
});

test('two lightning chains reach separate clusters, single-target damage stays bounded',()=>{
  const {game,events}=setup();
  equip(game,'lightning',3);
  const left=dummy(game,-200),right=dummy(game,200);
  game.step();
  assert.ok(left.hp<left.maxHp && right.hp<right.maxHp);
  assert.equal(events.filter(event=>event.type==='arc').length,2);
  assert.equal(game.damage.lightning,44);
});

test('a lethal lightning strike triggers a storm without recursing on splash kills',()=>{
  const {game,events,player}=setup();
  equip(game,'lightning',5);
  for (let index=0;index<12;index++) game.addMob('grape',player.x+120+index,player.y);
  game.step();
  assert.equal(game.kills,12);
  assert.equal(game.damage.lightning,180);
  assert.equal(events.filter(event=>event.type==='pulse').length,1);
});

test('lightning SR charges faster and SSR extends the same chain by three targets',()=>{
  for (const enhanced of [false,true]) {
    const {game,events}=setup();
    equip(game,'lightning',1);
    game.legends.lightning=enhanced;
    game.bonuses.lightning=Number(enhanced);
    for (let index=0;index<8;index++) dummy(game,110+index*55);
    game.step();
    const chain=events.find(event=>event.type==='arc');
    assert.equal(chain.data.points.length-1,enhanced?7:4);
    assert.equal(game.cool.lightning,enhanced?1.25/1.15:1.25);
  }
});

test('laser pierces in front, reflects with SSR and sweeps both sides at level five',()=>{
  const {game}=setup();
  equip(game,'laser',1);
  const near=dummy(game,100),far=dummy(game,350),back=dummy(game,-230),side=dummy(game,0,190);
  game.step();
  assert.equal(near.hp,far.hp);
  assert.ok(near.hp<near.maxHp);
  assert.equal(back.hp,back.maxHp);
  game.legends.laser=true;
  game.step();
  assert.ok(back.hp<back.maxHp);
  game.legends.laser=false;
  equip(game,'laser',5);
  advance(game,24);
  assert.equal(game.beam.angles.length,2);
  assert.ok(side.hp<side.maxHp);
});

test('ice locks ordinary monsters, leaves elites mobile and shatters on thaw',()=>{
  const {game}=setup();
  equip(game,'ice',3);
  const mob=dummy(game,70),elite=dummy(game,163);
  elite.elite=true;
  game.step();
  assert.equal(elite.frozen,0);
  assert.ok(mob.frozen>game.ticks);
  const before=mob.hp;
  advance(game,48);
  assert.equal(mob.frozen,0);
  assert.ok(mob.hp<before);
});

test('ice and honey legends change freeze duration and trail size without extra input',()=>{
  const {game}=setup();
  equip(game,'ice',1);equip(game,'honey',1);
  game.legends.ice=game.legends.honey=true;
  game.bonuses.ice=game.bonuses.honey=1;
  const mob=dummy(game,177);
  game.step({x:1,y:0});
  assert.equal(mob.frozen-game.ticks,78);
  assert.equal(game.trail[0].r,33*1.4);
  assert.equal(game.trail[0].end-game.ticks,126);
});

test('a queen leads four diving bees with one piercing hit per target per dive',()=>{
  const {game}=setup();
  equip(game,'bee',5);
  dummy(game,124);
  advance(game,16);
  assert.equal(game.bees.filter(bee=>bee.queen).length,1);
  assert.ok(game.bees.every(bee=>bee.diving && bee.struck.size===1));
  assert.equal(game.damage.bee,4*28+55);
  advance(game,80);
  assert.ok(game.damage.bee>167);
});

test('bee and laser SR damage bonuses apply once while legendary bees sting faster',()=>{
  const {game}=setup();
  equip(game,'bee',1);equip(game,'laser',1);
  game.bonuses.bee=game.bonuses.laser=1;
  game.legends.bee=true;
  dummy(game,110);
  advance(game,16);
  assert.equal(game.damage.laser,Math.round(36*1.2));
  assert.equal(game.damage.bee,Math.round(16*1.2));
  const deadline=game.bees[0].stingAt;
  assert.ok(deadline<=game.ticks+27 && deadline>game.ticks);
  advance(game,deadline-game.ticks);
  assert.equal(game.damage.bee,2*Math.round(16*1.2));
});

test('honey requires movement and has bounded trails, slowing, vulnerability and boiling',()=>{
  const {game,events,player}=setup();
  equip(game,'honey',5);
  game.step();
  assert.equal(game.trail.length,0);
  const mob=dummy(game,30);
  advance(game,5,{x:1,y:0});
  assert.ok(mob.sticky>game.ticks);
  assert.ok(game.damage.honey>0);
  const before=mob.hp;
  game.hit(mob,10,player,0,'bubble');
  assert.equal(before-mob.hp,13);
  advance(game,214,{x:1,y:0});
  assert.ok(game.trail.length<=24);
  assert.ok(events.some(event=>event.type==='pulse' && event.data.color==='#ffa52e'));
});

test('rotation moves bees and trail positions with the player',()=>{
  const {game}=setup();
  equip(game,'honey',3);equip(game,'bee',2);
  advance(game,12,{x:1,y:0});
  const bee=game.bees[0],pool=game.trail[0];
  const before=[bee.x/game.w,pool.y/game.h];
  game.resize(390/844);
  assert.ok(Math.abs(bee.x/game.w-before[0])<1e-6);
  assert.ok(Math.abs(pool.y/game.h-before[1])<1e-6);
});

test('cherry splits only once and gives two smaller, quicker targets',()=>{
  const {game,player}=setup();
  const adult=game.addMob('cherry',320,350);
  game.hit(adult,90,player);
  const kids=game.mobs.filter(mob=>mob.mini);
  assert.equal(kids.length,2);
  for (const child of kids) {
    assert.ok(child.speed>adult.speed && child.r<adult.r);
    game.hit(child,90,player);
  }
  assert.equal(game.kills,3);
  assert.equal(game.mobs.length,3);
});

test('blueberry keeps its distance and locks its aim before firing',()=>{
  const {game,player}=setup();
  const mob=game.addMob('blueberry',player.x+220,player.y);
  const position=mob.x;
  game.updateMobs(1/HZ);
  assert.equal(mob.x,position);
  mob.cold=0;
  game.updateMobs(1/HZ);
  assert.equal(mob.state,'cast');
  player.y+=110;
  advance(game,37);
  assert.equal(game.orbs.length,1);
  assert.equal(game.orbs[0].dy,0);
  assert.equal(game.orbs[0].blue,true);
});

test('nightmare charges and juice shots show their final directions before the player turns',()=>{
  const {game,player}=setup('nightmare');
  Object.assign(player,{moving:true,dirX:0,dirY:1});
  const lemon=game.addMob('lemon',player.x-220,player.y);
  lemon.cold=0;
  game.updateMobs(1/HZ);
  assert.equal(lemon.dy,0);
  game.wave=1;
  Object.assign(lemon,{state:'walk',cold:0});
  const shooter=game.addMob('blueberry',player.x+220,player.y);
  shooter.cold=0;
  game.updateMobs(1/HZ);
  const predicted=lemon.dy;
  assert.ok(predicted>0);
  assert.equal(shooter.volley.length,2);
  assert.equal(shooter.volley[0].dy,0);
  assert.ok(shooter.volley[1].dy>0);
  player.dirY=-1;
  player.y-=100;
  for (let frame=0;frame<37;frame++) game.updateMobs(1/HZ);
  assert.equal(lemon.state,'dash');
  assert.equal(lemon.dy,predicted);
  assert.deepEqual(game.orbs.map(({dx,dy})=>({dx,dy})),shooter.volley);
});

test('the crab locks each stripe and hits once, with room to sidestep or dash',()=>{
  for (const action of ['stand','sidestep','dash']) {
    const {game,player,events}=setup();
    game.beginElite(2);
    const crab=game.elite;
    game.updateMobs(.51);
    assert.equal(crab.state,'pinch');
    assert.equal(crab.axis,'y');
    assert.equal(crab.target.y,player.y);
    assert.ok(crab.duration*game.speed>crab.halfWidth);
    const target={...crab.target};
    game.updateMobs(crab.cold-.05);
    assert.equal(player.hp,100);
    if (action==='dash') game.dash({x:0,y:1});
    player.y+=crab.halfWidth+(action==='stand'?0:1);
    assert.deepEqual(crab.target,target);
    game.updateMobs(.06);
    assert.equal(crab.state,'snap');
    assert.equal(player.hp,action==='stand'?100-crab.damage:100);
    assert.equal(game.perfects,action==='dash'?1:0);
    game.updateMobs(.23);
    game.updateMobs(.16);
    assert.equal(crab.state,'pinch');
    assert.equal(crab.axis,'x');
    assert.equal(crab.target.x,player.x);
    assert.equal(events.filter(event=>event.type==='impact').length,1);
    assert.equal(game.shocks.length,0);
  }
});

test('a paused crab keeps its warning, which rescales on rotation and ends before the king',()=>{
  const {game,player}=setup('nightmare');
  game.ticks=140*HZ-1;
  game.step();
  const crab=game.elite;
  game.updateMobs(.51);
  assert.equal(crab.state,'pinch');
  assert.ok(crab.duration*game.speed>crab.halfWidth);
  game.pause();
  advance(game,HZ*2);
  assert.equal(crab.cold,crab.duration);
  game.resize(9/19.5);
  assert.equal(crab.target.y,player.y);
  game.resume();
  game.ticks=180*HZ-1;
  game.step();
  assert.equal(game.elite,null);
  assert.equal(game.eliteResults[2],'escaped');
  assert.equal(game.mobs.includes(crab),false);
  assert.equal(game.boss.state,'air');
  assert.equal(game.shocks.length,0);
  assert.equal(player.hp,100);
});

test('pepper warns before exploding and damages both sides without weapon credit',()=>{
  const {game,player,events}=setup();
  const pepper=game.addMob('pepper',player.x+74,player.y);
  const other=game.addMob('grape',player.x+133,player.y);
  advance(game,25);
  assert.equal(pepper.state,'fuse');
  assert.equal(player.hp,100);
  advance(game,30);
  assert.equal(player.hp,84);
  assert.equal(other.hp,0);
  assert.equal(game.damage.bubble,0);
  assert.equal(events.filter(event=>event.type==='slam').length,1);
});

test('knight blocks front damage, turns slowly, and exposes its back',()=>{
  const {game,player}=setup();
  const knight=game.addMob('knight',player.x+100,player.y);
  game.hit(knight,10,player);
  assert.equal(knight.maxHp-knight.hp,3);
  player.x=knight.x+100;
  game.updateMobs(1/HZ);
  game.hit(knight,10,player);
  assert.equal(knight.maxHp-knight.hp,13);
});

test('popcorn spawns a pair of mini grapes on each cycle',()=>{
  const {game,player}=setup();
  const parent=game.addMob('popcorn',player.x+350,player.y);
  parent.cold=0;
  game.step();
  assert.equal(game.mobs.filter(mob=>mob.mini).length,2);
  advance(game,212);
  assert.equal(game.mobs.filter(mob=>mob.mini).length,4);
});

test('lemon hits each companion once and shatters a frozen target',()=>{
  const {game,player}=setup();
  const lemon=game.addMob('lemon',player.x-300,player.y);
  Object.assign(lemon,{state:'aim',cold:0,dx:1});
  const first=dummy(game,-245),second=dummy(game,-155);
  second.frozen=300;
  advance(game,19);
  assert.equal(first.hp,first.maxHp-20);
  assert.ok(first.knockX>0);
  assert.equal(second.hp,0);
  assert.equal(game.damage.bubble,0);
});

test('elite chest attracts all candy and grants one to three free weapon levels',()=>{
  for (const count of [1,2,3]) {
    const {game,player}=setup();
    game.eventRandom=()=> (count-.5)/3;
    game.addDrop({x:12,y:12,xp:1,age:0});
    game.beginElite(0);
    game.hit(game.elite,1000,player);
    assert.ok(game.drops.every(drop=>drop.pull));
    const chest=game.drops.find(drop=>drop.type==='chest');
    assert.ok(chest);
    Object.assign(chest,{x:player.x,y:player.y,age:1});
    game.collect(1/HZ);
    assert.equal(game.items.bubble,1+count);
    assert.equal(game.level,1);
    assert.equal(game.reward,2);
    assert.equal(game.status,'playing');
  }
});

test('a chest heals when every equipped weapon is maxed and never fills an empty slot',()=>{
  const {game,player}=setup();
  game.eventRandom=()=>.9;
  game.items.bubble=4;
  player.hp=45;
  pickup(game,'chest');
  assert.equal(game.items.bubble,5);
  assert.equal(player.hp,69);
  assert.deepEqual(game.equipped,['bubble']);
});

test('magnet and blast apply immediately and contribute no weapon damage',()=>{
  const {game}=setup();
  game.addDrop({x:12,y:12,xp:1,age:0});
  pickup(game,'magnet');
  assert.ok(game.drops[0].pull);
  const mob=game.addMob('matcha',62,62);
  pickup(game,'blast');
  assert.equal(mob.hp,0);
  assert.equal(game.kills,1);
  assert.deepEqual(shares(game.damage,game.equipped),[0]);
});

test('giant lasts six active seconds, crushes small monsters and cannot block bullets',()=>{
  const {game,player}=setup();
  pickup(game,'giant');
  const mob=game.addMob('grape',player.x+35,player.y);
  game.step();
  assert.equal(mob.hp,0);
  game.hurt(10,{x:20,y:30});
  assert.equal(player.hp,90);
  game.pause();advance(game,HZ);game.resume();
  advance(game,6*HZ-2);
  assert.ok(game.giant);
  game.step();
  assert.ok(!game.giant);
});

test('combo is interrupted by damage or a break while the record survives',()=>{
  const {game,player,events}=setup();
  const kill=()=>game.hit(game.addMob('grape',20,20),90,player);
  for (let index=0;index<10;index++) kill();
  assert.equal(events.filter(event=>event.type==='combo').length,1);
  game.hurt(10,{x:20,y:20});
  kill();assert.equal(game.combo,1);
  game.ticks+=HZ;
  kill();assert.equal(game.combo,1);
  assert.equal(game.bestCombo,10);
});

test('king changes phases at 70% and 35%, chains landings and leaves a recovery window',()=>{
  const {game,player,events}=setup();
  game.beginBoss();
  const king=game.boss;
  Object.assign(king,{hp:1000,maxHp:1000,state:'walk',entry:false,cold:0});
  game.hit(king,299,player);
  assert.equal(king.stage,1);
  game.hit(king,1,player);
  assert.equal(king.stage,2);
  game.updateKing(king,1/HZ);
  assert.equal(king.jumps,2);
  for (let frame=0;frame<230;frame++) game.updateKing(king,1/HZ);
  assert.equal(king.state,'rest');
  assert.equal(king.jumps,0);
  assert.equal(game.orbs.length,18);
  game.hit(king,350,player);
  assert.equal(king.stage,3);
  game.updateKing(king,2);
  assert.ok(king.speed>100);
  assert.equal(events.filter(event=>event.type==='phase').length,2);
  game.hit(king,350,player);
  assert.equal(game.status,'won');
  assert.equal(game.orbs.length,0);
});

test('nightmare king predicts once per jump and ends each late combo with a single shock wave',()=>{
  for (const stage of [1,2,3]) {
    const {game,player}=setup('nightmare');
    game.beginBoss();
    const king=game.boss;
    assert.ok(king.armor>0);
    game.updateKing(king,1.26);
    assert.equal(game.shocks.length,0);
    Object.assign(king,{stage,state:'walk',cold:0});
    Object.assign(player,{moving:true,dirX:1,dirY:0});
    game.updateKing(king,1/HZ);
    assert.equal(king.jumps,stage);
    assert.ok(king.target.x>player.x);
    const first=king.target.x;
    player.dirX=-1;
    for (let remaining=stage;remaining>0;remaining--) {
      game.updateKing(king,king.cold+.01);
      assert.equal(king.state,'air');
      if (remaining===stage) assert.equal(king.target.x,first);
      game.updateKing(king,king.cold+.01);
      assert.equal(king.state,'rest');
      assert.equal(game.shocks.length,remaining===1 && stage>1?1:0);
      if (remaining>1) {
        game.updateKing(king,king.cold+.01);
        game.updateKing(king,1/HZ);
      }
    }
    assert.ok(king.cold>=1);
  }
});
