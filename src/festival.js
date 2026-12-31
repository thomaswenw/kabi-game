'use strict';

const FORMATIONS = {
  train:{name:'葡萄长龙',tip:'长龙会拐弯，从侧面切进去'},
  convoy:{name:'柠檬车队',tip:'对准车队缺口，穿过两排柠檬'},
  cherries:{name:'樱桃军团',tip:'两翼包抄，击破后还会分裂'},
  escort:{name:'辣椒运输队',tip:'引爆大辣椒，连护卫一起炸飞'},
  shield:{name:'饼干盾墙',tip:'绕到盾后，先打蓝莓射手'},
  party:{name:'爆米花派对',tip:'马上一起爆出小软糖，先清妈妈'}
};
const VARIANTS = {
  gold:{name:'黄金软糖',tip:'快追！击破撒出一大把糖果',color:'#ffba18',icon:'candy'},
  crystal:{name:'水晶软糖',tip:'击破后会飞出一圈碎片',color:'#52ddff',icon:'ice'},
  leader:{name:'领队软糖',tip:'击破领队，周围小怪一起眩晕',color:'#ff6685',icon:'crown'},
  bounce:{name:'弹力软糖',tip:'受击会反弹，留意它的轨迹',color:'#ac80ff',icon:'bubble'},
  treasure:{name:'宝箱软糖',tip:'快追！击破掉落强化宝箱',color:'#ff8625',icon:'chest'},
  rainbow:{name:'彩虹软糖',tip:'击破获得巨大化和暴走能量',color:'#38edb1',icon:'star'}
};
const FRIEND_SKILLS={grape:'葡萄突击',lemon:'闪电三连击',crab:'巨钳横扫'};

function planEncounters(seed) {
  const random=makeRandom(seed^0x6e39ad);
  const pick=list=>list.splice(Math.floor(random()*list.length),1)[0];
  const formations=[['train','convoy'],['cherries','escort'],['shield','party']].map(pick);
  const variants=Object.keys(VARIANTS);
  const mutants=[14,66,114,168].map(at=>({at,id:pick(variants),side:random()<.5?1:-1}));
  return {formations,mutants};
}

function spawnFormation(game,index) {
  const id=game.schedule.formations[index];
  const bounds=game.bounds(), horizontal=game.w>=game.h;
  const length=horizontal?game.w:game.h;
  const start=horizontal?bounds.top:bounds.left;
  const span=(horizontal?bounds.bottom:bounds.right)-start;
  const forward=(horizontal?game.player.x:game.player.y)>length/2?1:-1;
  const count=Math.round(SURGES[index].count*game.spawnScale);
  const columns=Math.max(5,Math.floor(span/50));
  const gap=Math.floor(columns/2);
  const guards=[];
  const speed=(id==='convoy'?350:id==='train'?276:id==='shield'?115:166)*game.mode.speed;
  for (let indexInLine=0;indexInLine<count;indexInLine++) {
    let sign=forward, depth=0, cross=0, kind='grape';
    const column=indexInLine%columns, row=Math.floor(indexInLine/columns);
    const lane=start+(column+.5)*span/columns;
    const offset=column-(columns-1)/2;
    if (id==='train') {
      depth=indexInLine*31;
      cross=start+span/2;
    } else if (id==='convoy') {
      const slot=indexInLine%(columns-2);
      cross=start+(slot+.5+(slot>=gap-1?2:0))*span/columns;
      depth=Math.floor(indexInLine/(columns-2))*110;
      kind='lemon';
    } else if (id==='cherries') {
      sign=indexInLine%2?1:-1;
      const order=Math.floor(indexInLine/2);
      cross=start+(order%columns+.5)*span/columns;
      depth=Math.abs(order%columns-(columns-1)/2)*36+Math.floor(order/columns)*68;
      kind='cherry';
    } else if (id==='escort') {
      kind=indexInLine===0?'pepper':indexInLine%4===1?'matcha':'grape';
      cross=indexInLine===0?start+span/2:lane;
      depth=indexInLine===0?78:row*58+Math.max(0,2-Math.abs(offset))*81;
    } else {
      kind=id==='shield'?(row===0?'knight':row===1?'blueberry':'grape'):(row===0?'popcorn':'grape');
      cross=lane;
      depth=row*58;
    }
    const along=sign===1?-24-depth:length+24+depth;
    const mob=game.regular(kind,horizontal?along:cross,horizontal?cross:along);
    if (!mob) break;
    mob.state='march';
    mob.queued=true;
    mob.dx=horizontal?sign:0;
    mob.dy=horizontal?0:sign;
    mob.face=horizontal?sign:mob.face;
    mob.guard=Math.atan2(mob.dy,mob.dx);
    const travel=id==='convoy'?length*.86+depth:id==='train'?length*.68+depth:
      id==='shield'||id==='party'?Math.max(330,depth+145):length*.4;
    mob.march={id,speed,remaining:travel,horizontal,sign};
    if (kind==='pepper') {
      mob.r=38;
      mob.hp=mob.maxHp=mob.hp*4;
      mob.cargo=true;
    }
    if (kind==='knight') {
      mob.armor=mob.maxArmor=mob.hp*.65;
      guards[column]=mob;
    }
    if (kind==='blueberry') mob.guardian=guards[column];
    if (id==='party' && kind==='popcorn') mob.partyAt=game.ticks+HZ*1.25;
  }
  let delay=HZ*1.65;
  for (const friend of game.friends) {
    if (friend.assisted) continue;
    friend.assisted=true;
    friend.ready=game.ticks+delay;
    delay+=HZ;
  }
  game.send('surge',FORMATIONS[id]);
}

function march(game,mob,dt) {
  const move=mob.march;
  const step=move.speed*dt*(mob.sticky>game.ticks?.5:1);
  const axis=move.horizontal?'x':'y', lateral=move.horizontal?'y':'x';
  mob[axis]+=move.sign*step;
  move.remaining-=step;
  if (mob.queued && mob[axis]>=0 && mob[axis]<=(move.horizontal?game.w:game.h)) mob.queued=false;
  if (move.id==='train') mob[lateral]=(move.horizontal?game.h:game.w)/2+Math.sin(mob[axis]/107)*112;
  if (mob.partyAt && game.ticks>=mob.partyAt) {
    game.summonGrapes(mob,3);
    game.send('puff',mob);
    mob.partyAt=0;
    mob.cold=3.5;
  }
  if (move.remaining<=0 || (mob.cargo && touches(mob,game.player,155))) {
    mob.state='walk';
    mob.queued=false;
    mob.guardian=null;
    mob.march=null;
    if (mob.kind==='blueberry' || mob.cargo) mob.cold=0;
  }
}

function spawnMutant(game,event) {
  const player=game.player, horizontal=game.w>=game.h;
  const point=game.contain({
    x:horizontal?(player.x<game.w/2?game.w-100:100):game.w*(.5+.23*event.side),
    y:horizontal?game.h*(.5+.23*event.side):(player.y<game.h/2?game.h-125:125)
  },25);
  const mob=game.regular('grape',point.x,point.y);
  if (!mob) return;
  mob.variant=event.id;
  mob.r=25;
  mob.hp=mob.maxHp=Math.round(mob.hp*(game.wave?5:3));
  mob.expires=game.ticks+HZ*11;
  if (['treasure','gold'].includes(event.id)) mob.state='flee';
}

function updateVariant(game,mob,dt) {
  if (game.ticks>=mob.expires) {
    mob.hp=0;
    game.send('puff',mob);
    return;
  }
  if (mob.variant==='leader' && game.ticks%10===0) {
    for (const other of game.mobs) {
      if (other!==mob && !isMajor(other) && touches(mob,other,182)) other.haste=game.ticks+12;
    }
  }
  if (mob.state==='flee') {
    const player=game.player;
    const turn=Math.atan2(mob.y-player.y,mob.x-player.x)+Math.sin(mob.age*2)*1.22;
    const angle=touches(mob,player,310)?turn:mob.phase+mob.age*.86;
    mob.x+=Math.cos(angle)*dt*150;
    mob.y+=Math.sin(angle)*dt*150;
    game.contain(mob,15);
  }
  if (mob.variant==='bounce' && mob.bounceUntil>game.ticks) {
    mob.x+=mob.vx*dt;
    mob.y+=mob.vy*dt;
    const bounds=game.bounds();
    if (mob.x<bounds.left || mob.x>bounds.right) mob.vx*=-1;
    if (mob.y<bounds.top || mob.y>bounds.bottom) mob.vy*=-1;
    game.contain(mob);
    if (game.ticks%4===0) game.send('dash',mob);
  }
}

function defeatVariant(game,mob) {
  const drop={x:mob.x,y:mob.y,age:0,pull:true,phase:mob.phase,xp:0};
  if (mob.variant==='gold') {
    for (let index=0;index<12;index++) {
      const angle=TAU*index/12;
      game.addDrop(game.contain({...drop,x:mob.x+Math.cos(angle)*86,y:mob.y+Math.sin(angle)*86,xp:3}));
    }
    game.charge(14);
  }
  if (mob.variant==='treasure') game.addDrop({...drop,type:'chest'});
  if (mob.variant==='rainbow') {
    game.addDrop({...drop,type:'giant'});
    game.charge(30);
  }
  if (mob.variant==='crystal') game.emitOrbs(mob,game.nightmare?12:8,143);
  if (mob.variant==='leader') {
    for (const other of game.mobs) {
      if (!isMajor(other) && touches(mob,other,222)) {
        other.haste=0;
        other.stun=game.ticks+HZ*2;
      }
    }
  }
  game.send('pulse',{x:mob.x,y:mob.y,r:mob.variant==='leader'?222:98,color:VARIANTS[mob.variant].color});
}

function updateFriends(game) {
  const player=game.player;
  for (const [index,friend] of game.friends.entries()) {
    const behind=game.friends[index-1] || player;
    const gap=Math.sqrt(distance2(behind,friend));
    const travel=Math.max(0,gap-(index?37:59))*.14/Math.max(1,gap);
    friend.x+=(behind.x-friend.x)*travel;
    friend.y+=(behind.y-friend.y)*travel;
    if (!friend.ready || game.ticks<friend.ready) continue;
    if (game.boss?.state==='air') continue;
    const targets=game.mobs.filter(mob=>canTarget(mob) && mob.x>0 && mob.x<game.w && mob.y>0 && mob.y<game.h);
    const ranks=targets.filter(mob=>mob.march);
    const priority=ranks.length?ranks:targets;
    const target=game.boss || priority[Math.floor(priority.length/2)];
    if (!target) continue;
    friend.ready=0;
    game.send('assist',{x:friend.x,y:friend.y,kind:friend.kind});
    if (friend.kind==='grape') {
      for (let index=0;index<7;index++) {
        const goal=priority[Math.floor(index*priority.length/7)] || target;
        game.trackingShot(friend,goal,42,'grape',TAU*index/7);
      }
    } else {
      game.aids.push({x:target.x,y:target.y,kind:friend.kind,at:game.ticks,pass:0});
    }
  }
  for (const aid of game.aids) {
    if (!aid.at || game.ticks<aid.at || game.boss?.state==='air') continue;
    const crab=aid.kind==='crab';
    const target=game.boss || game.nearest(aid);
    if (!target) {aid.at=0;continue;}
    aid.x=target.x;
    aid.y=target.y;
    const vertical=crab ? game.h>game.w : aid.pass===1;
    const width=crab?128:57;
    const axis=vertical?'x':'y';
    game.send('sweep',{x:aid.x,y:aid.y,kind:aid.kind,vertical,width,length:vertical?game.h:game.w});
    for (const mob of game.mobs.slice()) {
      if (Math.abs(mob[axis]-aid[axis])<=width+mob.r)
        game.hit(mob,crab?168:62,player,crab?540:410,'friend',true);
    }
    aid.at=!crab && ++aid.pass<3?game.ticks+27:0;
  }
  game.aids=game.aids.filter(aid=>aid.at);
}
