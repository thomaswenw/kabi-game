'use strict';

function areaHit(game,center,radius,damage,knock,weapon) {
  for (const mob of game.mobs.slice()) {
    if (touches(center,mob,radius+mob.r)) game.hit(mob,damage,center,knock,weapon,true);
  }
}

function lightning(game,level) {
  const targets=game.mobs.filter(canTarget);
  let first=null;
  const jumps=(level===1?4:level<4?6:8)+(game.legends.lightning?3:0);
  const struck=new Set();
  const chains=(level>=3?2:1)+(game.rushing?2:0);
  for (let chain=0;chain<chains;chain++) {
    let start=game.player;
    const points=[{x:start.x,y:start.y}];
    for (let index=0;index<jumps;index++) {
      let end=null, best=index===0?Infinity:165**2;
      for (const target of targets) {
        if (target.hp<=0 || struck.has(target)) continue;
        if (!index && !isMajor(target) && !touches(target,start,game.rushing?440:215)) continue;
        const gap=distance2(target,start);
        if (gap<best) { end=target; best=gap; }
      }
      if (!index && !chain) {
        if (!end) return;
        first=end;
      }
      if (!end && !index && chain && first.hp>0) end=first;
      if (!end) break;
      struck.add(end);
      points.push({x:end.x,y:end.y});
      game.hit(end,level>=4?30:22,start,44,'lightning');
      electrify(game,start,end);
      if (level===5 && !end.hp) {
        areaHit(game,end,88,24,88,'lightning');
        game.send('pulse',{x:end.x,y:end.y,r:88,color:'#ffcf35'});
      }
      start=end;
    }
    if (points.length>1) game.send('arc',{points});
  }
  game.cool.lightning=1.25/(1+game.bonuses.lightning*.15);
}

function updateLaser(game,level) {
  const player=game.player;
  if (game.cool.laser<=0) {
    const target=game.nearest(player);
    if (!target) return;
    game.beam={angle:Math.atan2(target.y-player.y,target.x-player.x),born:game.ticks,
      duration:level===5?78:level>=3?23:12,angles:[],width:level===1?8:15};
    game.cool.laser=game.rushing?.8:level>=4?1.5:2;
  }
  const beam=game.beam;
  if (!beam) return;
  const age=game.ticks-beam.born;
  if (age>=beam.duration) { game.beam=null; return; }
  const progress=age/beam.duration;
  const sweep=level===5?TAU*progress:(progress-.5)*.88;
  beam.angles=level<3?[beam.angle]:[beam.angle+sweep,beam.angle-sweep];
  if (game.rushing) beam.angles.push(beam.angle+age*.08+Math.PI*.5,beam.angle+age*.08-Math.PI*.5);
  if (game.legends.laser) beam.angles.push(...beam.angles.map(angle=>angle+Math.PI));
  for (const angle of beam.angles) shootRay(game,player,angle,beam.width,level===1?36:48);
}

function shatterIce(game,mob) {
  mob.frozen=0;
  const level=game.items.ice;
  const radius=game.ultimate==='ice'?138:level===5?104:68;
  game.send('pulse',{x:mob.x,y:mob.y,r:radius,color:'#68dbff'});
  if (level>=3) areaHit(game,mob,radius,level>=4?25:16,128,'ice');
}

function iceWave(game,level) {
  const player=game.player;
  const field=game.ultimate==='ice';
  const radius=(field?344:level===1?138:202)*(1+game.bonuses.ice*.15);
  if (!game.mobs.some(mob=>canTarget(mob) && touches(mob,player,radius+mob.r))) return;
  game.iceField={x:player.x,y:player.y,r:radius,end:game.ticks+(field?75:36)};
  if (game.rushing) scatterIce(game,player,14);
  game.send('pulse',{x:player.x,y:player.y,r:radius,color:'#68dbff'});
  for (const mob of game.mobs.slice()) {
    if (!canTarget(mob) || !touches(mob,player,radius+mob.r)) continue;
    game.hit(mob,field?62:level>=4?32:20,player,50,'ice');
    if (mob.hp>0 && !isMajor(mob)) mob.frozen=game.ticks+(field?72:48)+(game.legends.ice?30:0);
  }
  game.cool.ice=level>=4?2.4:3;
  if (level===5) {
    if (!game.secondWave) game.cool.ice=1.35;
    game.secondWave=!game.secondWave;
  }
  if (game.rushing) game.cool.ice=1.12;
}

function updateBees(game,level) {
  const count=[0,1,2,2,4,5][level]+(game.rushing?4:0);
  game.bees.length=count;
  const player=game.player;
  const swarm=level===5 && game.cool.bee<=0 && game.nearest(player);
  if (swarm) game.cool.bee=2.45;
  for (let index=0;index<count;index++) {
    const bee=game.bees[index] ??= {x:player.x,y:player.y,stingAt:0,diveAt:game.ticks+index*27,angle:0};
    bee.queen=index===4;
    if (swarm || !bee.target || bee.target.hp<=0 || bee.target.state==='air' || game.ticks%42===0)
      bee.target=swarm || game.nearest(player);
    const target=bee.target;
    const orbit=game.time*3+index*TAU/count;
    const center=target || player;
    if (target && (swarm || level>=3 && level<5 && game.ticks>=bee.diveAt)) {
      bee.angle=Math.atan2(target.y-bee.y,target.x-bee.x);
      bee.diveUntil=game.ticks+21;
      bee.diveAt=game.ticks+162;
      bee.struck=new Set();
    }
    bee.diving=game.ticks<bee.diveUntil;
    let travel=805*DT;
    if (!bee.diving) {
      const radius=target?target.r+6:48;
      const gapX=center.x+Math.cos(orbit)*radius-bee.x, gapY=center.y+Math.sin(orbit)*radius-bee.y;
      bee.angle=Math.atan2(gapY,gapX);
      travel=Math.min(Math.hypot(gapX,gapY),390*DT);
    }
    bee.x+=Math.cos(bee.angle)*travel;
    bee.y+=Math.sin(bee.angle)*travel;
    if (!(bee.big>game.ticks) && game.trail.some(pool=>touches(bee,pool,pool.r+10)) && react(game,'queen',bee,110))
      bee.big=game.ticks+139;
    const royal=bee.big>game.ticks;
    if (bee.diving) {
      for (const mob of game.mobs) {
        if (!canTarget(mob) || bee.struck.has(mob.id) || !touches(mob,bee,mob.r+(royal?32:14))) continue;
        bee.struck.add(mob.id);
        game.hit(mob,royal?75:bee.queen?55:28,bee,65,'bee');
      }
    } else if (target && game.ticks>=bee.stingAt && touches(bee,target,target.r+16)) {
      game.hit(target,royal?42:bee.queen?28:16,bee,32,'bee');
      bee.stingAt=game.ticks+(game.legends.bee?27:36);
    }
  }
}

function updateHoney(game,level) {
  const player=game.player, trail=game.trail;
  const capacity=level>=3?24:12;
  const ocean=game.ultimate==='honey';
  const last=trail.at(-1);
  if ((player.moving || ocean) && (!last || !touches(last,player,ocean?61:34))) {
    trail.push({x:player.x,y:player.y,r:(ocean?108:level>=3?48:33)*(game.legends.honey?1.4:1),
      end:game.ticks+Math.round((level>=3?200:105)*(1+game.bonuses.honey*.2))});
  }
  while (trail.length && (trail.length>capacity || trail[0].end<=game.ticks)) {
    const pool=trail.shift();
    if (level===5) {
      areaHit(game,pool,pool.r+20,18,82,'honey');
      game.send('pulse',{...pool,r:pool.r+20,color:'#ffa52e'});
    }
  }
  if (game.ticks%5) return;
  for (const mob of game.mobs) {
    if (!canTarget(mob)) continue;
    const covers=pool=>touches(mob,pool,mob.r+pool.r);
    if (!trail.some(covers)) continue;
    mob.sticky=game.ticks+16;
    if (game.ticks>=mob.honeyAt) {
      const hot=game.rushing || trail.some(pool=>pool.burn>game.ticks && covers(pool));
      if (level<2 && !hot) continue;
      mob.honeyAt=game.ticks+(hot?14:24);
      game.hit(mob,(ocean?25:level>=3?17:12)+(hot?9:0),player,0,'honey');
      if (hot) game.send('pulse',{x:mob.x,y:mob.y,r:46,color:'#ff9038'});
    }
  }
}

function updateArsenal(game) {
  updateSpecial(game);
  for (const id of game.equipped) {
    if (game.status!=='playing') return;
    const level=game.items[id];
    if (id==='bubble') game.updateShots(DT);
    if (id==='donut') game.updateRings(DT);
    if (id==='berry') game.updateBombs(DT);
    if (id==='lightning' && (game.cool.lightning-=DT)<=0) lightning(game,level);
    if (id==='laser') { game.cool.laser-=DT; updateLaser(game,level); }
    if (id==='ice' && (game.cool.ice-=DT)<=0) iceWave(game,level);
    if (id==='bee') { game.cool.bee-=DT; updateBees(game,level); }
    if (id==='honey') updateHoney(game,level);
  }
}
