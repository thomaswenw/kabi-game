// No rendering, network, DOM or external libraries. Run with node tests/simulate.mjs.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const source = ['rules','skills','combos','encounters','festival','engine'].map(name=>readFileSync(new URL('../src/'+name+'.js',import.meta.url),'utf8')).join('\n');
export const { Run, HZ, CREATURE, LIMIT, ELITES, MODES, MAX_LEVEL, fieldSize, draft, rollQuality, gradeFor, shares, DODGE, WEAPONS } =
  Function(source+'\nreturn {Run, HZ, CREATURE, LIMIT, ELITES, MODES, MAX_LEVEL, fieldSize, draft, rollQuality, gradeFor, shares, DODGE, WEAPONS};')();

export function chooseCard(g,plan='balanced') {
  const priorities = {burst:['laser','lightning','bubble','berry'],guard:['donut','ice','honey','bubble'],swarm:['bee','berry','bubble','lightning']};
  const best = o=>{
    if(o.id==='milk' && g.player.hp<45) return 15;
    if(o.ultimate) return 14;
    if (o.treat) return o.rank==='SSR'?8:0;
    const index=(priorities[plan]||[plan]).indexOf(o.id);
    return 10-o.level+(o.rank==='SSR'?2:o.rank==='SR'?.79:0)+(index<0?0:4-index*.5);
  };
  return g.options.map((o,i)=>({score:best(o),i})).sort((a,b)=>b.score-a.score)[0].i;
}

export function simulate(seed, plan='balanced', aspect=16/9, movement='circle', mode='normal') {
  let peak=0, drops=0, bossHp=0, damage=0, jumps=0, bossLevel=0;
  const levels=[], elites=[], at=[];
  const run=new Run(aspect,seed,(name,event)=>{
    if(name==='hurt') damage+=event.amount;
    if(name==='slam') jumps++;
    if(name==='level') levels.push(Math.round(run.time));
    if(name==='reward') elites.push(Math.round(run.time));
    if(name==='wave' && event.wave===3){bossHp=run.player.hp;bossLevel=run.level;}
  },mode);
  let angle=0;
  const input={x:0,y:0};
  for (let frame=0;frame<360*HZ;frame++) {
    if(run.status==='level') run.upgrade(chooseCard(run,plan));
    if(run.status!=='playing') break;
    if(movement!=='idle') {
      const rx=run.w*0.27, ry=run.h*0.255;
      const x=run.w/2+rx*Math.cos(angle), y=run.h/2+ry*Math.sin(angle);
      input.x=(x-run.player.x)/10;
      input.y=(y-run.player.y)/10;
      if(Math.hypot(input.x,input.y)<2) angle+=0.10;
      if(movement==='stop' && frame%(3*HZ)<HZ) {input.x=0;input.y=0;}
      if(movement==='dash' && !run.dashWait) {
        const nearby=m=>Math.hypot(m.x-run.player.x,m.y-run.player.y)<(m.r||10)+34;
        if(run.mobs.some(nearby)||run.orbs.some(nearby))run.dash(input);
      }
    }
    run.step(input);
    if(run.ticks%1800===0) at.push([run.kills,run.player.hp,run.level,run.mobs.length]);
    peak=Math.max(peak,run.mobs.length);
    drops=Math.max(drops,run.drops.length);
  }
  return {seed,plan,movement,mode,equipped:run.equipped,aspect,status:run.status,time:Math.floor(run.time),peak,kills:run.kills,hp:run.player.hp,
    bossHp,bossLevel,jumps,level:run.level,damage,dealt:run.damage,perfects:run.perfects,ssrs:run.ssrs,
    items:run.items,drops,levels,elites,at,ultimate:run.ultimate,rushes:run.rushes,grazes:run.grazes,reactions:run.reactions};
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const stats=[];
  const count=Number(process.argv[2]) || 2;
  const average=(s,k)=>Math.round(s.reduce((v,r)=>v+r[k],0)/s.length);
  for(const mode of Object.keys(MODES)){
    for(const plan of ['balanced','burst','guard','swarm']){
      for(const move of ['circle','dash','idle']){
        const set=[];
        for(let i=0;i<count;i++) for(const aspect of [16/9,9/19.5])
          set.push(simulate(115+i*49,plan,aspect,move,mode));
        const wins=set.filter(r=>r.status==='won');
        stats.push({mode,plan,move,runs:set.length,boss:set.filter(r=>r.time>=180).length,wins:wins.length,
          time:average(set,'time'),hp:average(set,'bossHp'),level:average(set,'level'),peak:average(set,'peak'),
          perfect:average(set,'perfects'),elites:(set.reduce((s,r)=>s+r.elites.length,0)/set.length).toFixed(1)});
      }
    }
  }
  console.table(stats);
}
