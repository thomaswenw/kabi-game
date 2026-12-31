// Exercise a self-contained file on desktop and touch. Playwright is test-only.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {mkdirSync}=require('node:fs');
const channel=process.env.BROWSER || 'chrome';
const gameFile=process.env.GAME || '糯米大作战.html';
const dir=resolve('.work','browser-'+channel);
mkdirSync(dir,{recursive:true});

async function check(browser,mobile) {
  const label=mobile?'phone':'desktop';
  const context=await browser.newContext({
    offline:channel!=='webkit',viewport:mobile?{width:390,height:844}:{width:1366,height:768},
    hasTouch:mobile,isMobile:mobile,deviceScaleFactor:mobile?2:1,
    reducedMotion:'reduce'
  });
  const p=await context.newPage();
  // The game takes the run's random seed from the wall clock. Fix that value,
  // while leaving performance.now, UI timers and the audio clock intact.
  await p.clock.setFixedTime(new Date(55));
  p.setDefaultTimeout(5500);
  const errors=[];
  p.on('pageerror',e=>errors.push(String(e.stack)));
  p.on('request',r=>{ if (!/^(file|data|blob):/.test(r.url())) errors.push(r.url().slice(0,140)); });
  p.on('console',m=>{ if(m.type()==='error') errors.push(m.text().slice(0,180)); });
  // Advance the real game loop in controlled frame intervals, without editing
  // game code, skipping collision steps, or writing to any game state.
  await p.addInitScript(() => {
    const raf=window.requestAnimationFrame.bind(window), cancel=window.cancelAnimationFrame.bind(window);
    const frames=new Map();
    let now=0, ticket=0, dispatching=false;
    window.requestAnimationFrame=cb=>{
      if (cb.name!=='loop') return raf(cb);
      if (!dispatching) now=performance.now();
      frames.set(--ticket,cb);
      return ticket;
    };
    window.cancelAnimationFrame=id=>id<0?frames.delete(id):cancel(id);
    window.advance=(count,until='')=>{
      dispatching=true;
      for (let i=0;i<count;i++) {
        if (!frames.size || document.querySelector('#game').dataset.scene===until) break;
        const pending=[...frames.values()];
        frames.clear(); now+=1000/6;
        for(const cb of pending)cb(now);
      }
      dispatching=false;
      return document.querySelector('#game').dataset.scene;
    };
    window.heard=[];
    if (!window.AudioBufferSourceNode) return;
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      if(window.heard.length<40) window.heard.push({duration:this.buffer.duration,loop:this.loop,offset:args[1]});
      return start.apply(this,args);
    };
  });
  const shot=async name=>{
    await p.evaluate(()=>Promise.all([...document.images].filter(im=>im.currentSrc || im.src).map(im=>im.decode().catch(()=>{}))));
    await p.screenshot({path:resolve(dir,label+'-'+name+'.png'),scale:'css'});
  };
  const click=async sel=>mobile?p.locator(sel).tap():p.locator(sel).click();
  const state=()=>p.locator('#game').getAttribute('data-scene');
  const deal=()=>p.locator('.card').evaluateAll(cards=>cards.map(card=>[card.dataset.id,card.dataset.rank]));
  const advance=(n,s)=>p.evaluate(([n,s])=>window.advance(n,s),[n,s]);
  const waitScene=async scene=>p.waitForSelector('#game[data-scene="'+scene+'"]');
  const layout=async id=>{
    const bad=await p.evaluate(()=>{
      const rows=[];
      for (const el of document.querySelectorAll('button,.panel,.life,.clock,#rush,#slots,.experience,#cards,#logo,#tools')) {
        const r=el.getBoundingClientRect();
        if (!r.width||!r.height) continue;
        if (r.left< -1 || r.right>innerWidth+1 || r.top< -1 || r.bottom>innerHeight+1) rows.push([el.id || el.className,JSON.stringify(r)]);
        if (el.matches('button') && !el.closest('[inert]')) {
          const found=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
          if(!el.contains(found)) rows.push([el.id || el.textContent, 'blocked by '+found?.id]);
        }
      }
      const slots=document.querySelector('#slots').getBoundingClientRect();
      const experience=document.querySelector('.experience').getBoundingClientRect();
      if (slots.width && slots.right>=experience.left) rows.push(['slots','overlap']);
      return rows;
    });
    assert.deepEqual(bad,[],label+' / '+id+': '+JSON.stringify(bad));
  };
  try{
    // Playwright WebKit on Windows also blocks file: navigation when offline.
    // Reject all HTTP(S) from the outset, then enter offline mode after loading the local file.
    if (channel==='webkit') await context.route(/^https?:/,route=>route.abort());
    await p.goto(pathToFileURL(resolve(gameFile)).href);
    if (channel==='webkit') await context.setOffline(true);
    await waitScene('menu');
    await layout('menu');await shot('home');
    assert.equal(await p.locator('#boot').count(),0);
    const audio=await p.locator('[data-go=sound]').isVisible();
    if (audio) {
      await click('[data-go=sound]');
      assert.equal(await p.locator('[data-go=sound]').getAttribute('aria-label'),'开启声音');
      await click('[data-go=sound]');
    }
    assert.deepEqual(await p.locator('[data-mode]').allTextContents(),['普通','噩梦']);
    assert.equal(await p.locator('[data-mode][aria-pressed=true]').getAttribute('data-mode'),'normal');
    for(const mode of ['nightmare','normal']){
      await click('[data-mode='+mode+']');
      assert.equal(await p.locator('[data-mode][aria-pressed=true]').getAttribute('data-mode'),mode);
    }
    await click('[data-go=guide]');
    await waitScene('guide');await layout('guide');await shot('guide');
    assert.equal(await p.locator('[data-variant]').count(),0);
    for (const topic of ['weapons','pairs','danger','luck','basics']) {
      await click('[data-tip='+topic+']');
      assert.ok(await p.locator('[data-info='+topic+']').isVisible());
      await layout(topic);
      if (['weapons','danger'].includes(topic)) assert.equal(await p.locator('[data-info='+topic+'] li').count(),8);
      if (topic==='pairs') assert.equal(await p.locator('.pair-icons').count(),7);
      if (topic!=='basics')await shot(topic);
    }
    if (!mobile) await p.keyboard.press('Escape');
    else await click('.close');
    await waitScene('menu');
    if(mobile)await click('.start');
    else await p.keyboard.press('Enter');
    await waitScene('playing');
    assert.equal(await p.locator('#timer').innerText(),'03:00');
    assert.equal(await p.locator('#hearts').getAttribute('aria-valuenow'),'100');
    assert.equal(await p.locator('.slot.off').count(),3);
    await advance(5);await layout('playing');await shot('start');
    assert.ok(await p.locator('#rush i').evaluate(element=>element.offsetWidth===element.parentElement.clientWidth));
    if (audio) await p.waitForFunction(()=>window.heard.some(s=>s.loop && s.duration>47));
    await advance(7);
    if (mobile && channel!=='webkit') {
      const session=await context.newCDPSession(p);
      const touch=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
      const box=await p.locator('#dash').boundingBox();
      const left={x:139,y:540,id:1}, right={x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2),id:2};
      await touch('touchStart',{x:82,y:575,id:1});
      await touch('touchMove',left);
      await advance(3);
      assert.ok(await p.locator('#pad').isVisible());
      await touch('touchStart',left,right);
      await advance(1);
      assert.ok(await p.locator('#pad').isVisible(),'Dash must not end steering');
      assert.equal(await p.locator('#dash').getAttribute('aria-disabled'),'true');
      assert.ok(Number(await p.locator('#cooldown').innerText())>2.7);
      await shot('drag');
      await touch('touchMove',{x:80,y:470,id:1},right);
      await advance(3);
      assert.ok(await p.locator('#pad').isVisible());
      await touch('touchEnd');
      await session.detach();
    } else {
      await p.mouse.move(120,530);await p.mouse.down();await p.mouse.move(180,530);
      await advance(3);assert.ok(await p.locator('#pad').isVisible());
      if (mobile) await click('#dash'); else await p.keyboard.press('Space');
      await advance(1);await shot('drag');
      await p.mouse.up();await p.keyboard.down('w');await advance(3);await p.keyboard.up('w');
    }
    assert.equal(await p.locator('#dash').getAttribute('aria-disabled'),'true');
    const cd=await p.locator('#cooldown').innerText();
    await p.keyboard.press('Space');
    assert.equal(await p.locator('#cooldown').innerText(),cd);
    assert.equal(await p.locator('#pad').isVisible(),false);
    await click('[data-go=pause]');await waitScene('paused');await layout('paused');await shot('pause');
    const when=await p.locator('#timer').textContent();
    await advance(100);assert.equal(await p.locator('#timer').textContent(),when);
    await click('#again');await waitScene('playing');
    assert.equal(await p.locator('#cooldown').innerText(),cd);
    await advance(16);
    assert.equal(await p.locator('#dash').getAttribute('aria-disabled'),'false');
    await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await waitScene('paused');await click('#restart');await waitScene('playing');
    assert.equal(await p.locator('#timer').innerText(),'03:00');
    assert.equal(await p.locator('#dash strong').textContent(),'冲刺');
    assert.equal(await p.locator('#dash').getAttribute('aria-label'),'冲刺');

    if(mobile && channel!=='webkit'){
      const session=await context.newCDPSession(p);
      const touch=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
      const left={x:137,y:580,id:1};
      const rightPoint=async selector=>{
        const box=await p.locator(selector).boundingBox();
        return {x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2),id:2};
      };
      const rightTap=async(selector,held)=>{
        const right=await rightPoint(selector);
        if(held)await touch('touchStart',left,right);
        else await touch('touchStart',right);
        await touch('touchEnd',right);
      };
      for(const lift of [false,true]){
        await touch('touchStart',{x:88,y:572,id:1});
        await touch('touchMove',left);
        await advance(200);
        assert.equal(await state(),'level');
        assert.equal(await p.locator('#pad').isVisible(),false);
        if(lift){
          const box=await p.locator('.card:first-child').boundingBox();
          const overCard={x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2),id:1};
          await touch('touchMove',overCard);
          await touch('touchEnd',overCard);
        }else{
          const outside={x:25,y:45,id:2};
          await touch('touchStart',left,await rightPoint('.card:first-child'));
          await touch('touchMove',left,outside);
          await touch('touchEnd',outside);
          assert.equal(await p.locator('.card.chosen').count(),0);
          const cards=await p.locator('#cards').textContent();
          await rightTap('#reroll',true);
          assert.ok(await p.locator('#reroll').isDisabled());
          assert.notEqual(await p.locator('#cards').textContent(),cards);
        }
        assert.equal(await state(),'level');
        await rightTap('.card:nth-child(2)',!lift);
        await waitScene('playing');
        await advance(1);
        assert.equal(await p.locator('#level').textContent(),'2');
        assert.equal(await p.locator('#pad').isVisible(),!lift,'movement should follow the held thumb');
        if(!lift){
          const knob=p.locator('#pad span');
          const before=await knob.boundingBox();
          const moved={x:80,y:519,id:1};
          await touch('touchMove',moved);
          await advance(2);await shot('held');
          const after=await knob.boundingBox();
          assert.ok(after.x<before.x && after.y<before.y);
          await touch('touchEnd',moved);
          assert.equal(await p.locator('#pad').isVisible(),false);
        }
        await rightTap('[data-go=pause]',false);await waitScene('paused');
        await click('#restart');await waitScene('playing');
        assert.equal(await p.locator('#pad').isVisible(),false);
      }
      await touch('touchStart',left);
      await touch('touchCancel');
      assert.equal(await p.locator('#pad').isVisible(),false);
      await touch('touchStart',await rightPoint('[data-go=pause]'));
      await touch('touchCancel');
      assert.equal(await state(),'playing');
      await session.detach();
    }
    await advance(300);
    assert.equal(await state(),'level');
    assert.equal(await p.locator('.card').count(),3);
    const firstDeal=await deal();
    assert.equal(new Set(firstDeal.map(card=>card[0])).size,3);
    assert.equal(firstDeal[0][1],'SSR');
    assert.equal(await p.locator('.card[data-kind=weapon]').count(),3);
    assert.ok(await p.locator('.preview').count()>0);
    await shot('draft');await layout('level');
    const time=await p.locator('#timer').textContent();
    await advance(100);assert.equal(await p.locator('#timer').textContent(),time);
    if (mobile) {
      await p.setViewportSize({width:844,height:390});
      await layout('landscape draft');await shot('side-draft');
      await click('.card:nth-child(2)');
      await waitScene('playing');await advance(3);await shot('side');
      await p.setViewportSize({width:390,height:844});
      await advance(2);await shot('rotated');
    } else {
      await p.keyboard.press('ArrowRight');
      assert.equal(await p.evaluate(()=>document.activeElement.dataset.choice),'0');
      await p.keyboard.press('1');
    }
    await waitScene('playing');
    assert.equal(await p.locator('.slot.off').count(),2);
    if (!mobile) assert.equal(await p.locator('.slot.legend').count(),1);
    assert.equal(await p.locator('#level').textContent(),'2');
    const heard=await p.evaluate(()=>window.heard);
    if (audio) assert.ok(heard.some(s=>!s.loop && s.duration>14 && s.offset!==undefined));
    await advance(260);
    await waitScene('level');
    const firstCards=await p.locator('#cards').textContent();
    if(mobile)await click('#reroll');else await p.keyboard.press('r');
    assert.ok(await p.locator('#reroll').isDisabled());
    assert.notEqual(await p.locator('#cards').textContent(),firstCards);
    await shot('reroll');
    await click('.card:first-child');await waitScene('playing');
    await p.keyboard.press('p');await waitScene('paused');
    await click('#summary [data-go=home]');await waitScene('menu');
    await click('[data-mode=nightmare]');
    await shot('mode');
    await click('.start');await waitScene('playing');
    await advance(3);
    assert.equal(await p.locator('#dash strong').innerText(),'冲刺');
    assert.equal(await p.locator('#notice b').innerText(),'守住草原 3 分钟');
    await click('[data-go=pause]');await waitScene('paused');
    await click('#summary [data-go=home]');await waitScene('menu');
    await click('[data-mode=normal]');
    if (mobile) {
      for (const [width,height] of [[320,568],[360,740],[768,1024],[900,900],[1080,900],[1024,768],[844,390],[568,320]]) {
        await p.setViewportSize({width,height});
        await layout('home '+width);await shot('size'+width);
        await click('[data-go=guide]');await layout('guide '+width);
        await click('[data-tip=weapons]');await layout('weapons '+width);
        if(width===320||width===568)await shot('catalog'+width);
        await click('[data-tip=pairs]');await layout('pairs '+width);
        if(width===320||width===568)await shot('pairs'+width);
        await click('[data-tip=danger]');await layout('challenge '+width);
        await click('.close');
        await click('.start');await waitScene('playing');await advance(2);
        await layout('battle '+width);
        await advance(200);
        await layout('cards '+width);
        await click('.card:first-child');await waitScene('playing');
        await click('[data-go=pause]');await waitScene('paused');await layout('pause '+width);
        await click('#summary [data-go=home]');await waitScene('menu');
      }
    } else {
      await p.locator('.start').press('Enter');await waitScene('playing');
      let stopped=false;
      for(let i=0;i<34;i++) {
        const scene=await advance(380);
        if(scene==='level'){
          const n=Number(await p.locator('#newLevel').textContent());
          if (n===2) assert.deepEqual(await deal(),firstDeal);
          await p.keyboard.press('1');await waitScene('playing');
          await advance(5);
          if([4,7,11,12].includes(n))await shot('wave'+n);
        }else if(scene==='lost'){
          await layout('failed');await shot('lost');
          stopped=true;break;
        } else if(scene==='won'||scene==='paused') throw Error('Unexpected scene '+scene);
      }
      assert.ok(stopped,'Stationary run should reach the defeat screen');
      assert.equal(await p.locator('.damage-row').count(),4);
      for (const [width,height] of [[320,568],[568,320],[1366,768]]) {
        await p.setViewportSize({width,height});
        await layout('result '+width);await shot('result'+width);
      }
      await p.clock.setFixedTime(new Date(115));
      await click('#same');await waitScene('playing');
      assert.equal(await p.locator('#killCount').textContent(),'0');
      assert.equal(await p.locator('#level').textContent(),'1');
      assert.equal(await p.locator('#hearts').getAttribute('aria-valuenow'),'100');
      for(const selector of ['#combo','#timed','#bossHud','#pad']){
        assert.equal(await p.locator(selector).isVisible(),false);
      }
      assert.equal(await advance(300),'level');
      assert.deepEqual(await deal(),firstDeal);
      assert.ok(await p.locator('#reroll').isEnabled());
    }
    assert.deepEqual(errors,[]);
    console.log(label,'offline, layout, catalog, controls, pause, SSR, reroll OK. Audio available:',audio);
  } finally {
    if(errors.length) console.log('errors',errors);
    await context.close();
  }
}

(async()=>{
  const browser=channel==='webkit'?await webkit.launch():await chromium.launch({channel,headless:true});
  try {await check(browser,true); await check(browser,false);}
  finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
