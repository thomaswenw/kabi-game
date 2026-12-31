'use strict';

document.addEventListener('DOMContentLoaded', () => {
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const media = JSON.parse($('#media').textContent);
  const main = $('#game'), field = $('#field'), tools = $('#tools');
  const painter = new Painter(field);
  const audioDesk = new AudioDesk(media);
  const down = new Set();
  const stick = { id:null, x:0, y:0, dx:0, dy:0 };
  const mobilePointer = matchMedia('(pointer:coarse)');
  const pad = $('#pad'), knob = $('#pad span');
  const soundButton = $('[data-go="sound"]'), fullButton = $('[data-go="full"]');
  const assetUrl = new Map();
  const MOVEMENT = ['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight'];
  const input = {x:0,y:0};
  let scene = 'menu', run = null, lastFrame = 0, remainder = 0, frameId = 0;
  let endStarted = 0, messageTimer, noticeUntil = 0, choosing = false, moved = false;
  let hud = {}, difficulty = 'normal', fadeBoxes = [], boundsDirty = false;
  let comboUntil=0, firstInput=null;
  const dashButton = $('#dash'), route = $('#route');
  const stampMarker = (key,name,at) => {
    const node = document.createElement('span');
    node.style.left = (at/ROUND*100)+'%';
    node.title = formatTime(at)+' '+name;
    node.innerHTML = '<img alt="">';
    node.firstChild.src = stampSrc(key);
    node.firstChild.alt = node.title;
    $('#milestones').append(node);
  };
  const stampSrc = id => {
    if (!assetUrl.has(id)) assetUrl.set(id,stampUrl(id));
    return assetUrl.get(id);
  };
  const icon = id => '<svg aria-hidden="true" viewBox="0 0 32 32"><use href="#i-' + id + '"></use></svg>';
  const soundLabel = name => { soundButton.title = name + ' (M)'; soundButton.setAttribute('aria-label',name); };

  function prepare() {
    $('#tallArt').srcset = media.portrait;
    $('#squareArt').srcset = media.square;
    $('#coverArt').src = media.meadow;
    $('#grass').src = media.arena;
    $('#logo').src = media.logo;
    makeStamps();
    $('#favicon').href = stampSrc('hero-smile');
    document.documentElement.style.setProperty('--heart','url("' + stampSrc('heart') + '")');
    document.documentElement.style.setProperty('--empty-heart','url("' + stampSrc('heart-empty') + '")');
    for (const el of $$('[data-icon]')) el.innerHTML = icon(el.dataset.icon);
    for (const el of $$('[data-stamp]')) el.src = stampSrc(el.dataset.stamp);
    for(const el of $$('[data-mode]'))el.title=MODES[el.dataset.mode].summary;
    for (let i=0; i<5; i++) $('#hearts').append(Object.assign(document.createElement('div'),{className:'heart'}));
    for (let index=0;index<SLOTS;index++) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.innerHTML = '<img alt=""><b></b>';
      $('#slots').append(slot);
    }
    for (const [topic,keys] of [['weapons',WEAPONS],['danger',Object.keys(CREATURE).filter(id=>id!=='king')]]) {
      const list=$('[data-info="'+topic+'"]');
      for (const id of keys) {
        const entry=UPGRADES[id] || CREATURE[id], item=document.createElement('li');
        item.innerHTML='<img alt=""><div><h3>'+entry.name+'</h3><p>'+(entry.role?entry.role+'<br>'+FINALS[id].name:entry.tip)+'</p></div>';
        item.firstChild.src=stampSrc(id);
        list.append(item);
      }
    }
    for (const pair of Object.values(PAIRS)) {
      const item=document.createElement('li');
      item.innerHTML='<div class="pair-icons"></div><div><h3>'+pair.name+'</h3><p>'+pair.tip+'</p></div>';
      for (const id of pair.ids) {
        const picture=new Image();
        picture.src=stampSrc(id);
        picture.alt=UPGRADES[id].name;
        item.firstChild.append(picture);
      }
      $('[data-info="pairs"]').append(item);
    }
    const note=document.createElement('li');
    note.innerHTML='<div><h3>自动触发</h3><p>两种攻击碰到一起就有效，无需额外操作。</p></div>';
    $('[data-info="pairs"]').append(note);
    for (const s of ELITES) stampMarker('elite-'+s.kind,s.name,s.at);
    stampMarker('crown', CREATURE.king.name, ROUND);
    if (!window.AudioContext && !window.webkitAudioContext) soundButton.hidden=true;
    if (mobilePointer.matches) {
      $('#moveTip').textContent='左手按住草地拖动，松开停下。糯米会自动攻击，靠近糖果就能拾取升级。';
      $('#dashTip').textContent='右手点冲刺，冷却 3 秒。快被击中时冲刺可吸糖，伤害提升 35%，持续 2 秒。';
    }
    const lights = [[6,31,2],[12,10,1.9],[38,17,1.6],[33,65,1.3],[8,62,2.2],[42,40,1.9],
      [48,24,1.6],[53,66,1.9],[67,19,1.6],[84,15,2.3],[79,62,2.7],[94,71,2.1],
      [62,84,1.7],[14,85,2.1],[24,53,1.4],[90,50,1.6]];
    lights.forEach(([x,y,s],i) => {
      const el = new Image();
      el.src = stampSrc('sparkle');
      el.style.cssText = '--x:'+x+'%;--y:'+y+'%;--sz:'+s+'rem;--d:'+(-i*0.73)+'s';
      $('#glimmers').append(el);
    });
    $('#media').remove();
    resize();
    view('menu');
    $('#boot').remove();
  }

  function releasePad() {
    if (stick.id !== null && field.hasPointerCapture(stick.id)) field.releasePointerCapture(stick.id);
    stick.id = null;
    stick.dx = stick.dy = 0;
    pad.hidden = true;
  }
  function clearInput() {
    down.clear();
    firstInput=null;
    releasePad();
  }
  function view(next) {
    scene = next;
    main.dataset.scene = scene;
    const playing = scene === 'playing';
    const onHome = scene === 'menu' || scene === 'guide';
    const summary = ['paused','won','lost'].includes(scene);
    const dialog = summary || scene === 'guide' || scene === 'level';
    $('#home').hidden = !onHome;
    $('#home').inert = scene !== 'menu';
    $('#arena').hidden = onHome;
    $('#arena').inert = !playing;
    dashButton.tabIndex = playing ? 0 : -1;
    boundsDirty=true;
    $('#veil').hidden = !dialog;
    $('#guide').hidden = scene !== 'guide';
    $('#draft').hidden = scene !== 'level';
    $('#summary').hidden = !summary;
    $('#kills').hidden = !playing;
    fullButton.hidden = playing || !document.fullscreenEnabled;
    $('[data-go="pause"]').hidden = !playing;
    tools.hidden = !['playing','menu','paused'].includes(scene);
    tools.style.zIndex = scene === 'paused' ? '7' : '';
    if(scene!=='menu')$('#message').hidden=true;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (scene !== 'level' && !playing) {down.clear(); firstInput=null;}
    if(scene==='level' && stick.id!==null)firstInput={...stick};
    releasePad();
    if(playing && firstInput) {
      // Restore a thumb kept on the glass while the other hand picked a card.
      try {
        field.setPointerCapture(firstInput.id);
        if(field.hasPointerCapture(firstInput.id)) {
          Object.assign(stick,firstInput);pad.hidden=false;
        }
      } catch { /* The browser may already have released this contact. */ }
      firstInput=null;
    }
    audioDesk.setScene(scene);
    if (summary) showSummary();
    if (scene === 'level') showChoices();
    if (scene === 'guide') {
      setTip('basics');
      $('#guideTabs button').focus({preventScroll:true});
    }
    if (scene === 'menu') {
      cancelAnimationFrame(frameId);
      run = null;
      painter.reset();
    }
  }

  function start(seed=Date.now()) {
    cancelAnimationFrame(frameId);
    clearInput();
    hud = {};
    comboUntil=noticeUntil=0;
    $('#combo').hidden=$('#timed').hidden=$('#message').hidden=true;
    clearTimeout(messageTimer);
    choosing = moved = false;
    painter.reset();
    run = new Run(main.clientWidth / main.clientHeight, seed, (name,data) => {
      painter.event(name,data);
      audioDesk.play(name,data);
      if (name==='wave') announceWave(data.wave);
      else if (name==='elite') announce(data.name+'登场',data.warning);
      else if (name==='phase') {
        if (data.stage===2) announce('国王连跳！',run.nightmare?'躲开红圈，冲过最后的冲击波':'躲开红圈，留意环形果弹');
        else announce('国王狂暴！',run.nightmare?'小心三连跳，变向躲开':'等它落地，再贴近攻击');
      }
      else if (name==='powerup') {
        hud.pickup=data;
        hud.pickupEnd=run.time+2.4;
        boundsDirty=true;
      }
      else if(name==='combo') {
        const el=$('#combo');
        el.hidden=true;
        el.querySelector('strong').textContent=data.count+' 连杀';
        void el.offsetWidth;
        el.hidden=false;
        comboUntil=run.time+1.1;
        boundsDirty=true;
      }
      else if (name==='formation') announce(data.name+'来袭',data.tip);
      else if (name==='mutation') announce('变异 · '+data.name,data.tip);
      else if (name==='ultimate') announce(FINALS[data.id].name,FINALS[data.id].detail);
      else if (name==='reward') {
        const prize = data.capped ? '恢复生命' : '保底 '+(data.fast?2:1)+' 张 SR 以上';
        announce('收服'+data.name,(data.fast?'速杀！':'')+prize+' · 伙伴将援战');
      }
    },difficulty);
    view('playing');
    $('#hint').textContent = mobilePointer.matches ? '左手拖动移动，右手点冲刺' : 'WASD 或方向键移动，空格冲刺';
    $('#hint').hidden = false;
    announceWave(0);
    render();
    schedule();
  }

  function schedule() {
    cancelAnimationFrame(frameId);
    lastFrame = performance.now();
    remainder = 0;
    frameId = requestAnimationFrame(loop);
  }

  function pause() {
    if (scene !== 'playing') return;
    cancelAnimationFrame(frameId);
    run.pause();
    view('paused');
  }
  function resume() {
    if (scene !== 'paused') return;
    run.resume();
    view('playing');
    schedule();
  }

  function announceWave(wave) {
    const sub = ['自动攻击，靠近糖果升级',run.nightmare?'蓝莓和柠檬会预判，看到虚线就变向':'避开蓝莓的果汁弹',
      '绕到饼干骑士背后',run.nightmare?'国王会预判，变向躲开红圈':'躲开红圈，趁落地反击'][wave];
    announce(WAVES[wave],sub);
  }

  function announce(title, sub) {
    const el = $('#notice');
    el.hidden = true;
    el.querySelector('b').textContent = title;
    el.querySelector('small').textContent = sub;
    void el.offsetWidth;
    el.hidden = false;
    noticeUntil = run.time + 2.51;
    boundsDirty=true;
  }

  function setTip(tip) {
    for (const tab of $$('[data-tip]')) tab.setAttribute('aria-pressed',String(tab.dataset.tip===tip));
    for (const list of $$('[data-info]')) list.hidden = list.dataset.info!==tip;
  }

  function showSummary() {
    const win = scene === 'won', paused = scene === 'paused';
    $('#mood').src = stampSrc(win?'hero-happy':paused?'hero-smile':'hero-sad');
    $('#resultTitle span').textContent = win ? '大获全胜' : paused ? '暂停中' : '再接再厉';
    const target = run.boss ? '击败布丁国王' : '再坚持 '+formatTime(Math.ceil(ROUND-run.time))+'，迎战布丁国王';
    const loss = run.boss ? '国王连续跳跃时，向侧面冲刺躲开红圈。' :
      run.elite?.kind==='crab' ? '红带横着就上下躲，竖着就左右躲。' :
      !run.dashes ? '快被击中时冲刺，触发完美闪避。' :
      run.wave===1 ? '把辣椒引到怪群，闪烁时赶快离开。' :
      run.wave===2 ? '绕开盾牌，优先清理爆米花妈妈。' : '柠檬会撞飞同伴，看到虚线就往侧面走。';
    $('#resultMessage').textContent = win ? '打败了布丁国王，草原恢复了平静！' :
      paused ? run.mode.name+' · '+target : loss;
    $('#trophy').hidden = !win;
    $('#currentBuild').hidden=!paused;
    if(paused){
      $('#currentBuild').replaceChildren();
      for (const id of run.equipped) {
        const item=document.createElement('span');
        item.innerHTML='<img alt="'+UPGRADES[id].name+'">'+(id===run.ultimate?'终极':'Lv.'+run.items[id]);
        item.firstChild.src=stampSrc(id===run.ultimate?'final-'+id:id);
        $('#currentBuild').append(item);
      }
    }
    $('#reportHead').hidden = $('#breakdown').hidden = paused;
    if (!paused) {
      $('#reportMode').textContent = run.mode.name+' · '+(run.boss?'首领战':'第 '+(run.wave+1)+' 波');
      $('#grade').textContent = gradeFor(run);
      $('#grade').title = '通关获得 A，击败全部精英并完成至少 3 次完美闪避后通关获得 S';
      $('#finalElites').textContent = run.eliteKills+'/3';
      $('#finalPerfect').textContent = run.perfects;
      $('#finalSSR').textContent = run.ssrs;
      $('#highlights').textContent='最高连杀 '+run.bestCombo+'  ·  暴走 '+run.rushes+' 次  ·  擦弹 '+run.grazes+' 次';
      const bars = $('#damageBars');
      bars.replaceChildren();
      shares(run.damage,run.equipped).forEach((n,i) => {
        const key=run.equipped[i], row=document.createElement('div');
        row.className='damage-row '+key;
        const weapon=key===run.ultimate?'★ '+FINALS[key].name:UPGRADES[key].name+' Lv.'+run.items[key];
        row.innerHTML='<img alt=""><span>'+weapon+'</span><div><b style="width:'+n+'%"></b></div><strong>'+n+'%</strong>';
        row.firstChild.src=stampSrc(key===run.ultimate?'final-'+key:key);
        row.title=UPGRADES[key].name+' · '+run.damage[key]+' 点伤害';
        bars.append(row);
      });
    }
    $('#finalTime').textContent = formatTime(run.time);
    $('#finalKills').textContent = run.kills;
    $('#finalLevel').textContent = 'Lv.' + run.level;
    $('#restart').hidden = !paused;
    $('#same').hidden=paused;
    $('#again').dataset.go = paused ? 'resume' : 'play';
    $('#again i').innerHTML = icon(paused ? 'play' : 'retry');
    $('#again span').textContent = paused ? '继续游戏' : '再来一局';
    $('#again').focus({preventScroll:true});
  }

  function showChoices() {
    choosing = false;
    $('#newLevel').textContent = run.level;
    $('#cards').replaceChildren();
    run.options.forEach((o,i) => {
      const card = document.createElement('button');
      card.className = 'card';
      card.dataset.choice = i;
      card.dataset.rank = o.rank;
      card.dataset.id = o.id;
      const level = o.ultimate?UPGRADES[o.id].name:o.treat ? (o.level?'强化 ×'+(o.level+1):'能力') : o.level ? 'Lv.' + o.level + ' → ' + (o.level + 1) : 'Lv.1';
      const pair=!o.level && Object.values(PAIRS).find(pair=>pair.ids.includes(o.id) && pair.ids.some(id=>run.items[id]));
      const hint=pair?'连携 · '+pair.tip:o.preview;
      if (o.ultimate) card.classList.add('ultimate');
      card.dataset.kind=o.treat?'supply':'weapon';
      card.innerHTML = '<span class="shortcut" aria-hidden="true">' + (i+1) + '</span>' +
        '<span class="rank"><b>'+o.rank+'</b> '+(o.ultimate?'终极':QUALITY[o.rank].name)+'</span>' +
        '<span class="card-gem"><img alt=""></span><span class="card-body"><strong class="card-name">' +
        o.name + '</strong><span class="card-level">' + level + ' · ' + o.tag + '</span><span class="card-desc">' +
        o.detail + '</span>' + (o.bonus?'<span class="card-bonus">'+o.bonus+'</span>':
        hint?'<span class="preview">'+hint+'</span>':'') + '</span>';
      card.querySelector('img').src = stampSrc(o.ultimate?'final-'+o.id:o.id);
      $('#cards').append(card);
    });
    const hasSSR = run.options.some(o=>o.rank==='SSR');
    $('#draft').classList.toggle('lucky',hasSSR);
    if (hasSSR) audioDesk.play('legend');
    $('#reroll').disabled = !run.rerolls;
    $('#reroll span').textContent = run.rerolls ? '免费换一组 · 1' : '本局已换过';
    $('#reroll').title = run.rerolls ? '本局可免费换一组 (R)' : '每局限用一次';
    const notes = [];
    if (run.draftFloor) notes.push('精英奖励 · '+run.draftFloor+' 张 SR 及以上保底');
    if (run.guaranteed) notes.push('SSR 保底');
    const strategy=run.options.some(card=>card.ultimate)?'终极形态只能选一把，也可等下次升级':
      run.equipped.length===SLOTS?'武器已满 · 强化现有武器或选补给':'已装备 '+run.equipped.length+' / 4 · 每把最高 5 级';
    $('#draftNote').textContent = notes.join('  ') || (run.level===MAX_LEVEL?'最后一次升级':strategy);
  }

  function reroll() {
    if (scene==='level' && !choosing && run.reroll()) showChoices();
  }

  function choose(i) {
    if (scene !== 'level' || choosing || !run.options[i]) return;
    choosing = true;
    $('#cards').children[i].classList.add('chosen');
    audioDesk.play('tap');
    setTimeout(() => {
      if (scene !== 'level' || !run.upgrade(i)) return;
      view('playing');
      render();
      if (document.hidden) pause();
      else schedule();
    },motionQuery.matches?0:112);
  }

  function updateHud() {
    const p = run.player;
    const t = run.boss ? Math.floor(run.time - ROUND) : Math.ceil(ROUND - run.time);
    if (hud.time !== t || hud.wave !== run.wave) {
      $('#timer').textContent = formatTime(t);
      $('#wave').textContent = run.boss ? '首领战' : '第 ' + (run.wave + 1) + ' / 3 波';
      if (!run.boss) $('#routeFill').style.transform='scaleX('+Math.min(1,run.time/ROUND)+')';
      if (hud.wave!==run.wave) boundsDirty=true;
      hud.time = t; hud.wave = run.wave;
    }
    if (hud.php !== p.hp || hud.maxHp !== p.maxHp) {
      hud.php = p.hp; hud.maxHp = p.maxHp;
      $('#hearts').setAttribute('aria-valuenow',p.hp);
      $('#hearts').setAttribute('aria-valuemax',p.maxHp);
      $('.life').title = '生命 ' + p.hp + ' / ' + p.maxHp;
      $$('.heart').forEach((heart,i) => {
        heart.style.setProperty('--empty',clamp(i + 1 - p.hp / p.maxHp * 5,0,1)*100+'%');
      });
    }
    if (hud.kills !== run.kills) {
      $('#killCount').textContent = run.kills;
      if(String(hud.kills).length!==String(run.kills).length)boundsDirty=true;
      hud.kills = run.kills;
    }
    const energy=run.rushing?Math.ceil((run.rushUntil-run.ticks)/3):Math.floor(run.energy);
    if (hud.energy!==energy || hud.rushing!==run.rushing) {
      const meter=$('#rush');
      meter.classList.toggle('active',run.rushing);
      meter.setAttribute('aria-valuenow',energy);
      meter.querySelector('i').style.transform='scaleX('+energy/100+')';
      meter.querySelector('b').textContent=run.rushing?Math.ceil(energy/20)+'s':'暴走';
      hud.energy=energy;
      hud.rushing=run.rushing;
    }
    if (hud.xp !== run.xp || hud.level !== run.level) {
      $('#level').textContent = run.level;
      const goal = run.goal || 1, current = run.goal ? Math.min(run.xp,goal):goal;
      $('#xp').style.transform = 'scaleX(' + (current/goal) + ')';
      $('#xpCount').textContent = run.goal ? current + ' / ' + goal : 'MAX';
      $('.xp-track').setAttribute('aria-valuenow',current);
      $('.xp-track').setAttribute('aria-valuemax',goal);
      hud.xp = run.xp; hud.level = run.level;
    }
    for (let i=0;i<SLOTS;i++) {
      const key = run.equipped[i], value = run.items[key] || 0;
      const ultimate=key===run.ultimate, display=ultimate?'★':value;
      if (hud['slot'+i] === display) continue;
      const slot = $('#slots').children[i];
      slot.classList.toggle('ultimate',ultimate);
      slot.classList.toggle('off', !value);
      slot.classList.toggle('maxed', value===5);
      slot.firstElementChild.hidden=!value;
      if (key) slot.firstElementChild.src=stampSrc(ultimate?'final-'+key:key);
      slot.querySelector('b').textContent = display || '';
      slot.classList.toggle('legend', !!run.legends[key]);
      slot.title = ultimate?FINALS[key].name:value ? UPGRADES[key].name + ' Lv.' + value +
        (run.legends[key]?' · '+UPGRADES[key].special:'') : '空武器槽';
      slot.firstElementChild.alt = slot.title;
      hud['slot'+i] = display;
    }
    const enemy = run.elite || run.boss;
    if (hud.enemy !== enemy) {
      boundsDirty=true;
      hud.enemy=enemy; hud.bhp=null; hud.bounty='';
      route.hidden=!!enemy;
      $('#bossHud').hidden=!enemy;
      if (enemy) {
        $('#enemyName').textContent=enemy.name;
        $('#enemyFace').src=stampSrc(enemy.elite?'elite-'+enemy.kind:'crown');
        $('.boss-track').setAttribute('aria-valuemax',enemy.maxHp);
      } else {
        const marks=$$('#milestones span');
        run.eliteResults.forEach((result,i)=>{ marks[i].className=result||''; });
      }
    }
    if (enemy) {
      const hp = Math.max(0,enemy.hp);
      if (hud.bhp !== hp) {
        $('#bossFill').style.transform = 'scaleX(' + hp / enemy.maxHp + ')';
        $('.boss-track').setAttribute('aria-valuenow',hp);
        hud.bhp = hp;
      }
      const bounty=enemy.elite ? (run.eliteTime>0 ? '速杀 '+Math.ceil(run.eliteTime)+'s' : '精英') :
        (enemy.armor>0?'护甲 ':'')+Math.ceil(100*hp/enemy.maxHp)+'%';
      if (hud.bounty!==bounty) $('#bounty').textContent=hud.bounty=bounty;
    }
    updateDash();
    updateBonuses();
    if (!$('#hint').hidden && (moved || run.time>6.5)) $('#hint').hidden = true;
    if (run.time >= noticeUntil && !$('#notice').hidden) {
      $('#notice').hidden = true;
      boundsDirty=true;
    }
    updateVisibility();
  }

  function updateBonuses() {
    if(run.time>=comboUntil&&!$('#combo').hidden){
      $('#combo').hidden=true;
      boundsDirty=true;
    }
    const pickup=run.time<hud.pickupEnd?hud.pickup:null;
    const icon=pickup?.type || (run.giant?'giant':'');
    const name=pickup?.label || PICKUPS[icon];
    if(hud.perk!==name) {
      $('#timed').hidden=!name;
      if(name){
        $('#timed img').src=stampSrc(icon);
        $('#timed b').textContent=name;
      }
      hud.perk=name;
      boundsDirty=true;
    }
    if(name) {
      const sec=icon==='giant'?Math.ceil((run.giantUntil-run.ticks)/HZ):0;
      if(hud.remaining!==sec)$('#timed strong').textContent=sec?sec+'s':'';
      hud.remaining=sec;
    }
  }

  function updateDash() {
    const wait=run.dashWait;
    if (wait===hud.dash) return;
    const tenth=Math.ceil(wait/(HZ/10));
    if (tenth!==hud.tenth) {
      $('#cooldown').textContent = wait ? (tenth/10).toFixed(1) : '';
      hud.tenth=tenth;
    }
    if (!wait || !hud.dash) {
      dashButton.setAttribute('aria-disabled',String(wait>0));
      dashButton.setAttribute('aria-label',wait?'冲刺冷却中':'冲刺');
    }
    dashButton.style.setProperty('--charge',(1-wait/run.dashTicks)*360+'deg');
    hud.dash=wait;
  }

  // Hide only the HUD element covering the hero. Read layout on changes, not every frame.
  function updateVisibility() {
    if (boundsDirty) {
      const outer=main.getBoundingClientRect(), sx=run.w/outer.width, sy=run.h/outer.height;
      fadeBoxes=$$('.life,.clock,#rush,#tools,#slots,#dash,#bossHud,#route,.experience,#notice,#combo,#timed').map(el=>{
        const box=el.getBoundingClientRect();
        return {el,l:(box.left-outer.left)*sx-36,r:(box.right-outer.left)*sx+36,
          t:(box.top-outer.top)*sy-32,b:(box.bottom-outer.top)*sy+47,near:el.classList.contains('near')};
      });
      boundsDirty=false;
    }
    const {x,y}=run.player;
    for (const box of fadeBoxes) {
      const near = x>box.l && x<box.r && y>box.t && y<box.b;
      if (near!==box.near) box.el.classList.toggle('near',box.near=near);
    }
  }

  function doDash() {
    if (scene!=='playing') return;
    readInput();
    if (run.dash(input)) updateDash();
  }

  function render() {
    painter.draw(run);
    updateHud();
  }
  function readInput() {
    const key = (a,b) => +(down.has(a) || down.has(b));
    input.x = key('KeyD','ArrowRight') - key('KeyA','ArrowLeft') + stick.dx;
    input.y = key('KeyS','ArrowDown') - key('KeyW','ArrowUp') + stick.dy;
    if (input.x || input.y) moved=true;
  }

  function loop(now) {
    if (!run || (scene !== 'playing' && scene !== 'ending')) return;
    const elapsed = Math.min(Math.max(0,now-lastFrame),167);
    lastFrame = now;
    remainder += elapsed/1000 * (run.slow>0 && scene==='playing' && !motionQuery.matches ? 0.38 : 1);
    readInput();
    let changed = false;
    while (remainder >= DT) {
      changed = true;
      remainder -= DT;
      painter.tick();
      if (scene === 'ending') continue;
      run.step(input);
      if (run.status === 'level') {
        render();
        view('level');
        return;
      }
      if (run.status === 'lost' || run.status === 'won') {
        view('ending');
        endStarted = now;
        audioDesk.play(run.status);
      }
    }
    if (changed) render();
    if (scene === 'ending' && now-endStarted >= (motionQuery.matches ? 100 : 650)) {
      view(run.status);
      return;
    }
    frameId = requestAnimationFrame(loop);
  }

  function resize() {
    const w = main.clientWidth, h = main.clientHeight;
    if (!w || !h) return;
    releasePad();
    firstInput=null;
    painter.resize(w,h);
    boundsDirty=true;
    if (run) { run.resize(w/h); render(); }
  }

  function toggleSound() {
    if (soundButton.hidden) return;
    audioDesk.toggle();
    soundLabel(audioDesk.enabled ? '关闭声音' : '开启声音');
    soundButton.querySelector('i').innerHTML = icon(audioDesk.enabled ? 'sound':'muted');
  }
  function message(text) {
    clearTimeout(messageTimer);
    $('#message').textContent = text;
    $('#message').hidden = true;
    void $('#message').offsetWidth;
    $('#message').hidden = false;
    messageTimer = setTimeout(() => { $('#message').hidden = true; },2200);
  }
  async function fullScreen() {
    if (!document.fullscreenEnabled) return;
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch { message('当前窗口无法切换全屏'); }
  }
  document.addEventListener('fullscreenchange', () => {
    const on = !!document.fullscreenElement;
    fullButton.querySelector('i').innerHTML = icon(on?'exit':'full');
    fullButton.title = (on?'退出全屏':'全屏')+' (F)';
    fullButton.setAttribute('aria-label',on?'退出全屏':'全屏');
    resize();
  });

  dashButton.addEventListener('pointerdown',event => {
    if (event.button!==0 || scene!=='playing') return;
    event.preventDefault();
    audioDesk.unlock();
    doDash();
  });
  dashButton.addEventListener('contextmenu',event=>event.preventDefault());
  // Browsers may omit the synthesized click for a second finger, or the
  // first tap after a drag. Dispatch a tap on release, never on slide-off.
  // A thumb that originally pressed the field cannot select a card by lifting.
  const taps=new Map();
  let lastTap=null;
  main.addEventListener('pointerdown',event=>{
    if(event.pointerType!=='touch' || event.button!==0)return;
    const button=event.target.closest('button');
    if(!button || button===dashButton || button.disabled)return;
    if(!button.matches('.card,#reroll,[data-go=pause]'))return;
    taps.set(event.pointerId,button);
  });
  window.addEventListener('pointercancel',event=>taps.delete(event.pointerId),true);
  window.addEventListener('pointerup',event=>{
    const button=taps.get(event.pointerId);
    if(!button)return;
    taps.delete(event.pointerId);
    if(!button.contains(document.elementFromPoint(event.clientX,event.clientY)))return;
    lastTap={button,time:performance.now()};
    button.click();
  },true);
  const actions = { play:start, same:()=>start(run.seed), reroll, guide:()=>view('guide'), home:()=>view('menu'), pause, resume, full:fullScreen, sound:toggleSound };
  main.addEventListener('click',event => {
    const button = event.target.closest('button');
    if (!button || button.closest('[hidden]')) return;
    if(event.detail && lastTap?.button===button && performance.now()-lastTap.time<520)return;
    if (button===dashButton) {
      if (event.detail===0) doDash();
      return;
    }
    const action = button.dataset.go;
    if (action !== 'sound') audioDesk.unlock();
    if (button.dataset.choice !== undefined) { choose(Number(button.dataset.choice)); return; }
    if (button.dataset.mode && scene==='menu') {
      difficulty=button.dataset.mode;
      for (const item of $$('[data-mode]')) item.setAttribute('aria-pressed',String(item===button));
      message(MODES[difficulty].summary);
      audioDesk.play('tap');
      return;
    }
    if (button.dataset.tip) { audioDesk.play('tap'); setTip(button.dataset.tip); return; }
    if (!actions[action]) return;
    if (action !== 'sound') audioDesk.play('tap');
    actions[action]();
    if (button.closest('#tools') && event.detail) button.blur();
  });

  function point(event) {
    const x = event.clientX-stick.x, y = event.clientY-stick.y, len = Math.hypot(x,y);
    const gain = clamp((len-4)/37,0,1) / Math.max(1,len);
    stick.dx = x*gain; stick.dy = y*gain;
    knob.style.transform='translate('+stick.dx*31+'px,'+stick.dy*31+'px)';
  }
  field.addEventListener('pointerdown',event => {
    if (scene !== 'playing' || stick.id !== null || event.button !== 0) return;
    event.preventDefault();
    audioDesk.unlock();
    stick.id = event.pointerId;
    field.setPointerCapture(stick.id);
    stick.x = event.clientX; stick.y = event.clientY;
    pad.style.left = stick.x + 'px'; pad.style.top = stick.y + 'px'; pad.hidden = false;
    point(event);
  });
  field.addEventListener('pointermove',event => { if (event.pointerId === stick.id) point(event); });
  for (const key of ['pointerup','pointercancel','lostpointercapture']) field.addEventListener(key,event => {
    if (event.pointerId === stick.id) releasePad();
  });
  field.addEventListener('contextmenu',event=>event.preventDefault());
  for(const key of ['pointerup','pointercancel'])window.addEventListener(key,event=>{
    if(firstInput?.id===event.pointerId)firstInput=null;
  },true);

  document.addEventListener('keydown',event => {
    if (event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
    const code = event.code;
    if (scene === 'playing' && MOVEMENT.includes(code)) {
      event.preventDefault();
      down.add(code);
      return;
    }
    if (code==='Space' && scene==='playing') {
      event.preventDefault();
      if (!event.repeat) doDash();
      return;
    }
    if (event.repeat) return;
    if (code === 'KeyM') { toggleSound(); return; }
    if (code === 'KeyF') { fullScreen(); return; }
    if (scene === 'level') {
      if (code==='KeyR') { event.preventDefault(); reroll(); return; }
      const digit = code.match(/^(?:Digit|Numpad)([123])$/);
      if (digit) { event.preventDefault(); choose(Number(digit[1])-1); return; }
      if (code.startsWith('Arrow')) {
        event.preventDefault();
        const cards = $$('.card');
        const start = cards.indexOf(document.activeElement);
        const step = ['ArrowLeft','ArrowUp'].includes(code) ? -1 : 1;
        cards[start===-1 ? 0 : (start+step+3)%3].focus();
      }
      return;
    }
    if (code === 'Escape' || code === 'KeyP') {
      event.preventDefault();
      if (scene === 'playing') pause();
      else if (scene === 'paused') resume();
      else if (scene === 'guide') view('menu');
    } else if (code === 'Enter' && scene === 'menu' && !(document.activeElement instanceof HTMLButtonElement)) {
      event.preventDefault();
      audioDesk.unlock();
      start();
    }
  });
  document.addEventListener('keyup',event => down.delete(event.code));
  function deactivate() {
    taps.clear();
    clearInput();
    if (scene === 'playing') pause();
  }
  window.addEventListener('blur',deactivate);
  document.addEventListener('visibilitychange',() => {
    if (document.hidden) deactivate();
    audioDesk.mix();
  });
  window.addEventListener('resize',resize);
  prepare();
});
