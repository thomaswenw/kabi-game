// Playtest bot. It can only issue movement, dash and draft actions. It observes
// the current frame and never reads the seed, spawn schedule or future RNG.
import {pathToFileURL} from 'node:url';
import {Run, HZ,chooseCard} from './simulate.mjs';

const directions=Array.from({length:16},(_,i)=>({x:Math.cos(i*Math.PI/8),y:Math.sin(i*Math.PI/8)}));
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

export class Pilot {
  constructor(period=7) {this.period=period;this.heading={x:0,y:0};this.dash=false;}
  steer(g) {
    this.dash=false;
    if(g.ticks%this.period)return this.heading;
    const p=g.player,b=g.bounds();
    let best=-Infinity, heading=this.heading;
    const speed=g.speed;
    const ahead=[.13,.34,.64];
    const hazards=[];
    const pinch=g.elite?.state==='pinch' ? g.elite : null;
    let panic=false;
    const add=(x,y,r,weight,when)=>{
      if(when<.16 && Math.hypot(x-p.x,y-p.y)<r+8)panic=true;
      hazards.push({x,y,r,weight,when});
    };
    for(const m of g.mobs){
      if(m.hp<=0)continue;
      if(m.state==='fuse') {
        add(m.x,m.y,135,650,m.cold);
        continue;
      }
      if(m.target && (m.state==='air'||m.state==='aim')){
        const t=m.cold+(m.state==='aim'?.58:0);
        add(m.target.x,m.target.y,m.landingRadius+13,1040,Math.min(1,t));
      }
      if(m.state==='air'||m.frozen>g.ticks+18||gap(p,m)>415||(g.giant&&!m.elite&&m.kind!=='king'))continue;
      for(const t of ahead){
        const leap=m.kind==='lemon'&&(m.state==='dash'||m.state==='aim');
        const vel=leap?(m.elite?690:528):m.state==='walk'?m.speed:0;
        const f=leap?Math.max(0,t-(m.state==='aim'?m.cold:0)):t;
        add(m.x+vel*m.dx*f,m.y+vel*m.dy*f,m.r+18,t<.2?420:t<.5?220:110,t);
      }
    }
    for(const o of g.orbs){
      if(gap(p,o)>276)continue;
      for(const t of ahead)add(o.x+o.dx*o.speed*t,o.y+o.dy*o.speed*t,30,290,t);
    }
    const goodies=g.drops.filter(d=>!d.pull && (!d.xp || g.goal) && gap(p,d)<370);
    const horizon=.64;
    for(const shock of g.shocks)if(!shock.touched && Math.abs(gap(shock,p)-shock.r)<55)panic=true;
    if(pinch && pinch.cold<.16 && Math.abs(p[pinch.axis]-pinch.target[pinch.axis])<=pinch.halfWidth)panic=true;
    const avoid=panic && !g.dashWait && p.shield<.14;
    for(const v of directions){
      let score=6*(v.x*this.heading.x+v.y*this.heading.y);
      const advance=t=>speed*t+(avoid?Math.min(1,t/.18)*90:0);
      const toward=(dir,key,t)=>{
        const x=key==='x';
        return clamp(p[key]+dir*advance(t),x?b.left:b.top,x?b.right:b.bottom);
      };
      const q={x:toward(v.x,'x',horizon),y:toward(v.y,'y',horizon)};
      score+=Math.min(35,q.x-b.left,b.right-q.x,q.y-b.top,b.bottom-q.y)*.22;
      score+=gap(q,p)*.045;
      if(pinch && !(avoid && pinch.cold<.24) && p.shield<pinch.cold){
        const axis=pinch.axis;
        const offset=toward(v[axis],axis,Math.min(horizon,pinch.cold))-pinch.target[axis];
        if(Math.abs(offset)<=pinch.halfWidth+6)score-=540;
      }
      for(const h of hazards){
        if((avoid&&h.when<.24)||p.shield>h.when)continue;
        const x=toward(v.x,'x',h.when)-h.x, y=toward(v.y,'y',h.when)-h.y;
        if(x*x+y*y>(h.r+31)**2)continue;
        const d=Math.sqrt(x*x+y*y)-h.r;
        score-=d<0?h.weight+(1-d)*.6:(31-d)*.48;
      }
      for(const shock of g.shocks){
        if(shock.touched)continue;
        for(const t of ahead)if(!(avoid&&t<.24)&&Math.abs(Math.hypot(shock.x-toward(v.x,'x',t),shock.y-toward(v.y,'y',t))-shock.r-t*shock.speed)<29)score-=380;
      }
      for(const d of goodies){
        const amount=d.type?32:d.xp?Math.min(6,d.xp):(p.maxHp-p.hp>12?28:0);
        score+=amount*Math.max(0,1-gap(q,d)/178)*2.6;
      }
      if(g.elite&&!g.boss)score-=Math.abs(gap(q,g.elite)-137)*.041;
      if(g.boss)score-=Math.abs(gap(q,g.boss)-209)*.064;
      if(score>best){best=score;heading=v;}
    }
    this.dash=avoid;
    return this.heading=heading;
  }
}

export function tactical(seed,mode='nightmare',aspect=16/9,plan='balanced',period=7,trace=null){
  const pilot=new Pilot(period);
  const g=new Run(aspect,seed,trace||(()=>{}),mode);
  let health;
  for(let i=0;i<HZ*360;i++){
    if(g.status==='level')g.upgrade(chooseCard(g,plan));
    if(g.status!=='playing')break;
    if(g.ticks===HZ*180)health=g.player.hp;
    const v=pilot.steer(g);
    if(pilot.dash)g.dash(v);
    g.step(v);
  }
  return {mode,plan,seed,aspect,t:Math.round(g.time),status:g.status,level:g.level,hp:g.player.hp,
    bossHP:health,elites:g.eliteKills,perfect:g.perfects,best:g.bestCombo,ssrs:g.ssrs,
    build:g.equipped.map(id=>id+g.items[id]).join(' ')};
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const results=[];
  const seeds=Number(process.argv[2])||2;
  const plans=process.argv[3]?[process.argv[3]]:['balanced','burst','guard','swarm'];
  for(const mode of process.argv[4]?[process.argv[4]]:['normal','nightmare']){
    for(const plan of plans)for(let i=0;i<seeds;i++)for(const a of [16/9,9/19.5])
      results.push(tactical(115+i*49,mode,a,plan,Number(process.argv[5])||7));
  }
  console.table(results);
}
