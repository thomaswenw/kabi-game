'use strict';

// 固定 60 Hz。时间线、升级阈值和模式参数集中在这里，渲染和音效只订阅战斗事件。
const HZ = 60, DT = 1 / HZ, ROUND = 180, LIMIT = 150;
const DASH = { range: 320, speed: 528, duration: 0.68, windup: 0.6, resistance: 0.25 };
const DODGE = { distance: 130, seconds: 0.18, invincible: 15, cooldown: 180 };
const TAU = Math.PI * 2;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const distance2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const touches = (a, b, r) => distance2(a, b) <= r * r;
const formatTime = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(Math.floor(n % 60)).padStart(2, '0');
const ORIGIN = {x:0,y:0}, VIEW_AREA = 1280 * 720;
const MODES = {
  normal: { name:'普通', hp:1, growth:.86, spawn:1.04, speed:1.02, damage:1, magnet:115, heal:4, gem:1, king:1.63, bullets:0, summary:'搭配四把武器，迎战布丁国王' },
  nightmare: { name:'噩梦', hp:1.24, growth:2.5, spawn:1.23, speed:1.27, damage:1.58, magnet:106, heal:1, gem:0.96, king:2.48, bullets:4, summary:'怪物会预判走位，看到预警及时变向' }
};
const CREATURE = {
  grape:  { name:'葡萄软糖', tip:'成群追来', hp:15, damage:10, speed:60, radius:16, xp:1 },
  lemon:  { name:'柠檬小子', tip:'蓄力直冲', hp:22, damage:12, speed:73, radius:17, xp:2 },
  cherry: { name:'双子樱桃', tip:'分裂一次', hp:24, damage:10, speed:58, radius:21, xp:1 },
  matcha: { name:'抹茶布丁', tip:'缓慢耐打', hp:58, damage:16, speed:39, radius:25, xp:3 },
  blueberry: { name:'蓝莓射手', tip:'远射果汁', hp:28, damage:9, speed:67, radius:18, xp:2 },
  pepper: { name:'辣椒炸弹', tip:'闪烁后自爆', hp:32, damage:16, speed:95, radius:18, xp:2 },
  knight: { name:'饼干骑士', tip:'背后是弱点', hp:46, damage:13, speed:55, radius:22, xp:3 },
  popcorn: { name:'爆米花妈妈', tip:'生出小软糖', hp:64, damage:12, speed:42, radius:25, xp:3 },
  king:   { hp:7800, damage:18, speed:64, radius:70, xp:0, name:'布丁国王' }
};
const ELITES = [
  { at:25, kind:'grape', name:'巨型葡萄冻', warning:'召唤小软糖，留意紫色果弹', hp:320, radius:38, speed:54, damage:13 },
  { at:80, kind:'lemon', name:'闪电柠檬', warning:'连续冲刺 3 次，向侧面躲开', hp:790, radius:36, speed:86, damage:16 },
  { at:140, kind:'crab', name:'夹心蟹将军', warning:'先横夹，再竖夹，快离开红带', hp:1960, radius:45, speed:98, damage:17 }
];
const WAVES = ['守住草原 3 分钟', '第 2 波 · 果汁来袭', '第 3 波 · 饼干军团', '击败布丁国王！'];
const SURGES = [
  { at:45, count:17 },
  { at:105, count:27 },
  { at:160, count:38 }
];
const WEAPONS = ['bubble','donut','berry','lightning','laser','ice','bee','honey'];
const FINALS = {
  bubble: {name:'银河泡泡炮',detail:'巨泡沿途吞入小怪，聚成一团后爆裂'},
  donut: {name:'甜甜圈风暴',detail:'双环反向扩张，卷起怪群再拉回'},
  berry: {name:'草莓火山',detail:'在怪群中升起火山，连续喷出爆裂草莓'},
  lightning: {name:'雷神糖果',detail:'召唤追敌雷云，落雷轰击周围敌人'},
  laser: {name:'彩虹卫星',detail:'双卫星环绕糯米，交叉扫射怪群'},
  ice: {name:'极寒领域',detail:'周期展开超大冰域，冻结敌人再震碎'},
  bee: {name:'蜂巢母舰',detail:'移动蜂巢持续派出追踪蜂群'},
  honey: {name:'焦糖海洋',detail:'大幅拓宽蜜迹，停下也能铺满脚下'}
};
const SLOTS = 4;
const TREATS = ['star','mint','milk','bolt'];
const GOALS = [4,6,9,13,17,22,29,35,42,50,58,66,75,84,93,102,111,120,129,138];
const MAX_LEVEL = GOALS.length + 1;
const QUALITY = {
  R:   { name:'普通', weight:70 },
  SR:  { name:'优质', weight:25 },
  SSR: { name:'传说', weight:5 }
};
const UPGRADES = {
  bubble: {
    name:'泡泡弹', role:'远程追击', sr:'攻速 +15%', special:'泡泡风暴', effect:'每 3 轮射出 5 枚追踪弹',
    steps:['自动瞄准最近的敌人','单发变双发','三发齐射，穿透 2 个敌人','每枚泡泡能贯穿 3 个敌人','发射 5 枚扇形穿透弹']
  },
  donut: {
    name:'甜甜圈', role:'环绕防守', sr:'伤害 +20%', special:'甜蜜屏障', effect:'甜甜圈反弹敌方飞弹',
    steps:['召唤 1 个旋转甜甜圈','旋转甜甜圈增至 2 个','旋转甜甜圈增至 3 个','加快旋转，提升伤害','双层反向旋转，共 6 个']
  },
  berry: {
    name:'草莓炸弹', role:'范围清场', sr:'投掷速度 +15%', special:'草莓派对', effect:'每颗主炸弹触发连锁爆炸',
    steps:['轰炸附近怪群，击退身边小怪','爆炸半径提升 45%','同时抛出 2 颗草莓','每次分裂出 3 颗小草莓','主炸弹再次大范围引爆']
  },
  lightning: {
    name:'闪电糖', role:'连锁清群', sr:'放电速度 +15%', special:'电流增幅', effect:'每条闪电多跳 3 次',
    steps:['电流在附近 4 个敌人间跳跃','增加到 6 个目标','同时释放两条闪电链','每条闪电连击 8 个目标','电击杀敌时引发雷暴']
  },
  laser: {
    name:'彩虹激光', role:'直线贯穿', sr:'激光伤害 +20%', special:'彩虹镜面', effect:'同时向背后发射激光',
    steps:['一束激光贯穿整排敌人','激光加粗，伤害提高','双束激光交叉扫过','缩短射击间隔','持续旋转扫射整圈']
  },
  ice: {
    name:'冰淇淋', role:'冰冻控场', sr:'冰波范围 +15%', special:'极寒奶霜', effect:'冻结时间延长半秒',
    steps:['冰波冻住附近小怪','冻结范围扩大','冰冻结束时炸出碎冰','冰波更频繁，碎冰更痛','双重冰波，大范围碎冰']
  },
  bee: {
    name:'小蜜蜂', role:'自动追敌', sr:'蜂群伤害 +20%', special:'蜂针连刺', effect:'攻击间隔缩短 25%',
    steps:['召唤 1 只小蜜蜂追击','增加至 2 只小蜜蜂','蜂群定期俯冲穿刺','增加至 4 只小蜜蜂','蜂后带队，集体冲锋']
  },
  honey: {
    name:'蜂蜜罐', role:'移动留痕', sr:'蜜迹持续时间 +20%', special:'香甜蜜池', effect:'蜜迹半径增加 40%',
    steps:['移动时留下减速蜜迹','蜜迹持续灼伤敌人','蜜迹加宽，容量翻倍','浸蜜的敌人多受 30% 伤害','蜜迹消失前沸腾爆炸']
  },
  star: { name:'星星糖', role:'暴击强化', detail:'暴击率 +10 个百分点', sr:'所有武器伤害 +8%', special:'幸运星', effect:'暴击额外迸发范围伤害' },
  mint: { name:'薄荷糖', role:'灵活走位', detail:'移速 +8%，吸取范围 +25%', sr:'移速再加 6%', special:'彩虹磁力', effect:'每次冲刺都能大范围吸糖' },
  milk: { name:'牛奶糖', role:'续航补给', detail:'生命上限 +12，恢复 32 点', sr:'再恢复 18 点生命', special:'棉花糖护盾', effect:'每 15 秒抵挡 1 次伤害' },
  bolt: { name:'风车糖', role:'冲刺强化', detail:'冲刺冷却缩短 0.4 秒', sr:'无敌时间延长 0.1 秒', special:'疾风回旋', effect:'完美闪避后立即重置冲刺' }
};

function fieldSize(aspect) {
  const w = Math.sqrt(VIEW_AREA * clamp(aspect,0.32,3.5));
  return { w,h:VIEW_AREA/w };
}

function makeRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function rollQuality(roll) {
  return roll < QUALITY.SSR.weight/100 ? 'SSR' :
    roll < (QUALITY.SSR.weight + QUALITY.SR.weight)/100 ? 'SR' : 'R';
}

function describeCard(g, id, rank) {
  const u = UPGRADES[id], level = g.items[id];
  const treat = !u.steps;
  const special = rank === 'SSR' && !g.legends[id];
  const ultimate = !treat && !g.ultimate && (level===5 || (level===4 && g.level===MAX_LEVEL));
  const detail = ultimate ? FINALS[id].detail : treat ? u.detail : u.steps[level];
  const bonus = rank === 'R' ? '' : rank === 'SR' ? u.sr : special ? u.effect :
    treat ? '全部武器伤害 +16%' : '本武器伤害提高 25%';
  const tag = special ? u.special : rank==='SSR' ? '传说加成' :
    !treat && level === 4 ? '满级质变' : !treat && level === 0 ? '新武器' : u.role;
  const next = level < 2 ? 3 : 5;
  const preview = !treat && level+1<next ? 'Lv.'+next+' · '+u.steps[next-1] : '';
  if (ultimate) return {id,rank,name:FINALS[id].name,level,detail,bonus,tag:'本局仅一把',treat,special,ultimate};
  return { id, rank, name:u.name, level, detail, bonus, tag, treat, special, preview };
}

// Drops, creature spawns and draft choices use independent random streams.
// Guarantees apply to one upgrade, including its single optional reroll.
function draft(g, reroll = false) {
  const pick = list => list[Math.floor(g.cardRandom()*list.length)];
  const owned = g.equipped.filter(id=>g.items[id]<5);
  const fresh = g.equipped.length<SLOTS ? WEAPONS.filter(id=>!g.items[id]) : [];
  const treats = TREATS.filter(id=>id!=='bolt' || g.items.bolt<4);
  const keys = [];
  const take = pool => {
    const candidates=pool.filter(id=>!keys.includes(id));
    const unseen=candidates.filter(id=>!g.options.some(card=>card.id===id));
    if (candidates.length) keys.push(pick(unseen.length?unseen:candidates));
  };
  if (fresh.length) take(fresh);
  const mastered=g.equipped.filter(id=>g.items[id]===5);
  if (!g.ultimate && mastered.length && !(g.level===2 && fresh.length>=3)) {
    const candidates=mastered.filter(id=>!reroll || !g.options.some(card=>card.id===id));
    const pool=candidates.length?candidates:mastered;
    const id=pool.reduce((best,key)=>(g.offered[key]||0)<=(g.offered[best]||0)?key:best);
    keys.push(id);
    g.offered[id]=g.level*2+Number(reroll);
  }
  if (g.level===2 && fresh.length>=3) {
    take(fresh);
    take(fresh);
  } else {
    const needsMilk=!reroll && g.player.hp<g.player.maxHp*.46;
    if (keys.length<2 || !needsMilk) take(owned);
    if (needsMilk) keys.push('milk');
    else if (keys.length<3 && g.level>4 && (reroll || g.level%2===0)) take(treats);
    while (keys.length<3) take([...owned,...fresh].some(id=>!keys.includes(id)) ? [...owned,...fresh] : treats);
  }
  for (let index=keys.length-1;index>0;index--) {
    const other=Math.floor(g.cardRandom()*(index+1));
    [keys[index],keys[other]]=[keys[other],keys[index]];
  }
  if (!reroll) {
    g.draftFloor = g.reward;
    g.reward = 0;
    g.guaranteed = g.dry >= 7;
    g.sawSSR = false;
  }
  const ranks = keys.map(()=>rollQuality(g.cardRandom()));
  if (g.guaranteed && !ranks.includes('SSR')) ranks[pick([0,1,2])] = 'SSR';
  while (ranks.filter(rank=>rank!=='R').length < g.draftFloor) {
    ranks[pick([0,1,2].filter(i=>ranks[i]==='R'))]='SR';
  }
  if (ranks.includes('SSR')) g.sawSSR=true;
  const result = keys.map((id,i)=>describeCard(g,id,ranks[i]));
  // Keep the free reroll meaningful even when all three rarities match.
  if (reroll && result.every((o,i)=>o.id===g.options[i].id && o.rank===g.options[i].rank)) {
    const idx=ranks.indexOf('R');
    if (idx>=0) result[idx]=describeCard(g,keys[idx],'SR');
    else {
      const different=treats.find(k=>!keys.includes(k));
      const slot=keys.findIndex(k=>TREATS.includes(k));
      if(different && slot>=0)result[slot]=describeCard(g,different,ranks[slot]);
      else {
        const i=ranks.indexOf('SR');
        if(i>=0) { result[i]=describeCard(g,keys[i],'SSR'); g.sawSSR=true; }
      }
    }
  }
  return result;
}

function strengthen(g,id) {
  if (WEAPONS.includes(id) && !g.items[id]) g.equipped.push(id);
  g.items[id]++;
  if (!WEAPONS.includes(id)) return;
  g.cool[id]=0.06;
  if (id==='donut') g.updateRings(0);
  if (g.items[id]===5) g.send('mastery',{...g.player,id});
}

function applyCard(g, card) {
  const {id,rank,special} = card;
  if (!card.ultimate || g.items[id]<5) strengthen(g,id);
  if (card.ultimate) {
    g.ultimate=id;
    g.send('ultimate',{...g.player,id});
  }
  if (rank==='SR') g.bonuses[id]++;
  if (rank==='SSR') {
    g.ssrs++;
    if (special) g.legends[id]=true;
    else if (card.treat) g.bonuses.star+=2;
    else g.extraDamage[id]+=0.25;
  }
  if (id==='milk') {
    g.player.maxHp+=12;
    if (special) g.player.barrier=true;
  }
  g.heal(id==='milk' ? (rank==='SR'?50:32) : g.mode.heal);
  g.player.joy=0.74;
  g.player.shield=Math.max(g.player.shield,0.72);
  g.dry=g.sawSSR?0:g.dry+1;
}

function gradeFor(g) {
  if (g.status === 'won') return g.eliteKills===3 && g.perfects>=3 ? 'S' : 'A';
  return g.boss?'B':g.wave>=1?'C':'D';
}

// Use the largest fractional remainders, so displayed percentages total 100.
function shares(damage,keys=Object.keys(damage)) {
  const total=keys.reduce((sum,key)=>sum+damage[key],0);
  if (!total) return keys.map(()=>0);
  const exact=keys.map(key=>100*damage[key]/total);
  const bars=exact.map(Math.floor);
  const order=keys.map((key,index)=>index).sort((a,b)=>(exact[b]-bars[b])-(exact[a]-bars[a]));
  let missing=100-bars.reduce((a,b)=>a+b,0);
  while (missing>0) { bars[order.shift()]++; missing--; }
  return bars;
}
