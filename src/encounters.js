'use strict';

const isMajor=mob=>mob.elite || mob.kind==='king';
const canTarget=mob=>mob.hp>0 && mob.state!=='air' && !mob.queued;
const PICKUPS={magnet:'全屏吸糖',blast:'糖果炸弹',giant:'巨大化',chest:'精英宝箱'};

function spawnKind(time,roll) {
  if (time<15) return 'grape';
  if (roll<.14) return 'lemon';
  if (roll<.26) return 'cherry';
  if (time>=38 && roll<.36) return 'matcha';
  if (time>=60 && roll<.46) return 'blueberry';
  if (time>=75 && roll<.55) return 'pepper';
  if (time>=120 && roll<.65) return 'knight';
  if (time>=130 && roll<.71) return 'popcorn';
  return 'grape';
}

function updateSpecialMob(game,mob,dt) {
  const player=game.player;
  mob.cold-=dt;
  if (mob.kind==='knight') {
    const angle=Math.atan2(player.y-mob.y,player.x-mob.x)-mob.guard;
    mob.guard+=clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-dt*1.15,dt*1.15);
  } else if (mob.kind==='blueberry') {
    const gap=Math.sqrt(distance2(mob,player));
    if (mob.state==='cast') {
      if (mob.cold<=0) {
        for (const shot of mob.volley) {
          game.orbs.push({x:mob.x,y:mob.y,...shot,speed:178*game.mode.speed,
            age:0,life:4.2,blue:true,damage:10});
        }
        mob.state='walk';
        mob.cold=2.6;
      }
      return 0;
    }
    if (mob.cold<=0 && gap<400 && mob.x>0 && mob.y>0 && mob.x<game.w && mob.y<game.h) {
      game.aim(mob);
      mob.volley=[{dx:mob.dx,dy:mob.dy}];
      if (game.nightmare && player.moving) {
        const target=game.predict(1.15);
        const angle=Math.atan2(target.y-mob.y,target.x-mob.x);
        const dx=Math.cos(angle),dy=Math.sin(angle);
        if (dx*mob.dx+dy*mob.dy<.985) mob.volley.push({dx,dy});
      }
      mob.state='cast';
      mob.cold=.6;
      return 0;
    }
    if (gap<184 && mob.x>32 && mob.y>32 && mob.x<game.w-32 && mob.y<game.h-32) return -.68;
    if (gap<290 && mob.x>0 && mob.y>0 && mob.x<game.w && mob.y<game.h) return 0;
  } else if (mob.kind==='pepper') {
    if (mob.state==='walk' && touches(mob,player,mob.cargo?155:92)) {
      mob.state='fuse';
      mob.cold=.88;
      game.send('warning',mob);
    } else if (mob.state==='fuse' && mob.cold<=0) {
      mob.hp=0;
      const radius=mob.cargo?178:116;
      game.send('slam',{x:mob.x,y:mob.y,r:radius});
      areaHit(game,mob,radius,mob.cargo?150:76,420,'blast');
      if (game.status==='playing' && game.checkEvade(mob,radius+player.r)) game.hurt(mob.damage,mob);
    }
  } else if (mob.kind==='popcorn' && mob.cold<=0 && touches(mob,player,470)) {
    game.summonGrapes(mob,2);
    mob.cold=3.5;
    game.send('puff',mob);
  }
  return 1;
}

function ramCrowd(game,lemon) {
  for (const mob of game.mobs) {
    if (mob===lemon || isMajor(mob) || !mob.hp || lemon.rammed.has(mob.id) || !touches(mob,lemon,mob.r+lemon.r)) continue;
    lemon.rammed.add(mob.id);
    const frozen=mob.frozen>game.ticks;
    if (frozen) shatterIce(game,mob);
    game.hit(mob,frozen?mob.hp*4:20,lemon,580,'ram');
    game.send('impact',mob);
  }
}

function defeatMob(game,mob) {
  if (mob.cargo) {
    areaHit(game,mob,185,140,420,'blast');
    game.send('burst',{x:mob.x,y:mob.y,r:185,count:4});
  }
  game.combo=game.ticks<=game.comboUntil?game.combo+1:1;
  game.comboUntil=game.ticks+48;
  game.bestCombo=Math.max(game.bestCombo,game.combo);
  if (game.combo===10 || game.combo%25===0) game.send('combo',{...game.player,count:game.combo});
  if (mob.kind==='cherry' && !mob.mini) {
    for (const side of [-1,1]) {
      const child=game.regular('cherry',mob.x+side*18,mob.y);
      if (!child) break;
      child.r=12;
      child.mini=true;
      child.hp=child.maxHp=Math.ceil(child.hp*.4);
      child.knockX=side*235;
      child.speed*=1.36;
    }
  }
  if (mob.elite || game.ticks<game.nextPickup || game.eventRandom()>.14) return;
  const type=['magnet','blast','giant'][Math.floor(game.eventRandom()*3)];
  game.addDrop(game.contain({x:mob.x,y:mob.y,type,xp:0,age:0,phase:mob.phase}));
  game.nextPickup=game.ticks+HZ*17;
}

function usePickup(game,drop) {
  const type=drop.type, player=game.player;
  let label=PICKUPS[type];
  if (type==='magnet') game.attract(Infinity);
  if (type==='blast') {
    areaHit(game,player,Infinity,110,410,'blast');
    game.send('pulse',{x:player.x,y:player.y,r:310,color:'#ff7393'});
  }
  if (type==='giant') game.giantUntil=game.ticks+HZ*6;
  if (type==='chest') {
    const count=1+Math.floor(game.eventRandom()*3);
    const rewards=[];
    for (let index=0;index<count;index++) {
      const ids=game.equipped.filter(id=>game.items[id]<5);
      if (!ids.length) {
        game.heal(12);
        rewards.push('回血');
        continue;
      }
      const id=ids[Math.floor(game.eventRandom()*ids.length)];
      strengthen(game,id);
      rewards.push(UPGRADES[id].name);
    }
    label='宝箱 ×'+count+' · '+rewards.join('、');
  }
  game.send('powerup',{x:player.x,y:player.y,type,label});
}
