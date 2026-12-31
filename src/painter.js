'use strict';

const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const randomBetween = (lo, hi) => lo + Math.random() * (hi - lo);

function ellipse(c, x, y, a, b, color, line, width = 2) {
  c.beginPath();
  c.ellipse(x, y, Math.max(a,0), Math.max(b,0), 0, 0, TAU);
  if (color) { c.fillStyle = color; c.fill(); }
  if (line) { c.lineWidth = width; c.strokeStyle = line; c.stroke(); }
}

function outlinedText(c, text, x, y, size, fill, border, thickness) {
  c.font = '1000 ' + size + 'px "Arial Rounded MT Bold","Arial","Microsoft YaHei",sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.strokeStyle = border;
  c.lineWidth = thickness;
  c.strokeText(text,x,y);
  c.fillStyle = fill;
  c.fillText(text,x,y);
}

class Painter {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.reset();
  }
  reset() {
    this.shake = this.flash = 0;
    this.fx = [];
    this.labels = [];
    this.lastPair=0;
  }
  resize(width,height) {
    // Cap the backing buffer on 4k / high-density screens.
    const density = Math.min(devicePixelRatio || 1, 2, Math.sqrt(5000000 / (width * height)));
    this.canvas.width = Math.max(1,Math.round(width * density));
    this.canvas.height = Math.max(1,Math.round(height * density));
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
    this.ctx.lineCap = this.ctx.lineJoin = 'round';
    this.reset();
  }
  add(type,point,size,life,props = {}) {
    if (this.fx.length > 380 && type === 'sprinkle') return;
    this.fx.push({type,x:point.x,y:point.y,size,life,age:0,dx:0,dy:0,...props});
  }
  label(d, value, color, stroke, size, life) {
    // Combine simultaneous hits from one volley into a legible total.
    if (d.id !== undefined) {
      const previous = this.labels.find(l=>l.id===d.id && l.age<0.12);
      if (previous) {
        previous.value += value;
        if (d.crit) Object.assign(previous,{color,stroke,size,life});
        return;
      }
    }
    if (this.labels.length > 44) this.labels.shift();
    this.labels.push({ id:d.id, x:d.x + randomBetween(-10,10), y:d.y - 4, age:0, life,
      value, color, stroke, size, dx:randomBetween(-19,19) });
  }
  confetti(point,count,spread=1) {
    if (motionQuery.matches) count = Math.ceil(count / 3);
    for (let i=0;i<count;i++) {
      const a = randomBetween(0,TAU), v = randomBetween(45,210) * spread;
      this.add('sprinkle',point,randomBetween(3,7),randomBetween(0.27,0.61),{
        dx:Math.cos(a)*v, dy:Math.sin(a)*v-64, spin:a,
        color:STICKER_COLORS[i % STICKER_COLORS.length], star:i%5===0
      });
    }
  }
  event(name,d) {
    switch (name) {
      case 'rush':
        this.lastPair=72;
        this.confetti(d,28,1.8);
        this.label({x:d.x,y:d.y-53},'糖果暴走！','#fff36b','#b22a67',31,1.25);
        this.add('pulse',d,195,.45,{color:'#ff8ec6'});
        break;
      case 'rushEnd': this.add('power',d,120,.37); break;
      case 'graze':
        this.add('shine',d,45,.38);
        this.label({x:d.x,y:d.y-18},'擦弹','#fff9ac','#186d82',19,.58);
        break;
      case 'reaction': {
        const pair=PAIRS[d.key];
        this.add('pulse',d,48,.21,{color:pair.color});
        if (!this.lastPair) {
          this.label({x:d.x,y:d.y-30},pair.name,pair.color,'#593265',20,.81);
          this.lastPair=84;
        }
        break;
      }
      case 'assist':
        this.label({x:d.x,y:d.y-42},FRIEND_SKILLS[d.kind],'#baffda','#096860',25,1.06);
        this.add('pulse',d,94,.39,{color:'#7fffcf'});
        break;
      case 'sweep': this.add('sweep',d,d.width,.36,d); break;
      case 'ray': this.add('ray',d,d.width,.16,d); break;
      case 'arc': this.add('arc',d.points[0],1,.23,{points:d.points}); break;
      case 'pulse': this.add('pulse',d,d.r,.29,{color:d.color}); break;
      case 'combo': this.confetti(d,7); break;
      case 'impact': this.add('shine',d,42,.28); break;
      case 'shatter': this.add('power',d,90,.24); this.confetti(d,18); break;
      case 'mastery':
        this.label({x:d.x,y:d.y-69},UPGRADES[d.id].name+' 满级！','#fff5a6','#ae4672',25,1.5);
        this.add('power',d,155,.64);
        this.confetti(d,42,1.4);
        break;
      case 'powerup':
        this.add('power',d,114,.48);
        this.confetti(d,18);
        break;
      case 'step':
        if (!motionQuery.matches) this.add('dust',{x:d.x-d.face*12,y:d.y+20},9,0.32,{dx:-d.face*42,dy:-18});
        break;
      case 'dash': this.add('dash',d,23,0.19); break;
      case 'dodge': this.add('power',d,44,0.25); break;
      case 'trail':
        if (!motionQuery.matches) {
          this.add('rainbow',d,22,0.27,{angle:Math.atan2(d.dirY,d.dirX)});
          this.add('shine',{x:d.x+randomBetween(-19,19),y:d.y+randomBetween(-20,20)},18,0.34);
        }
        break;
      case 'perfect':
        this.confetti(d,20,1.1);
        this.add('power',d,154,0.44);
        this.label({x:d.x,y:d.y-40},'完美闪避！','#fff19c','#943476',26,0.97);
        this.label({x:d.x,y:d.y-12},'伤害 +35%','#fff','#af431c',18,0.97);
        break;
      case 'splash':
        this.add('splash',d,119,0.27);
        break;
      case 'critBurst': this.add('power',d,85,0.29); break;
      case 'block':
        this.add('power',d,38,0.33); this.add('shine',d,34,0.37); break;
      case 'hit':
        this.add('shine',d,24,0.19);
        this.label(d,d.amount,d.crit?'#ffe850':'#fff',d.crit?'#af431c':'#714242',d.crit?27:18,d.crit?0.69:0.48);
        break;
      case 'pop':
        this.confetti(d,d.kind==='king'?70:d.elite?38:8,d.kind==='king'?2:1);
        this.add('poof',d,d.r*2,0.29);
        break;
      case 'puff': this.add('poof',d,40,0.33); break;
      case 'burst':
        this.add('explosion',d,d.r,0.42);
        this.confetti(d,d.type === 'mini'?4:12,1.6);
        if (d.count >= 4) this.shake = Math.max(this.shake, 4);
        break;
      case 'slam':
        this.add('shock',d,d.r,0.48);
        this.shake = 8;
        this.confetti(d,18,1.7);
        break;
      case 'hurt':
        this.flash = 0.32;
        this.shake = 5;
        this.label({x:d.x,y:d.y-36},'−' + d.amount,'#ff4058','#fff',28,0.77);
        break;
      case 'pickup':
        this.add('shine',d,17,0.23,{dy:-56}); break;
      case 'heal':
        this.label(d,'+' + d.amount,'#92ffac','#256755',23,0.76); break;
      case 'upgrade':
        this.add('power',d,109,0.61);
        this.confetti(d,d.rank==='SSR'?48:23,1.5);
        break;
    }
  }

  tick() {
    if (this.lastPair) this.lastPair--;
    this.shake = Math.max(0,this.shake - DT*26);
    this.flash = Math.max(0,this.flash - DT);
    for (let i=this.fx.length-1;i>=0;i--) {
      const f = this.fx[i];
      f.age += DT;
      if (f.age >= f.life) { this.fx.splice(i,1); continue; }
      if (f.type === 'sprinkle') f.dy += DT*450;
      f.x += f.dx*DT; f.y += f.dy*DT;
    }
    for (let i=this.labels.length-1;i>=0;i--) {
      const l = this.labels[i];
      l.age += DT;
      if (l.age >= l.life) { this.labels.splice(i,1); continue; }
      l.x += l.dx*DT; l.y -= (1-l.age/l.life)*DT*130;
    }
  }

  clouds(c,g) {
    if (motionQuery.matches) return;
    c.globalAlpha = 0.083;
    for (let i=0;i<4;i++) {
      const x = (g.time * (9 + i * 3) + i * 538 + 320) % (g.w+580) - 290;
      put(c,'cloud',x, g.h * (0.2 + 0.21*i) + 28*Math.sin(g.time*0.14+i),440+i*42,-0.12);
    }
    c.globalAlpha = 1;
  }

  drawDrops(c,g) {
    for (const d of g.drops) {
      const s = d.type?49:d.xp ? (d.xp === 1 ? 23 : d.xp>3 ? 32 : 27) : 34;
      const bob = Math.sin(d.age*3+d.phase);
      const k = d.age>=0 && d.age<0.23 ? 0.5 + 0.6 * Math.sin(d.age*8) : 1;
      const y = d.y + bob*2 - 4 - (d.age<0.32 ? 13*Math.sin(d.age*9.8) : 0);
      c.globalAlpha = (d.age > 10 && !d.pull && d.xp) ? 0.74 : 1;
      ellipse(c,d.x,d.y+5,s*0.36,3,'#47712a36');
      if (d.type) ellipse(c,d.x,y,28,28,'#fffacdce','#ffce43',3);
      put(c,d.type || ['heart','candy','mint','gold'][Math.min(3,d.xp)],d.x,y,s*k,bob*0.15);
      if (!d.xp || d.xp>4 || (d.phase+d.age)%4 < 0.32) put(c,'sparkle',d.x+s*0.35,y-8,12);
    }
    c.globalAlpha=1;
  }

  drawPincers(ctx,crab,game) {
    const vertical=crab.axis==='x', snapped=crab.state==='snap';
    const progress=snapped?1:1-crab.cold/crab.duration;
    const width=crab.halfWidth, length=vertical?game.h:game.w;
    const start=vertical?-crab.target.y:-crab.target.x;
    ctx.save();
    ctx.translate(crab.target.x,crab.target.y);
    if (vertical) ctx.rotate(Math.PI/2);
    ctx.globalAlpha=snapped ? crab.cold/.22 : 1;
    ctx.fillStyle=snapped?'#ff4369a6':'#ff2d533e';
    ctx.fillRect(start,-width,length,width*2);
    for (const side of [-1,1]) {
      ctx.save();
      ctx.scale(1,side);
      ctx.fillStyle='#ff375854';
      ctx.fillRect(start,width*(1-progress),length,width*progress);
      ctx.beginPath(); ctx.moveTo(start,width); ctx.lineTo(start+length,width);
      ctx.lineWidth=7; ctx.strokeStyle='#fff8da'; ctx.stroke();
      ctx.lineWidth=4; ctx.strokeStyle='#db2354'; ctx.setLineDash([17,8]); ctx.stroke();
      ctx.beginPath();
      for (let offset=start+14;offset<start+length;offset+=38) {
        ctx.moveTo(offset-8,width-6); ctx.lineTo(offset,width-16); ctx.lineTo(offset+8,width-6);
      }
      ctx.setLineDash([]); ctx.lineWidth=3; ctx.stroke();
      ctx.restore();
      const gap=snapped?35:135-85*progress**3;
      put(ctx,'sugar-claw',side*gap,0,88,0,-side,1);
    }
    ctx.restore();
  }

  telegraph(c,m,t,game) {
    if (m.variant==='leader') ellipse(c,m.x,m.y,182,182,'#ff84ab16','#ff88bcaf',3);
    if (m.state==='pinch' || m.state==='snap') this.drawPincers(c,m,game);
    if (m.state==='fuse') {
      const radius=m.cargo?178:116;
      ellipse(c,m.x,m.y,radius,radius,'#ff48452b','#ff3849',4);
      ellipse(c,m.x,m.y,radius*(1-m.cold/.88),radius*(1-m.cold/.88),'#ff49455a');
      outlinedText(c,'!',m.x,m.y-40,24+6*Math.sin(t*31),'#ff3640','#fff',5);
    }
    if (m.kind==='blueberry' && m.state==='cast') {
      c.save(); c.setLineDash([6,8]);
      c.beginPath();
      for (const shot of m.volley) {
        c.moveTo(m.x,m.y); c.lineTo(m.x+shot.dx*400,m.y+shot.dy*400);
      }
      c.strokeStyle='#4d58cb'; c.lineWidth=3; c.stroke(); c.restore();
    }
    if (m.kind==='lemon' && m.state==='aim') {
      c.save();
      c.translate(m.x,m.y);
      c.rotate(Math.atan2(m.dy,m.dx));
      c.beginPath(); c.moveTo(23,0); c.lineTo(m.elite ? 435 : DASH.speed * DASH.duration,0);
      c.lineWidth = m.elite ? 56 : 24;
      c.strokeStyle = 'rgba(255,131,27,' + (0.12+0.12*clamp(1-m.cold/(m.warning||DASH.windup),0,1)) + ')';
      c.stroke();
      c.setLineDash([8,10]); c.lineDashOffset = -t*56;
      c.lineWidth = m.elite ? 5 : 3;
      c.strokeStyle = m.elite ? '#ef3e37' : '#f97325';
      c.stroke(); c.restore();
    }
    if (m.kind !== 'king') return;
    if (m.state !== 'aim' && m.state !== 'air') return;
    const {x,y} = m.target, r = m.landingRadius;
    const fill = m.state === 'aim' ? 0.45*(1-m.cold) : (m.entry?0:0.45)+(m.entry?1:0.55)*(1-m.cold/m.duration);
    c.save();
    ellipse(c,x,y,r,r,'#f544553d','#fff2d8',8);
    ellipse(c,x,y,r*fill,r*fill,'#ff425556');
    c.setLineDash([15,8]); c.lineDashOffset = -t*54;
    ellipse(c,x,y,r,r,null,'#ec304e',5);
    c.setLineDash([]);
    outlinedText(c,'!',x,y-4,58+4*Math.sin(t*16),'#fa364c','#fffbdf',7);
    c.restore();
  }

  monster(c,m,t,g) {
    const king = m.kind==='king', lemon = m.kind==='lemon';
    const h = m.hurt / 0.14;
    const hop = Math.sin(t * (lemon ? 11 : king ? 4.5 : 7.6) + m.phase);
    const size = king ? 210 : m.elite ? (m.kind==='crab'?148:112) : m.mini ? 39 : Math.max(54,m.r*3.05);
    const wind = m.state==='aim' || m.state==='pinch';
    const air = m.state==='air', dash = m.state==='dash';
    const lifted = air ? 1-m.cold/m.duration : 0;
    const up = air ? (m.entry ? 420*(1-lifted) : Math.sin(lifted*Math.PI)*205) : 0;
    const squash = (wind?0.19:0) + (m.state==='rest' ? clamp(m.cold-.5,0,.29) : 0);
    const sx = 1 - hop*0.038 + h*0.17 + squash + (dash?0.23:0);
    const sy = 1 + hop*0.05 - h*0.2 - squash - (dash?0.17:0);
    const sizeIn = clamp(m.age * 6 + 0.33,0.3,1);
    const x = m.x + (wind ? Math.sin(t*54)*2.4 : 0);
    const y = m.y - up - (wind ? -3 : (hop+1)*2.2) + (king ? 4 : 0) + (1-sy)*size*0.28;
    const angle = dash ? m.dx*0.18 : hop*0.065;
    const base = m.kind==='cherry' && m.mini?'cherry-mini':(m.elite?'elite-':'')+m.kind;
    const key = base+(h>0.26?'-hit':'');
    if (m.variant) {
      const color=VARIANTS[m.variant].color;
      ellipse(c,x,y,38,38,color+'77','#fff',7);
      ellipse(c,x,y,38,38,null,color,4);
    }
    if (m.elite && !air) {
      const pulse=1+0.06*Math.sin(t*5);
      ellipse(c,x,y+size*0.29,size*0.48*pulse,size*0.155*pulse,'#ffcb4985','#fff9c1',3);
      if (m.state==='cast') ellipse(c,x,y,58,58,'#ffa4df40','#fff8d8',3);
    }
    ellipse(c,m.x,m.y+size*0.32,size*0.39*(air?0.73:1),size*0.117,'#31552a3d');
    if (air && m.entry) c.globalAlpha = clamp(lifted*3,0,1);
    put(c,key,x,y,size*sizeIn,angle,sx*m.face,sy);
    c.globalAlpha = 1;
    if (m.variant) {
      const variant=VARIANTS[m.variant];
      ellipse(c,x+23,y-30,16,16,variant.color,'#fff',3);
      put(c,variant.icon,x+23,y-30,30);
      c.beginPath();
      c.arc(x,y,42,-Math.PI/2,-Math.PI/2+TAU*m.hp/m.maxHp);
      c.lineWidth=4; c.strokeStyle=variant.color; c.stroke();
    }
    if (m.stun>g.ticks) put(c,'star',x,y-30,21,t*2);
    else if (m.haste>g.ticks) put(c,'lightning',x+19,y-17,23);
    if (m.armor>0) ellipse(c,x,y,m.r+11,m.r+11,'#b3ddff29','#daefff',4);
    if (m.kind==='knight') {
      c.beginPath(); c.arc(x,y,31,m.guard-1.38,m.guard+1.38);
      c.strokeStyle='#4a406d'; c.lineWidth=10; c.stroke();
      c.strokeStyle='#b6ebff'; c.lineWidth=5.5; c.stroke();
      put(c,'star',x+Math.cos(m.guard)*32,y+Math.sin(m.guard)*32,18);
    }
    if (m.frozen>g.ticks) {
      ellipse(c,x,y,m.r+10,m.r+10,'#71dcff96','#e1ffff',3);
      put(c,'sparkle',x-m.r,y-m.r,22);
    }
    if (wind && lemon) outlinedText(c,m.elite?'×'+m.combo:'!',x,y-size*0.63,m.elite?29:23,'#ff5b1f','#fff',5);
    if (m.state==='cast' || m.state==='pinch') outlinedText(c,'!',x,y-size*.59,25,'#c82e64','#fff',5);
    if (king && m.stage===3) {
      c.save(); c.translate(x+60,y-39);
      c.rotate(0.22);
      c.beginPath();
      for (let i=0;i<4;i++) {
        c.moveTo(2,12); c.quadraticCurveTo(2,3,12,2); c.rotate(Math.PI/2);
      }
      c.strokeStyle = '#fff'; c.lineWidth=7; c.stroke();
      c.strokeStyle = '#ee3858'; c.lineWidth=4; c.stroke();
      c.restore();
    }
  }

  hero(c,g) {
    const p=g.player, t=g.time;
    if (g.rushing) {
      ellipse(c,p.x,p.y,51,51,'#fffca626','#fffb9c',4);
      for (let index=0;index<6;index++) {
        const angle=index*TAU/6+(motionQuery.matches?0:t*3.4);
        put(c,index%2?'star':'candy',p.x+51*Math.cos(angle),p.y+51*Math.sin(angle),19,angle);
      }
    }
    if(g.giant) {
      const left=g.giantUntil-g.ticks;
      const s=1+Math.min(1,left/15)*(.95+Math.sin(t*9)*.04);
      ellipse(c,p.x,p.y+17,65,29,'#ffe8695e','#fff395',3);
      for(let i=0;i<6;i++){
        const a=t*3+i*TAU/6;
        put(c,'star',p.x+Math.cos(a)*69,p.y+14+Math.sin(a)*27,16,a);
      }
      c.save();c.translate(p.x,p.y);c.scale(s,s);c.translate(-p.x,-p.y);
    }
    const leap=p.dashLeft>0;
    const jump=leap?0.95:p.moving?Math.abs(Math.sin(p.walk)):0;
    const swing=p.moving?Math.cos(p.walk):Math.sin(t*3)*0.18;
    const hurt=p.hurt/0.34;
    const face=g.status==='lost'?'sad':p.hurt>0?'hurt':p.joy>0||g.status==='level'?'happy':p.attack>0?'focus':t%4.4>4.27?'blink':'smile';
    const squash = face==='sad'?0.44:leap?0.19:hurt*0.35;
    if (p.focus>0 || p.barrier) {
      ellipse(c,p.x,p.y-6,43,43,p.focus>0?'#ffd83238':'#78dcff48',p.focus>0?'#ffe843':'#58c6f5',3.4);
      put(c,p.focus>0?'star':'sparkle',p.x+34*Math.sin(t*5),p.y-6+40*Math.cos(t*5),20);
    }
    const breath = Math.sin(t*3.6)*0.034;
    ellipse(c,p.x,p.y+22,28-jump*4,8,'#274a4142');
    if (p.shield>0 || p.dashStart) {
      ellipse(c,p.x,p.y-6,40,40,'#fffcf139','#fffad0',2.8);
      put(c,'sparkle',p.x+32*Math.sin(t*6),p.y-6+39*Math.cos(t*6),15);
    }
    if (p.shield>0 && p.hurt===0 && Math.sin(t*35)>0.6) c.globalAlpha=0.72;
    drawMochi(c,p.x,p.y-2-jump*9+squash*18,79,face,swing,jump,p.face,
      swing*0.065 + hurt*0.13 + (leap ? p.dirX*0.31 : 0),1+squash-jump*0.06-breath,1-squash+jump*0.08+breath);
    c.globalAlpha=1;
    if (p.joy>0) {
      for (let i=0;i<5;i++) {
        const a=i*TAU/5+t*3.6;
        put(c,'star',p.x+Math.cos(a)*49,p.y-5+Math.sin(a)*49,19*p.joy,a);
      }
    }
    if(g.giant)c.restore();
  }

  ray(ctx,origin,angle,width) {
    ctx.save();
    ctx.translate(origin.x,origin.y); ctx.rotate(angle);
    ctx.globalAlpha*=.57;
    const stripe=width*.4;
    for (const [index,color] of STICKER_COLORS.entries()) {
      ctx.fillStyle=color;
      ctx.fillRect(0,(index-2.5)*stripe,2300,stripe+.6);
    }
    ctx.fillStyle='#fffce8'; ctx.fillRect(0,-1.7,2300,3.4);
    ctx.restore();
  }

  weapons(c,g) {
    if (g.beam) for (const angle of g.beam.angles) this.ray(c,g.player,angle,g.beam.width);
    for (const satellite of g.satellites) {
      if (satellite.active) this.ray(c,satellite,satellite.angle,9);
      put(c,'satellite',satellite.x,satellite.y,53,g.time*.8);
    }
    if (g.special) {
      const special=g.special;
      if (g.ultimate==='bubble') {
        ellipse(c,special.x,special.y,54,54,'#bc88ff53','#e9faff',4);
        put(c,'bubble',special.x,special.y,140);
        for (let index=0;index<4;index++) {
          const angle=index*Math.PI/2+g.time*3;
          put(c,'sparkle',special.x+52*Math.cos(angle),special.y+52*Math.sin(angle),25);
        }
      } else {
        const stamp={bee:'hive',berry:'volcano',lightning:'storm'}[g.ultimate];
        put(c,stamp,special.x,special.y,82,Math.sin(g.time*6)*.07);
      }
    }
    for (const bee of g.bees) {
      if (bee.diving) {
        c.beginPath(); c.moveTo(bee.x,bee.y);
        c.lineTo(bee.x-46*Math.cos(bee.angle),bee.y-46*Math.sin(bee.angle));
        c.strokeStyle='#fff494ca'; c.lineWidth=8; c.stroke();
      }
      const giant=bee.big>g.ticks;
      put(c,'bee',bee.x,bee.y,giant?75:bee.queen?49:36,Math.sin(g.time*16)*.14,Math.cos(bee.angle)<0?-1:1);
      if (bee.queen || giant) put(c,'crown',bee.x,bee.y-(giant?28:18),giant?32:20);
    }
    if (g.rings.length) {
      c.save();
      c.setLineDash([5,9]); c.lineDashOffset = -g.spin*15;
      for (const radius of new Set(g.rings.map(ring=>ring.radius))) {
        ellipse(c,g.player.x,g.player.y,radius,radius,null,g.ultimate==='donut'?'#ffacdb':'#fffee5ac',3);
        if (g.ultimate==='donut') ellipse(c,g.player.x,g.player.y,radius-8,radius-8,null,'#fff2be',2);
      }
      c.restore();
    }
    for (const d of g.rings) {
      ellipse(c,d.x,d.y+12,14,5,'#69263d26');
      if (g.legends.donut) ellipse(c,d.x,d.y,21,21,'#fff3829c','#fff29f',3);
      put(c,'donut',d.x,d.y,40,d.angle*2);
      if (d.loaded) put(c,'berry',d.x+7,d.y-8,29);
    }
    for (const b of g.shots) {
      c.globalAlpha = 0.4;
      ellipse(c,b.x-b.vx*0.027,b.y-b.vy*0.027,6,6,'#dbfcff','#fff',1.4);
      c.globalAlpha = 1;
      if (b.weapon==='grape') ellipse(c,b.x,b.y,18,18,'#97ffdc','#eafffa',3);
      const key=b.weapon==='grape'?'grape':b.weapon==='bee'?'bee':b.weapon==='ice'?'shard':b.homing?'star':'bubble';
      put(c,key,b.x,b.y,b.weapon==='grape'?39:b.homing?31:27,b.weapon==='ice'?Math.atan2(b.vy,b.vx)+Math.PI/2:b.age*2);
      if (b.icy) put(c,'shard',b.x,b.y,33,b.age*4);
    }
    for (const b of g.bombs) {
      const mini=b.type==='mini', t=b.age/b.flight;
      if (b.type==='echo') {
        ellipse(c,b.x,b.y,12+34*t,12+34*t,'#ff7d9042','#fff9d8c9',3);
        put(c,'sparkle',b.x,b.y,26);
        continue;
      }
      const height = (mini ? 52 : 109) * Math.sin(t*Math.PI);
      ellipse(c,b.target.x,b.target.y,17,7,'#ab455727');
      put(c,'berry',b.x,b.y-height,mini?29:48,t*TAU);
    }
    for (const [index,friend] of g.friends.entries()) {
      const height=friend.y-4+Math.sin(g.time*5+index)*3;
      ellipse(c,friend.x,height,19,19,'#aeffe1da','#08786f',2);
      put(c,'elite-'+friend.kind,friend.x,height,43);
      put(c,'heart',friend.x+11,height-16,16);
    }
  }

  effects(c) {
    for (const f of this.fx) {
      const k=f.age/f.life, r=f.size;
      c.globalAlpha = 1-k;
      if (f.type==='ray') {
        this.ray(c,f,f.angle,f.size);
      } else if (f.type==='sweep') {
        c.save();
        c.translate(f.x,f.y);
        if (f.vertical) c.rotate(Math.PI/2);
        const offset=f.vertical?f.y:f.x;
        c.fillStyle='#64ffd761';
        c.fillRect(-offset,-r,f.length,2*r);
        c.fillStyle='#faffb8a6';
        c.fillRect(-offset,-8,f.length,16);
        const progress=motionQuery.matches?.5:Math.min(1,k*1.56);
        if (f.kind==='crab') {
          for (const side of [-1,1]) {
            put(c,'sugar-claw',side*(43+(1-progress)*f.length*.5),0,164,0,-side,1);
          }
        } else put(c,'elite-lemon',progress*f.length-offset,0,100,0,1.42,.87);
        c.restore();
      } else if(f.type==='arc') {
        c.beginPath();
        c.moveTo(f.x,f.y);
        for (let index=1;index<f.points.length;index++) {
          const start=f.points[index-1], end=f.points[index];
          c.lineTo(start.x*.54+end.x*.46-9,start.y*.54+end.y*.46+7);
          c.lineTo(start.x*.45+end.x*.55+9,start.y*.45+end.y*.55-7);
          c.lineTo(end.x,end.y);
        }
        c.lineWidth=9; c.strokeStyle='#f2ae26'; c.stroke();
        c.lineWidth=4; c.strokeStyle='#ffffeb'; c.stroke();
      } else if (f.type==='rainbow') {
        c.save();
        c.translate(f.x,f.y);
        c.rotate(f.angle);
        c.globalAlpha=(1-k)*0.86;
        for (let band=0;band<5;band++) {
          c.fillStyle=['#fd719e','#ffba53','#fff678','#64e6d2','#9c93ff'][band];
          const w=8.5*(1-0.74*k);
          c.fillRect(-9,(band-2.5)*w,21,w+0.5);
        }
        c.restore();
      } else if (f.type==='sprinkle') {
        if (f.star) put(c,'star',f.x,f.y,r*3+4,f.spin+k*5);
        else {
          c.save(); c.translate(f.x,f.y); c.rotate(f.spin+k*6);
          c.fillStyle=f.color;
          c.strokeStyle='#fff8eb'; c.lineWidth=1.3;
          c.beginPath();
          if (c.roundRect) c.roundRect(-r,-r*0.45,r*2,r*0.9,r*0.4);
          else c.rect(-r,-r*0.45,r*2,r*0.9);
          c.fill(); c.stroke();
          c.restore();
        }
      } else if (f.type==='shine') {
        put(c,'sparkle',f.x,f.y,r*(1+k*0.6),k);
      } else if (f.type==='dust') {
        ellipse(c,f.x,f.y,r*(0.5+k),r*0.62,'#fffcd7ae');
      } else if (f.type==='dash') {
        ellipse(c,f.x,f.y,r*(1-k),r*(1-k),'#ffbb32ae');
      } else {
        const x=f.x, y=f.y, s=r*(1-(1-k)**3);
        const color=f.color || ((f.type==='explosion'||f.type==='splash')?'#ff8198':f.type==='shock'?'#fe7149':'#ffe38f');
        ellipse(c,x,y,s,s,color+'37',color,5*(1-k)+1);
        ellipse(c,x,y,s*0.91,s*0.91,null,'#ffffec',4*(1-k)+1);
        if (f.type==='poof' || f.type==='explosion') {
          for (let i=0;i<7;i++) {
            const a=i*TAU/7;
            ellipse(c,x+Math.cos(a)*s*0.8,y+Math.sin(a)*s*0.8,r*0.18*(1-k),r*0.2*(1-k),'#fff9dbb0');
          }
        }
      }
    }
    c.globalAlpha=1;
  }

  drawLabels(c) {
    for (const l of this.labels) {
      const k=l.age/l.life;
      const size=l.size*(1 + 0.23*Math.sin(Math.min(k*4,1)*Math.PI));
      c.globalAlpha = clamp((1-k)*3,0,1);
      outlinedText(c,l.value,l.x,l.y,size,l.color,l.stroke,l.size>20?5.2:4);
    }
    c.globalAlpha=1;
  }

  draw(g) {
    const c=this.ctx;
    c.pixelsPerUnit = this.canvas.width/g.w;
    c.setTransform(this.canvas.width/g.w,0,0,this.canvas.height/g.h,0,0);
    c.clearRect(0,0,g.w,g.h);
    c.save();
    if (this.shake>0 && !motionQuery.matches) c.translate(this.shake*Math.sin(g.ticks*7), this.shake*Math.cos(g.ticks*4));
    this.clouds(c,g);
    if (g.iceField) {
      const field=g.iceField;
      ellipse(c,field.x,field.y,field.r,field.r,'#94edff26','#ceffffaf',3);
      if (g.ultimate==='ice') {
        for (let index=0;index<18;index++) {
          const angle=index*TAU/18;
          put(c,'shard',field.x+Math.cos(angle)*field.r,field.y+Math.sin(angle)*field.r,34,angle+Math.PI/2);
        }
      }
    }
    for (const pool of g.trail) {
      const radius=pool.r*clamp((pool.end-g.ticks)/25,.4,1);
      const hot=g.rushing || pool.burn>g.ticks;
      ellipse(c,pool.x,pool.y,radius,radius,hot?'#ff761556':'#ffa51048',hot?'#ffed70':'#ffdc57a8',2);
      ellipse(c,pool.x-radius*.47,pool.y-radius*.44,7,4,'#fff8c4bb');
      if (hot) ellipse(c,pool.x+radius*.35,pool.y-radius*.27,7,7,'#ffd833','#fff294',2);
      if (pool.zap>g.ticks) put(c,'lightning',pool.x,pool.y,32);
    }
    this.drawDrops(c,g);
    for (const m of g.mobs) {
      if (m.hp>0) this.telegraph(c,m,g.time,g);
    }
    for (const b of g.shocks) {
      ellipse(c,b.x,b.y,b.r,b.r,null,'#fffbd8',14);
      ellipse(c,b.x,b.y,b.r,b.r,null,'#fb5361',9);
      c.save(); c.setLineDash([9,14]); c.lineDashOffset=-g.time*42;
      ellipse(c,b.x,b.y,b.r,b.r,null,'#ffdb64',4); c.restore();
    }
    for (const m of g.mobs) if (!m.elite && m.hp>0) this.monster(c,m,g.time,g);
    if (g.elite) this.monster(c,g.elite,g.time,g);
    this.weapons(c,g);
    this.effects(c);
    this.hero(c,g);
    this.drawLabels(c);
    for (const orb of g.orbs) {
      put(c,orb.blue?'juice':orb.purple?'plum':'orb',orb.x,orb.y,32,orb.age*4);
    }
    c.restore();
    if (this.flash>0) {
      const tint=c.createRadialGradient(g.w/2,g.h/2,Math.min(g.w,g.h)*0.3,g.w/2,g.h/2,Math.max(g.w,g.h)*0.56);
      tint.addColorStop(0,'#ff3f4800'); tint.addColorStop(1,'#ff304e');
      c.globalAlpha=this.flash;
      c.fillStyle=tint;
      c.fillRect(0,0,g.w,g.h);
      c.globalAlpha=1;
    }
  }
}
