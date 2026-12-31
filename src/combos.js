'use strict';

const PAIRS = {
  frost:{ids:['ice','berry'],name:'冰爆',tip:'草莓炸碎冻住的怪物',color:'#66d7ff'},
  electric:{ids:['honey','lightning'],name:'蜜糖电网',tip:'闪电沿相连的蜜迹传导',color:'#ffe94f'},
  caramel:{ids:['honey','laser'],name:'焦糖火线',tip:'激光点燃扫过的蜜迹',color:'#ff9438'},
  prism:{ids:['bubble','laser'],name:'泡泡折射',tip:'激光穿过泡泡时分叉',color:'#e294ff'},
  queen:{ids:['bee','honey'],name:'巨型蜂王',tip:'小蜜蜂沾蜜后变成蜂王',color:'#ffcc39'},
  jam:{ids:['donut','berry'],name:'爆浆甜圈',tip:'甜甜圈带上炸弹撞怪',color:'#ff85a4'},
  shard:{ids:['bubble','ice'],name:'冰晶弹',tip:'泡泡穿过冰波后命中分裂',color:'#61e3fb'}
};

function react(game,key,point,delay) {
  if (game.status!=='playing' || game.reactionAt[key]>game.ticks) return false;
  game.reactionAt[key]=game.ticks+delay;
  game.reactions++;
  game.send('reaction',{x:point.x,y:point.y,key});
  return true;
}

function scatterIce(game,point,count,skip) {
  for (let index=0;index<count;index++) {
    const angle=TAU*index/count+game.time;
    game.shots.push({x:point.x,y:point.y,vx:Math.cos(angle)*445,vy:Math.sin(angle)*445,
      weapon:'ice',damage:18,age:0,hit:skip===undefined?[]:[skip],left:2});
  }
}

function electrify(game,from,to) {
  if (!game.trail.length || game.reactionAt.electric>game.ticks) return;
  const deltaX=to.x-from.x,deltaY=to.y-from.y;
  const first=game.trail.find(pool=>{
    const fraction=clamp(((pool.x-from.x)*deltaX+(pool.y-from.y)*deltaY)/Math.max(1,distance2(from,to)),0,1);
    return touches(pool,{x:from.x+deltaX*fraction,y:from.y+deltaY*fraction},pool.r);
  });
  if (!first || !react(game,'electric',first,84)) return;
  const connected=new Set([first]);
  for (const source of connected) {
    source.zap=game.ticks+30;
    for (const pool of game.trail) if (touches(pool,source,source.r+pool.r)) connected.add(pool);
  }
  const pools=[...connected];
  for (const mob of game.mobs.slice()) {
    if (pools.some(pool=>touches(mob,pool,mob.r+pool.r))) game.hit(mob,28,first,55,'lightning',true);
  }
  if (pools.length>1) game.send('arc',{points:game.trail.filter(pool=>connected.has(pool))});
}

function shootRay(game,source,angle,width,damage,split=false) {
  const dirX=Math.cos(angle),dirY=Math.sin(angle);
  const crosses=(point,pad)=>{
    const gapX=point.x-source.x,gapY=point.y-source.y;
    return gapX*dirX+gapY*dirY>=0 && Math.abs(gapX*dirY-gapY*dirX)<=width+pad;
  };
  for (const mob of game.mobs) {
    if (!canTarget(mob) || game.ticks<mob.laserUntil || !crosses(mob,mob.r)) continue;
    mob.laserUntil=game.ticks+12;
    game.hit(mob,damage,source,52,'laser',split);
  }
  if (split) return;
  for (const pool of game.trail) {
    if (pool.burn>game.ticks || !crosses(pool,pool.r)) continue;
    pool.burn=game.ticks+96;
    react(game,'caramel',pool,100);
  }
  if (game.reactionAt.prism>game.ticks) return;
  const bubble=game.shots.find(shot=>shot.weapon==='bubble' && !shot.split && shot.age>.055 && crosses(shot,12));
  if (bubble && react(game,'prism',bubble,44)) {
    bubble.split=true;
    for (const side of [-1,1]) {
      const direction=angle+side*.6;
      game.send('ray',{x:bubble.x,y:bubble.y,angle:direction,width:9});
      shootRay(game,bubble,direction,9,33,true);
    }
  }
}

function updateGalaxy(game) {
  let orb=game.special;
  if (!orb && game.ticks>=game.specialAt) {
    const player=game.player,target=game.nearest(player);
    if (!target) return;
    const angle=Math.atan2(target.y-player.y,target.x-player.x);
    orb=game.special={x:player.x,y:player.y,dx:Math.cos(angle),dy:Math.sin(angle),caught:[],end:game.ticks+68};
    game.specialAt=game.ticks+132;
  }
  if (!orb) return;
  orb.x+=orb.dx*6;
  orb.y+=orb.dy*6;
  for (const mob of game.mobs) {
    if (!canTarget(mob) || mob.swallowed || !touches(orb,mob,52+mob.r)) continue;
    if (isMajor(mob)) { orb.end=game.ticks; break; }
    mob.swallowed=true;
    orb.caught.push(mob);
    if (orb.caught.length>=6) break;
  }
  for (const [index,mob] of orb.caught.entries()) {
    mob.x=orb.x+Math.cos(game.time*5+index*2.4)*22;
    mob.y=orb.y+Math.sin(game.time*5+index*2.4)*22;
  }
  if (orb.caught.length<6 && game.ticks<orb.end && orb.x>28 && orb.y>28 && orb.x<game.w-28 && orb.y<game.h-28) return;
  for (const mob of orb.caught) mob.swallowed=false;
  game.special=null;
  areaHit(game,orb,132,94,280,'bubble');
  game.send('pulse',{x:orb.x,y:orb.y,r:132,color:'#ad91ff'});
}

function updateSpecial(game) {
  const id=game.ultimate,player=game.player;
  if (game.iceField?.end<=game.ticks) game.iceField=null;
  if (game.rushing && game.items.berry && game.ticks%15===0) {
    const target=game.nearest(player);
    if (target) game.throwBerry({x:target.x,y:target.y-225},target,'rain',90,24,.32);
  }
  if (id==='bubble') return updateGalaxy(game);
  if (id==='laser') {
    for (let index=0;index<2;index++) {
      const orbit=game.time*2.3+index*Math.PI;
      const satellite=game.satellites[index]??={};
      satellite.x=player.x+98*Math.cos(orbit);
      satellite.y=player.y+98*Math.sin(orbit);
      const target=game.nearest(player);
      satellite.active=!!target && game.ticks%84<40;
      if (!satellite.active) continue;
      satellite.angle=Math.atan2(target.y-satellite.y,target.x-satellite.x)+Math.sin(game.time*6)*.32*(index?1:-1);
      shootRay(game,satellite,satellite.angle,9,32);
    }
    return;
  }
  if (!['lightning','bee','berry'].includes(id)) return;
  const target=game.nearest(player);
  if (id==='berry') {
    if (!game.special && target && game.ticks>=game.specialAt) {
      game.special={x:target.x,y:target.y,shots:0};
      game.specialAt=game.ticks;
    }
    if (!game.special || game.ticks<game.specialAt) return;
    const volcano=game.special,angle=volcano.shots*2.4;
    const point=volcano.shots%2?{x:volcano.x+Math.cos(angle)*112,y:volcano.y+Math.sin(angle)*112}:game.nearest(volcano);
    game.throwBerry(volcano,point||volcano,'lava',84,31,.44);
    if (++volcano.shots===7) game.special=null;
    game.specialAt=game.ticks+(game.special?13:124);
    return;
  }
  const source=game.special??={x:player.x,y:player.y-78};
  const hive=id==='bee',center=hive?player:target||player;
  source.x+=(center.x+(hive?Math.cos(game.time*2)*74:0)-source.x)*.09;
  source.y+=(center.y-90-source.y)*.09;
  if (!target || game.ticks<game.specialAt) return;
  if (hive) {
    for (const offset of [-1,0,1]) game.trackingShot(source,target,14,'bee',offset);
  } else {
    game.send('arc',{points:[{...source},{x:target.x,y:target.y}]});
    areaHit(game,target,107,39,95,'lightning');
    game.send('pulse',{x:target.x,y:target.y,r:107,color:'#ffcf35'});
  }
  game.specialAt=game.ticks+(hive?52:46);
}
