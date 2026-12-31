'use strict';

class Run {
  constructor(aspect = 16/9, seed = Date.now(), notify = () => {}, difficulty='normal') {
    Object.assign(this,fieldSize(aspect));
    this.mode = MODES[difficulty] || MODES.normal;
    this.seed=seed;
    this.random = makeRandom(seed);
    this.eventRandom=makeRandom(seed ^ 0x7240b42);
    this.giantUntil=this.combo=this.bestCombo=this.comboUntil=0;
    this.nextPickup=HZ*15;
    this.cardRandom = makeRandom(seed ^ 0x92acc6f);
    this.send = notify;
    this.status = 'playing';
    this.ticks = this.wave = this.kills = this.nextId = 0;
    this.player = { x:this.w/2, y:this.h/2, r:17, hp:100, maxHp:100,
      face:1, moving:false, walk:0, shield:0, hurt:0, attack:0, joy:0, dirX:1, dirY:0,
      dashLeft:0, dashAt:0, dashUntil:0, dashStart:null, perfect:false, focus:0, barrier:false, recharge:0 };
    this.equipped=['bubble'];
    this.offered={};
    this.ultimate=null;
    this.energy=this.rushUntil=this.rushes=this.grazes=0;
    this.reactionAt={};
    this.reactions=0;
    this.friends=[];
    this.aids=[];
    this.satellites=[];
    this.specialAt=0;
    this.special=null;
    this.iceField=null;
    this.schedule=planEncounters(seed);
    this.items = Object.fromEntries([...WEAPONS,...TREATS].map(id=>[id,0]));
    this.bonuses = { ...this.items };
    this.items.bubble=1;
    this.legends = {};
    this.extraDamage = Object.fromEntries(WEAPONS.map(id=>[id,0]));
    this.damage = {...this.extraDamage};
    this.level = 1;
    this.nextDraft = 0;
    this.xp = this.earned = this.ssrs = this.dry = this.reward = 0;
    this.rerolls = 1;
    this.options = [];
    this.mobs = [];
    this.shots = [];
    this.rings = [];
    this.bombs = [];
    this.trail = [];
    this.bees = [];
    this.beam = null;
    this.drops = [];
    this.orbs = [];
    this.shocks = [];
    this.boss = this.elite = null;
    this.eliteKills = this.fastKills = this.perfects = this.dashes = this.slow = 0;
    this.eliteResults = [null,null,null];
    this.spawnMeter = this.spin = this.salvos = 0;
    this.heartCooldown = 17;
    this.cool = { ...this.extraDamage, bubble:0.18 };
    for (let i=0;i<6;i++) this.spawn(true,i);
  }
  get time() { return this.ticks / HZ; }
  get nightmare() { return this.mode===MODES.nightmare; }
  get spawnScale() { return this.mode.spawn+(this.nightmare ? this.wave*.14 : 0); }
  get goal() { return Math.round((GOALS[this.level-1] || 0)/this.mode.gem); }
  get magnet() { return this.mode.magnet * (1 + this.items.mint*0.25); }
  get speed() { return 220 * (1 + this.items.mint*0.08 + this.bonuses.mint*0.06); }
  get power() { return (1+this.bonuses.star*0.08) * (this.player.focus>0 ? 1.35 : 1); }
  get dashTicks() { return DODGE.cooldown - this.items.bolt*24; }
  get dashWait() { return Math.max(this.player.dashAt-this.ticks,0); }
  get eliteTime() { return this.elite ? Math.max(0,15-(this.ticks-this.elite.born)/HZ) : 0; }
  get giant() { return this.giantUntil>this.ticks; }
  get rushing() { return this.rushUntil>this.ticks; }

  charge(amount) {
    if (!this.rushing) this.energy=Math.min(100,this.energy+amount);
  }

  updateRush() {
    if (this.rushUntil && this.ticks===this.rushUntil) {
      this.attract(Infinity);
      this.send('rushEnd',this.player);
    }
    if (this.energy<100) return;
    this.energy=0;
    this.rushUntil=this.ticks+5*HZ;
    this.rushes++;
    for (const id of this.equipped) this.cool[id]=0;
    this.send('rush',this.player);
  }

  bounds() {
    const portrait = this.w < this.h;
    return { left:this.w*0.045+10, top:portrait?126:96, right:this.w*0.955-10,
      bottom:this.h - (portrait ? 124 : 89) };
  }

  contain(point,padding=0) {
    const b=this.bounds();
    point.x=clamp(point.x,b.left+padding,b.right-padding);
    point.y=clamp(point.y,b.top+padding,b.bottom-padding);
    return point;
  }

  resize(aspect) {
    const next = fieldSize(aspect);
    const sx = next.w/this.w, sy=next.h/this.h;
    if (Math.abs(sx-1)<0.0001) return;
    const scale = obj => { obj.x *= sx; obj.y *= sy; };
    Object.assign(this,next);
    scale(this.player);
    this.contain(this.player);
    if (this.player.dashStart) scale(this.player.dashStart);
    for (const list of [this.mobs,this.drops,this.orbs,this.shots,this.bombs,this.shocks]) {
      for (const o of list) {
        scale(o);
        if (o.march) o.march.remaining*=o.march.horizontal?sx:sy;
        if (o.target) { scale(o.target); this.contain(o.target); }
        if (o.from) scale(o.from);
        if (o.kind==='lemon' && o.state==='aim') this.aimCharge(o);
      }
    }
    for (const d of this.drops) this.contain(d);
    for (const point of [...this.trail,...this.bees,...this.friends,...this.satellites,...this.aids]) scale(point);
    if (this.special) scale(this.special);
    if (this.iceField) scale(this.iceField);
    this.updateRings(0);
  }

  pause() { if (this.status==='playing') this.status='paused'; }
  resume() { if (this.status==='paused') this.status='playing'; }

  reroll() {
    if (this.status!=='level' || !this.rerolls) return false;
    this.rerolls--;
    this.options=draft(this,true);
    this.send('reroll',this.player);
    return true;
  }

  upgrade(index) {
    if (this.status!=='level' || !Number.isInteger(index) || !this.options[index]) return false;
    const card = this.options[index];
    applyCard(this,card);
    this.nextDraft=this.ticks+HZ*(this.level<5?5:7);
    this.options=[];
    this.status='playing';
    this.send('upgrade',{...this.player,id:card.id,rank:card.rank});
    return true;
  }

  heal(value) {
    const p=this.player, amount=Math.min(value,p.maxHp-p.hp);
    if (amount>0) {
      p.hp+=amount;
      this.send('heal',{x:p.x,y:p.y-30,amount});
    }
  }

  // Instant dash input. Absolute tick deadlines allow pausing without using
  // up cooldowns, and avoid an extra frame of invulnerability from rounding.
  dash(input=ORIGIN) {
    const p=this.player;
    if (this.status!=='playing' || this.dashWait || p.dashLeft>0 || this.ticks<p.dashUntil) return false;
    const len=Math.hypot(input.x,input.y);
    if (len>0.04) { p.dirX=input.x/len; p.dirY=input.y/len; }
    p.dashLeft=DODGE.seconds;
    p.dashAt=this.ticks+this.dashTicks;
    p.dashUntil=this.ticks+DODGE.invincible+this.bonuses.bolt*6;
    p.dashStart={x:p.x,y:p.y};
    p.perfect=false;
    this.dashes++;
    if (this.legends.mint) this.attract(390);
    this.send('dodge',p);
    return true;
  }

  attract(radius) {
    for (const d of this.drops) if (touches(d,this.player,radius)) d.pull=true;
  }

  checkEvade(center,radius,ringWidth=0) {
    const clips = q => ringWidth ? Math.abs(Math.sqrt(distance2(center,q))-radius)<=ringWidth : touches(center,q,radius);
    return this.evadeIf(clips);
  }

  evadeIf(clips) {
    const p=this.player;
    const hit=clips(p);
    if (p.dashStart && this.ticks<=p.dashUntil) {
      if (p.shield>0 || (!hit && !clips(p.dashStart))) return false;
      if (!p.perfect) {
        p.perfect=true;
        p.focus=2;
        this.perfects++;
        this.charge(12);
        this.slow=7;
        if (this.legends.bolt) p.dashAt=p.dashUntil;
        this.attract(365);
        this.send('perfect',p);
      }
      return false;
    }
    return hit;
  }

  move(input,dt) {
    const p=this.player;
    for (const key of ['shield','attack','hurt','joy','focus']) p[key]=Math.max(0,p[key]-dt);
    if (this.legends.milk && !p.barrier && this.ticks>=p.recharge) p.barrier=true;
    if (this.ticks>p.dashUntil) p.dashStart=null;
    if (this.slow>0) this.slow--;
    const speed=Math.hypot(input.x,input.y);
    const dashing=p.dashLeft>0;
    p.moving=dashing || speed>0.04;
    if (!p.moving) return;
    if (dashing) {
      const amount=Math.min(dt,p.dashLeft);
      const units=DODGE.distance*amount/DODGE.seconds;
      this.send('trail',p);
      p.dashLeft=Math.max(0,p.dashLeft-amount);
      p.x+=p.dirX*units;
      p.y+=p.dirY*units;
    } else {
      p.dirX=input.x/speed; p.dirY=input.y/speed;
      const f=dt*this.speed/Math.max(1,speed);
      p.x+=input.x*f;
      p.y+=input.y*f;
    }
    if (Math.abs(p.dirX)>0.04) p.face=Math.sign(p.dirX);
    p.walk+=dt*14*(dashing?2:Math.min(1,speed));
    this.contain(p);
    if (this.ticks%8===0) this.send('step',p);
  }

  hurt(amount,from) {
    const p=this.player;
    if (p.shield>0 || p.hp<=0 || (p.dashStart && this.ticks<=p.dashUntil)) return;
    if(this.giant && from.kind && !isMajor(from))return;
    if (p.barrier) {
      p.barrier=false;
      p.recharge=this.ticks+15*HZ;
      p.shield=0.72;
      this.send('block',p);
      return;
    }
    amount=Math.round(amount*this.mode.damage);
    this.combo=0;
    p.hp=Math.max(0,p.hp-amount);
    p.shield=0.8;
    p.hurt=0.34;
    const angle=Math.atan2(p.y-from.y,p.x-from.x);
    p.x+=Math.cos(angle)*15; p.y+=Math.sin(angle)*15;
    this.contain(p);
    this.send('hurt',{x:p.x,y:p.y,amount});
    if (!p.hp) this.status='lost';
  }

  // Only credit remaining HP. A 100-damage hit on a 1-HP enemy earns 1.
  hit(m,damage,from,knock=40,weapon='bubble',splash=false) {
    if (!canTarget(m) || this.status!=='playing') return;
    const credited=WEAPONS.includes(weapon);
    const guard=m.guardian;
    if (guard?.march && guard.hp>0 && guard.frozen<=this.ticks && touches(m,guard,103) &&
      (from.x-guard.x)*guard.dx+(from.y-guard.y)*guard.dy>0 && credited) {
      damage*=.35;
      if (m.hurt<=0) this.send('block',guard);
    }
    if (m.kind==='knight' && credited && m.frozen<=this.ticks) {
      const facing=(from.x-m.x)*Math.cos(m.guard)+(from.y-m.y)*Math.sin(m.guard);
      if (facing>0) {
        damage*=.3;
        knock*=.3;
        if (m.hurt<=0) this.send('block',m);
      }
    }
    if(m.armor>0){
      m.armor=Math.max(0,m.armor-damage);
      damage*=.48;
      if(!m.armor)this.send('shatter',m);
    }
    if (m.state==='dash' && credited) {
      damage*=1-DASH.resistance;
      knock*=1-DASH.resistance;
    }
    if (m.sticky>this.ticks && this.items.honey>=4) damage*=1.3;
    const crit=credited && !splash && this.random()<0.13+this.items.star*0.10;
    if (credited) {
      damage*=this.power*(1+this.extraDamage[weapon]);
      if (['donut','bee','laser'].includes(weapon)) damage*=1+this.bonuses[weapon]*.2;
    }
    const amount=Math.min(m.hp,Math.max(1,Math.round(damage*(crit?2:1))));
    if (credited) this.damage[weapon]+=amount;
    if (m.kind==='king' && credited) this.charge(100*amount/m.maxHp);
    m.hp-=amount;
    if (m.kind==='king' && m.hp>0) {
      const stage=m.hp<=m.maxHp*.35?3:m.hp<=m.maxHp*.7?2:1;
      if (stage!==m.stage) {
        m.stage=stage;
        this.send('phase',m);
      }
    }
    m.hurt=0.14;
    if (m.variant==='bounce' && knock>0) {
      const angle=Math.atan2(m.y-from.y,m.x-from.x);
      m.vx=440*Math.cos(angle);
      m.vy=440*Math.sin(angle);
      m.bounceUntil=this.ticks+HZ;
    } else if (!isMajor(m)) {
      const f=knock/Math.max(1,Math.sqrt(distance2(m,from)))*(m.kind==='matcha'?0.45:1);
      m.knockX+=(m.x-from.x)*f;
      m.knockY+=(m.y-from.y)*f;
    }
    this.send('hit',{id:m.id,x:m.x,y:m.y-m.r,amount,crit});
    if (crit && this.legends.star && m.kind!=='king') {
      this.send('critBurst',m);
      for (const other of this.mobs) {
        if (other!==m && touches(m,other,86)) this.hit(other,amount*.25,m,28,weapon,true);
      }
    }
    if (m.hp>0) return;
    this.kills++;
    this.send('pop',m);
    if (m.kind==='king') {
      this.status='won';
      this.player.joy=1;
      this.orbs.length=this.shocks.length=0;
      return;
    }
    this.charge(m.elite?5:[1.49,.76,.41,.8][this.wave]/this.spawnScale);
    if (m.elite) this.finishElite(m);
    if (m.variant) defeatVariant(this,m);
    defeatMob(this,m);
    const drop = this.contain({x:m.x,y:m.y,xp:m.elite?12:CREATURE[m.kind].xp,age:0,pull:!!m.elite,phase:m.phase});
    this.addDrop(drop);
    if (this.heartCooldown<=0 && this.player.hp<this.player.maxHp && this.random()<0.15) {
      this.addDrop(this.contain({...drop,x:drop.x+24,xp:0}));
      this.heartCooldown=17+this.random()*6+(this.nightmare?10:0);
    }
  }

  addDrop(drop) {
    // Stack unclaimed candy instead of letting it clutter the late game.
    if (drop.xp && !drop.pull && this.drops.length>=54) {
      let best, dist=Infinity;
      for (const d of this.drops) {
        if (!d.xp || d.pull) continue;
        const gap=distance2(d,drop);
        if (gap<dist) { dist=gap; best=d; }
      }
      if (best && (dist<45*45 || this.drops.length>=108)) {
        best.xp+=drop.xp;
        return;
      }
    }
    this.drops.push(drop);
  }

  collect(dt) {
    const p=this.player;
    this.heartCooldown-=dt;
    for (let i=this.drops.length-1;i>=0;i--) {
      const d=this.drops[i];
      d.age+=dt;
      if (d.type && !d.pull && d.age>13) { this.drops.splice(i,1); continue; }
      if (d.age<0.12) continue;
      const dist=Math.sqrt(distance2(d,p));
      if (dist<this.magnet) d.pull=true;
      if (!d.pull) continue;
      const travel=595*dt;
      if (dist>travel+p.r) {
        d.x+=(p.x-d.x)*travel/dist;
        d.y+=(p.y-d.y)*travel/dist;
        continue;
      }
      this.drops.splice(i,1);
      if (d.type) {
        usePickup(this,d);
        if (this.status!=='playing') return;
      } else if (d.xp>0) {
        if (this.goal) this.xp+=d.xp;
        this.earned+=d.xp;
        this.send('pickup',d);
      } else this.heal(20);
    }
    const lastChance=!this.goal && !this.ultimate && !Object.keys(this.offered).length && this.equipped.some(id=>this.items[id]===5);
    if (!this.rushing && this.ticks>=this.nextDraft && (lastChance || this.goal && this.xp>=this.goal)) {
      if (!lastChance) {
        this.xp-=this.goal;
        this.level++;
      }
      if (!this.goal) this.xp=0;
      this.options=draft(this);
      this.status='level';
      this.send('level',p);
    }
  }

  addMob(kind, x, y, spec=CREATURE[kind]) {
    if (this.mobs.length >= LIMIT) return;
    const m = { id: this.nextId++, kind, x, y, r: spec.radius, hp: spec.hp, maxHp: spec.hp,
      damage:spec.damage, speed: spec.speed, state: 'walk', phase: this.random() * TAU, face: x > this.player.x ? -1 : 1,
      hurt: 0, age: 0, cold: 0.65 + this.random() * 1.1, duration: 0, knockX: 0, knockY: 0,
      ringHit: 0, dx: 0, dy: 0, armor:0, frozen:0, sticky:0, laserUntil:0, honeyAt:0,
      guard:Math.atan2(this.player.y-y,this.player.x-x) };
    this.mobs.push(m);
    return m;
  }

  spawn(initial = false, slot = 0) {
    if (this.mobs.length >= LIMIT || this.boss) return;
    const r = this.random();
    const kind = spawnKind(this.time,r);
    let x, y;
    if (initial) {
      const angle = TAU * (slot + 0.32 + this.random() * 0.22) / 6;
      x = this.w * (0.5 + Math.cos(angle) * (0.24 + this.random() * 0.12));
      y = this.h * (0.5 + Math.sin(angle) * (0.23 + this.random() * 0.09));
    } else {
      // Choose an edge by perimeter, avoiding spawns under the player.
      for (let i = 0; i < 6; i++) {
        if (this.random() < this.w / (this.w + this.h)) {
          x = this.random() * this.w;
          y = this.random() < 0.5 ? -24 : this.h + 24;
        } else {
          y = this.random() * this.h;
          x = this.random() < 0.5 ? -24 : this.w + 24;
        }
        if (!touches({x, y}, this.player, 195)) break;
      }
    }
    return this.regular(kind,x,y);
  }

  regular(kind,x,y) {
    const m = this.addMob(kind,x,y);
    if (!m) return;
    const progress = clamp((this.time - 36) / (ROUND - 36), 0, 1);
    m.hp = m.maxHp = Math.round(m.hp * this.mode.hp * (1 + progress * this.mode.growth));
    m.speed *= (1 + progress * 0.46) * this.mode.speed;
    return m;
  }


  beginElite(i) {
    const spec=ELITES[i], p=this.player;
    const spawn=this.contain({x:this.w*(p.x>this.w/2 ? 0.24:0.76),
      y:this.h*(p.y>this.h/2 ? 0.32:0.68)},48);
    if (this.mobs.length>=LIMIT) this.mobs.shift();
    const m=this.elite=this.addMob(spec.kind,spawn.x,spawn.y,spec);
    Object.assign(m,{elite:true,index:i,name:spec.name,born:this.ticks,cold:0.7,combo:0});
    m.hp=m.maxHp=Math.round(spec.hp*this.mode.hp);
    m.speed*=this.mode.speed;
    if (m.kind==='crab') Object.assign(m,{state:'scuttle',axis:'x',cold:.5});
    if (this.nightmare) m.armor=m.maxArmor=Math.round(m.hp*.35);
    this.eliteResults[i]='active';
    this.send('elite',spec);
  }

  finishElite(m) {
    const fast=this.ticks-m.born<=15*HZ;
    this.eliteResults[m.index]=fast?'fast':'cleared';
    this.eliteKills++;
    this.friends.push({kind:m.kind,x:m.x,y:m.y,ready:0,assisted:false});
    if (fast) this.fastKills++;
    this.elite=null;
    if (this.goal) this.reward=Math.max(this.reward,fast?2:1);
    else this.heal(fast?25:12);
    this.send('reward',{ ...m,fast,capped:!this.goal });
    this.attract(Infinity);
    this.addDrop(this.contain({x:m.x,y:m.y,type:'chest',xp:0,age:-.3,pull:true,phase:m.phase}));
  }

  summonGrapes(m,n) {
    for (let i=0;i<n;i++) {
      const angle=i*TAU/n+m.phase;
      const small=this.regular('grape',m.x+Math.cos(angle)*62,m.y+Math.sin(angle)*62);
      if (!small) break;
      small.r=12;
      small.hp=small.maxHp=Math.round(small.hp*0.58);
      small.speed*=1.28;
      small.mini=true;
    }
  }

  surge(index) {
    spawnFormation(this,index);
  }

  beginBoss() {
    for (const m of this.mobs) this.send('puff',m);
    this.mobs.length=this.shots.length=this.bombs.length=this.orbs.length=this.shocks.length=0;
    this.attract(Infinity);
    this.beam=null;
    this.special=this.iceField=null;
    this.specialAt=0;
    this.aids.length=0;
    for (const [index,friend] of this.friends.entries()) friend.ready=this.ticks+HZ*(1.5+index*3);
    for (const bee of this.bees) bee.target=null;
    const p=this.player;
    const start=this.contain({x:this.w*(p.x>this.w/2?0.24:0.76),y:this.h*(p.y>this.h/2?0.3:0.7)},65);
    const k=this.boss=this.addMob('king',start.x,start.y);
    k.name=CREATURE.king.name;
    k.stage=1;
    k.jumps=0;
    k.hp=k.maxHp=Math.round(k.hp*this.mode.king);
    if (this.nightmare) k.armor=k.maxArmor=Math.round(k.hp*.16);
    k.state='air';
    k.from={...start}; k.target={...start};
    k.cold=k.duration=1.25;
    k.landingRadius=126;
    k.entry=true;
    p.shield=Math.max(p.shield,1);
  }

  updateWave(dt) {
    const index=Math.min(3,Math.floor(this.ticks/(60*HZ)));
    if (index!==this.wave) {
      if (this.elite) {
        this.eliteResults[this.elite.index]='escaped';
        this.mobs=this.mobs.filter(m=>m!==this.elite);
        this.send('puff',this.elite);
        this.elite=null;
      }
      this.wave=index;
      if (index===3) this.beginBoss();
      this.send('wave',{wave:index});
    }
    if (this.boss) return;
    if (this.ticks===ELITES[index].at*HZ) this.beginElite(index);
    if (this.ticks===(SURGES[index].at-2)*HZ) this.send('formation',FORMATIONS[this.schedule.formations[index]]);
    if (this.ticks===SURGES[index].at*HZ) this.surge(index);
    for (const event of this.schedule.mutants) {
      if (this.ticks===(event.at-2)*HZ) this.send('mutation',VARIANTS[event.id]);
      if (this.ticks===event.at*HZ) spawnMutant(this,event);
    }
    if (this.ticks===9*HZ && this.level===1) this.xp=Math.max(this.xp,this.goal);
    const t=this.time;
    const rate=t<60 ? 2.5+t/80 : t<120 ? 3.25+(t-60)/37 : t<160 ? 4.9+(t-120)/22 : 8+(t-160)/10;
    this.spawnMeter+=this.spawnScale*rate*dt;
    while (this.spawnMeter>=1) { this.spawn(); this.spawnMeter--; }
  }

  predict(seconds) {
    const player=this.player;
    const distance=player.moving ? seconds*this.speed : 0;
    return this.contain({x:player.x+player.dirX*distance,y:player.y+player.dirY*distance});
  }

  aim(m,p=this.player) {
    const len = Math.max(0.001, Math.sqrt(distance2(p, m)));
    m.dx = (p.x - m.x) / len;
    m.dy = (p.y - m.y) / len;
    m.face = m.dx < 0 ? -1 : 1;
  }

  aimCharge(m) {
    this.aim(m,this.nightmare && this.wave>0 ? this.predict(m.elite ? .68 : .53) : this.player);
  }

  updateLemon(m, dt) {
    m.cold -= dt;
    if (m.state === 'walk' && m.cold <= 0 && touches(m, this.player, DASH.range)) {
      this.aimCharge(m);
      m.state = 'aim';
      m.cold = DASH.windup;
    } else if (m.state === 'aim' && m.cold <= 0) {
      m.state = 'dash';
      m.rammed=new Set();
      m.cold = DASH.duration;
    } else if (m.state === 'dash') {
      m.x += m.dx * DASH.speed * dt;
      m.y += m.dy * DASH.speed * dt;
      ramCrowd(this,m);
      if (this.ticks % 3 === 0) this.send('dash', m);
      if (m.cold <= 0 || m.x < 10 || m.y < 10 || m.x > this.w - 10 || m.y > this.h - 10) {
        m.state = 'tired';
        m.cold = 0.65;
      }
    } else if (m.state === 'tired' && m.cold <= 0) {
      m.state = 'walk';
      m.cold = 1.6;
    }
  }

  emitOrbs(m,count,speed,arc=TAU) {
    const directed=arc<TAU;
    const start=directed ? Math.atan2(this.player.y-m.y,this.player.x-m.x)-arc/2 : this.random()*TAU;
    for (let i=0;i<count;i++) {
      const a=start+arc*i/(directed?count-1:count);
      const dx=Math.cos(a),dy=Math.sin(a);
      this.orbs.push({x:m.x+dx*m.r,y:m.y+dy*m.r,dx,dy,speed:speed*this.mode.speed,
        age:0,purple:m.kind==='grape',damage:m.kind==='king'?12:10});
    }
  }

  updateGrape(m,dt) {
    m.cold-=dt;
    if (m.state==='walk' && m.cold<=0) {
      m.state='cast'; m.cold=0.69;
    } else if (m.state==='cast' && m.cold<=0) {
      this.summonGrapes(m,3);
      this.emitOrbs(m,5+this.mode.bullets,166,1.15);
      m.state='walk'; m.cold=3.4;
    }
  }

  updateFlash(m,dt) {
    m.cold-=dt;
    if (m.state==='walk' && m.cold<=0) {
      m.combo=3;
      m.state='aim'; m.cold=0.85;
      this.aimCharge(m);
    } else if (m.state==='aim' && m.cold<=0) {
      m.state='dash'; m.cold=0.63; m.rammed=new Set();
    } else if (m.state==='dash') {
      m.x+=m.dx*690*dt; m.y+=m.dy*690*dt;
      ramCrowd(this,m);
      this.contain(m);
      if (this.ticks%2===0) this.send('dash',m);
      if (m.cold<=0) {
        if (--m.combo>0) {
          m.state='aim'; m.cold=0.54;
          this.aimCharge(m);
        } else {
          m.state='tired'; m.cold=1.75;
          this.emitOrbs(m,7+this.mode.bullets,146);
        }
      }
    } else if (m.state==='tired' && m.cold<=0) {
      m.state='walk'; m.cold=0.48;
    }
  }

  updateCrab(crab,dt) {
    crab.cold-=dt;
    if (crab.state==='scuttle') {
      const axis=crab.axis;
      const stride=crab.speed*dt*(crab.sticky>this.ticks ? .8 : 1);
      crab[axis]+=clamp(this.player[axis]-crab[axis],-stride,stride);
      if (crab.cold>0) return;
      crab.axis=axis==='x'?'y':'x';
      crab.target={x:this.player.x,y:this.player.y};
      crab.halfWidth=this.nightmare?88:72;
      crab.state='pinch';
      crab.cold=crab.duration=this.nightmare ? .77 : .95;
      this.send('warning',crab);
    } else if (crab.state==='pinch' && crab.cold<=0) {
      crab.state='snap';
      crab.cold=.22;
      const center=crab.target[crab.axis];
      this.send('impact',crab.target);
      if (this.evadeIf(point=>Math.abs(point[crab.axis]-center)<=crab.halfWidth)) this.hurt(crab.damage,crab);
    } else if (crab.state==='snap' && crab.cold<=0) {
      crab.state='scuttle';
      crab.cold=crab.axis==='y' ? .14 : this.nightmare ? 1.12 : 1.45;
      crab.target=null;
    }
  }

  updateKing(k,dt) {
    const enraged=k.stage===3;
    k.cold-=dt;
    if (k.state==='walk' && k.cold<=0) {
      if (!k.jumps) k.jumps=k.stage===1?1:enraged && this.nightmare?3:2;
      k.state='aim';
      k.cold=(enraged ? .56 : .78)*(this.nightmare ? .78 : 1);
      k.target=this.contain(this.predict(this.nightmare ? .64 : 0),28);
      k.landingRadius=enraged?151:130;
      this.send('warning',k);
    } else if (k.state==='aim' && k.cold<=0) {
      k.state='air';
      k.cold=k.duration=(enraged ? .54 : .72)*(this.nightmare ? .78 : 1);
      k.from={x:k.x,y:k.y};
    } else if (k.state==='air') {
      const t=clamp(1-k.cold/k.duration,0,1);
      k.x=k.from.x+(k.target.x-k.from.x)*t;
      k.y=k.from.y+(k.target.y-k.from.y)*t;
      if (k.cold<=0) {
        if (!k.entry) k.jumps--;
        k.state='rest'; k.cold=k.jumps>0?.4:1.12;
        this.send('slam',{x:k.x,y:k.y,r:k.landingRadius});
        if (this.checkEvade(k,k.landingRadius+5)) this.hurt(22,k);
        if (!k.entry) {
          if (k.stage===1) this.summonGrapes(k,4);
          else this.emitOrbs(k,(enraged?13:9)+this.mode.bullets,enraged?171:146);
        }
        if (!k.entry && !k.jumps && k.stage>=2 && this.nightmare) {
          this.shocks.push({x:k.x,y:k.y,r:30,age:0,max:420,speed:252*this.mode.speed,touched:false});
        }
        k.entry=false;
      }
    } else if (k.state==='rest' && k.cold<=0) {
      k.state='walk';
      k.speed=(enraged?125:78)*this.mode.speed;
      k.cold=k.jumps>0?0:(enraged?1.15:1.85)*(this.nightmare ? .76 : 1);
    }
  }

  updateMobs(dt) {
    const p=this.player;
    for (const m of this.mobs) {
      if (m.hp<=0) continue;
      m.age+=dt;
      m.hurt=Math.max(0,m.hurt-dt);
      m.ringHit=Math.max(0,m.ringHit-dt);
      if (m.frozen>this.ticks || m.stun>this.ticks || m.swallowed) continue;
      if (m.frozen) shatterIce(this,m);
      if (!m.hp) continue;
      let direction=1;
      if (m.variant) updateVariant(this,m,dt);
      if (m.state==='march') march(this,m,dt);
      else if (m.kind==='king') this.updateKing(m,dt);
      else if (m.kind==='crab') this.updateCrab(m,dt);
      else if (m.elite && m.kind==='grape') this.updateGrape(m,dt);
      else if (m.elite) this.updateFlash(m,dt);
      else if (m.kind==='lemon') this.updateLemon(m,dt);
      else direction=updateSpecialMob(this,m,dt);
      if (this.status!=='playing') return;
      if (m.state==='walk' && !(m.bounceUntil>this.ticks)) {
        this.aim(m);
        const travel=m.speed*dt*direction*(m.haste>this.ticks?1.4:1)*(m.sticky>this.ticks?(isMajor(m)?.8:.43):1);
        m.x+=m.dx*travel; m.y+=m.dy*travel;
      }
      m.x+=m.knockX*dt; m.y+=m.knockY*dt;
      m.knockX*=0.84; m.knockY*=0.84;
    }
    this.separate();
    for (const m of this.mobs) {
      if(!canTarget(m) || m.frozen>this.ticks || m.stun>this.ticks || m.swallowed || m.state==='fuse')continue;
      if (this.giant && !isMajor(m) && touches(m,p,m.r+37)) {
        this.hit(m,m.hp*2,p,390,'giant');
        continue;
      }
      if(this.checkEvade(m,m.r+p.r-2)) this.hurt(m.damage,m);
      if(this.status!=='playing')return;
    }
    for (const b of this.orbs) {
      if(b.age>=(b.life||7))continue;
      b.x+=b.dx*dt*b.speed; b.y+=b.dy*dt*b.speed;
      b.age+=dt;
      if (this.legends.donut && this.rings.some(r=>touches(b,r,29))) {
        const target=this.nearest(b);
        if (target) this.trackingShot(b,target,62,'donut');
        this.send('block',b);
        b.age=10;
      } else if (this.checkEvade(b,27)) {
        this.hurt(b.damage,b); b.age=10;
      } else if (!b.passed) {
        if (p.shield>0 || p.dashStart || p.barrier) {
          if (b.close || touches(b,p,52)) b.passed=true;
        } else if (touches(b,p,52)) b.close=true;
        else if (b.close) {
          b.passed=true;
          this.grazes++;
          this.charge(5);
          this.send('graze',b);
        }
      }
    }
    this.orbs=this.orbs.filter(b=>b.age<(b.life||7) && b.x>-15 && b.y>-15 && b.x<this.w+15 && b.y<this.h+15);
    for (const b of this.shocks) {
      b.age+=dt; b.r+=dt*b.speed;
      if (!b.touched && this.checkEvade(b,b.r,20)) {
        this.hurt(13,b); b.touched=true;
      }
    }
    this.shocks=this.shocks.filter(b=>b.r<b.max);
  }

  // Resolve each close pair only once. A cell spans the largest regular enemy.
  separate() {
    if (this.mobs.length < 2) return;
    const cells = new Map();
    for (const m of this.mobs) {
      if (m.state==='air' || m.hp<=0 || m.swallowed) continue;
      const key = Math.floor(m.x / 56) + Math.floor(m.y / 56) * 128;
      for (let row = -128; row <= 128; row += 128) {
        for (let col = -1; col <= 1; col++) {
          const group = cells.get(key + row + col);
          if (!group) continue;
          for (const n of group) {
            const rad = (m.r + n.r) * 0.95;
            let x = m.x - n.x, y = m.y - n.y;
            if (x*x + y*y >= rad*rad) continue;
            if (!x && !y) x = 0.1;
            const len = Math.sqrt(x*x + y*y);
            const f = (rad - len) / len * 0.31;
            x *= f;
            y *= f;
            if (!isMajor(m) && m.state!=='dash' && m.state!=='fuse') { m.x+=x; m.y+=y; }
            if (!isMajor(n) && n.state!=='dash' && n.state!=='fuse') { n.x-=x; n.y-=y; }
          }
        }
      }
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(m);
    }
  }

  nearest(from,range=Infinity) {
    let target=null, best=Infinity;
    for (const m of this.mobs) {
      if (!canTarget(m)) continue;
      const d=distance2(m,from);
      if (d>range*range && !isMajor(m)) continue;
      if (d<best) { best=d; target=m; }
    }
    return target;
  }

  trackingShot(from,target,damage,weapon,offset=0) {
    const angle=Math.atan2(target.y-from.y,target.x-from.x)+offset;
    this.shots.push({x:from.x,y:from.y,vx:Math.cos(angle)*450,vy:Math.sin(angle)*450,
      hit:[],weapon,damage,age:0,left:1,homing:target});
  }

  fireBubbles(target) {
    const p=this.player, lv=this.items.bubble;
    const base=[0,1,2,3,3,5][lv], count=base+(this.rushing?11:0);
    const dir=Math.atan2(target.y-p.y,target.x-p.x);
    const dx=Math.cos(dir),dy=Math.sin(dir);
    for (let i=0;i<count;i++) {
      const delta=i-(base-1)/2;
      const angle=dir+(i>=base?(i-base+1)*TAU/12:lv===5?delta*0.15:0);
      const offset=i>=base?0:lv===5?delta*3:delta*12;
      this.shots.push({x:p.x+dx*18-dy*offset,y:p.y+dy*18+dx*offset,
        vx:Math.cos(angle)*535,vy:Math.sin(angle)*535,age:0,hit:[],weapon:'bubble',
        damage:[0,15,15,16,17,18][lv],left:lv>=4?3:lv===3?2:1});
    }
    if (this.legends.bubble && ++this.salvos%3===0) {
      for (let i=-2;i<=2;i++) this.trackingShot(p,target,14,'bubble',i*0.7);
    }
    p.attack=0.15;
    if (!p.moving) p.face=dx<0?-1:1;
    this.cool.bubble=[0,0.41,0.43,0.43,0.425,0.405][lv]/(1+0.15*this.bonuses.bubble);
    this.send('shoot',p);
  }

  updateShots(dt) {
    this.cool.bubble-=dt;
    if (this.cool.bubble<=0) {
      const target=this.nearest(this.player,370);
      if (target) this.fireBubbles(target);
    }
    for (const b of this.shots) {
      if (b.homing) {
        if (b.homing.hp<=0 || b.homing.state==='air') b.homing=this.nearest(b);
        const m=b.homing;
        if (m) {
          const f=550/Math.max(1,Math.sqrt(distance2(b,m)));
          const blend=b.age<0.11?0.055:0.38;
          b.vx+=((m.x-b.x)*f-b.vx)*blend;
          b.vy+=((m.y-b.y)*f-b.vy)*blend;
        }
      }
      b.x+=b.vx*dt; b.y+=b.vy*dt; b.age+=dt;
      if (b.weapon==='bubble' && !b.icy && this.iceField && touches(b,this.iceField,this.iceField.r)
        && react(this,'shard',b,30)) b.icy=true;
      for (const m of this.mobs) {
        if (!canTarget(m) || !touches(b,m,m.r+10) || b.hit.includes(m.id)) continue;
        b.hit.push(m.id);
        if (b.weapon==='grape') {
          areaHit(this,b,86,b.damage,183,'friend');
          this.send('pulse',{x:b.x,y:b.y,r:86,color:'#ba84ff'});
        } else this.hit(m,b.damage,this.player,42,b.weapon);
        if (b.icy) { scatterIce(this,b,6,m.id); b.icy=false; }
        if (--b.left===0) break;
      }
    }
    this.shots=this.shots.filter(b=>b.left && b.age<3 && b.x>-36 && b.y>-36 && b.x<this.w+36 && b.y<this.h+36);
  }

  updateRings(dt) {
    const lv = this.items.donut;
    if (!lv) return;
    const storm=this.ultimate==='donut';
    this.spin = (this.spin + dt * (storm?8:lv < 4 ? 4.55 : 5.8)) % TAU;
    const expand=storm?62*(1-Math.cos(this.time*3.8)):0;
    const surge=this.rushing?56*(1-Math.cos((this.rushUntil-this.ticks)/HZ*TAU)):0;
    const amount = Math.min(lv, 3), count = lv === 5 ? 6 : amount;
    for (let i = 0; i < count; i++) {
      const outer = i >= amount;
      const angle = (outer ? -this.spin : this.spin) + TAU * i / amount;
      const r = (outer ? 148 : 68)+expand+surge;
      const ring = this.rings[i] || (this.rings[i] = {});
      ring.radius=r;
      ring.x = this.player.x + r * Math.cos(angle);
      ring.y = this.player.y + r * Math.sin(angle);
      ring.angle = angle;
      if (!dt) continue;
      for (const m of this.mobs) {
        if (!canTarget(m) || m.ringHit > 0 || !touches(m, ring, m.r + 21)) continue;
        this.hit(m,storm?52:[0,18,21,25,32,36][lv],this.player,storm?-260:153,'donut');
        if (ring.loaded) {
          ring.loaded=false;
          areaHit(this,ring,98,40,200,'berry');
          this.send('burst',{x:ring.x,y:ring.y,r:98,count:1,type:'mini'});
        }
        m.ringHit = lv===5 ? 0.17 : 0.23;
      }
    }
  }

  throwBerry(from, target, type, r, damage, flight) {
    this.bombs.push({x: from.x, y: from.y, from: {x: from.x, y: from.y},
      target: {x: target.x, y: target.y}, type, r, damage, flight, age: 0});
  }

  launchBerries(lv) {
    const valid = this.mobs.filter(m => canTarget(m) && (isMajor(m) || touches(m,this.player,390)));
    if (!valid.length) return;
    const r = lv === 1 ? 86 : 125;
    const p=this.player;
    const ahead=p.moving ? {x:p.x+105*p.dirX,y:p.y+105*p.dirY} : p;
    let last = null;
    for (let n = 0; n < (lv >= 3 ? 2 : 1); n++) {
      let score = -Infinity, target = null;
      for (const m of valid) {
        let total = 0;
        for (const other of valid) if (touches(m, other, r)) total++;
        if (m.elite) total+=0.75;
        if (last && touches(last, m, r * 1.4)) total *= 0.1;
        // Prioritize clusters in the player's path to cover the bomb's flight time.
        const gap=Math.sqrt(distance2(m,ahead));
        total+=(gap<187?2:0)-gap*0.003;
        if (total > score) { score = total; target = m; }
      }
      const point = {x: target.x + target.dx * 23, y: target.y + target.dy * 23};
      if (n === 1 && last && touches(point, last, 30)) point.x += 36;
      this.throwBerry(this.player, point, 'main', r, lv >= 3 ? 46 : 36, n ? 0.55 : 0.34);
      last = point;
    }
    // A single splash per volley makes early bombing builds less vulnerable to contact.
    let splash=false;
    for (const m of valid) {
      if (m.hp<=0 || m.elite || m.kind==='king' || !touches(m,p,119)) continue;
      this.hit(m,12,p,310,'berry');
      splash=true;
    }
    if (splash) this.send('splash',p);
    this.cool.berry = 1.92 / (1 + 0.15*this.bonuses.berry);
  }

  updateBombs(dt) {
    const lv = this.items.berry;
    if (!lv) return;
    this.cool.berry -= dt;
    if (this.cool.berry <= 0) this.launchBerries(lv);
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.age += dt;
      const t = Math.min(1, b.age / b.flight);
      b.x = b.from.x + (b.target.x - b.from.x) * t;
      b.y = b.from.y + (b.target.y - b.from.y) * t;
      if (b.type==='main' && !b.loaded && this.rings.length) {
        const ring=this.rings.find(item=>!item.loaded && touches(item,b,t===1?b.r+21:41));
        if (ring && react(this,'jam',ring,66)) b.loaded=ring.loaded=true;
      }
      if (t < 1) continue;
      this.bombs.splice(i, 1);
      let count = 0;
      for (const m of this.mobs) {
        if (!canTarget(m) || !touches(m, b, b.r + m.r)) continue;
        // Large targets can overlap every fragment. Keep their combined damage in check.
        const scale = (m.kind==='king'||m.elite) && b.type==='mini' ? 0.35 : 1;
        if (m.frozen>this.ticks && react(this,'frost',m,32)) {
          m.frozen=0;
          areaHit(this,m,112,52,126,'ice');
          scatterIce(this,m,7,m.id);
        }
        this.hit(m, b.damage*scale, b, 140,'berry');
        count++;
      }
      this.send('burst', {x: b.x, y: b.y, r: b.r, count, type: b.type});
      if (b.type !== 'main') continue;
      if (this.legends.berry) {
        const target=this.nearest(b);
        this.throwBerry(b,target || b,'chain',112,38,0.23);
      }
      if (lv >= 4) {
        const start = this.random() * TAU;
        for (let j = 0; j < 3; j++) {
          const a = start + j * TAU / 3;
          this.throwBerry(b, {x: b.x + Math.cos(a) * 103, y: b.y + Math.sin(a) * 103}, 'mini', 64, 22, 0.34);
        }
      }
      if (lv === 5) this.throwBerry(b, b, 'echo', 158, 36, 0.61);
    }
  }

  step(input = ORIGIN) {
    if (this.status !== 'playing') return;
    this.ticks++;
    this.updateWave(DT);
    this.move(input, DT);
    this.updateRush();
    updateFriends(this);
    updateArsenal(this);
    this.mobs = this.mobs.filter(m => m.hp > 0);
    if (this.status !== 'playing') return;
    this.updateMobs(DT);
    if (this.status === 'playing' && this.energy<100) this.collect(DT);
  }
}
