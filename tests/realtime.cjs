// Optional wall-clock test of the actual file:// build. Only public controls are used.
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { mkdirSync, writeFileSync } = require('node:fs');
const assert = require('node:assert/strict');

(async () => {
  const dir = resolve('.work', process.argv[2] || 'realtime');
  mkdirSync(dir,{recursive:true});
  const browser = await chromium.launch({channel:process.env.BROWSER || 'chrome',headless:true});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:720},offline:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',req=>{ if (/^https?:/.test(req.url())) errors.push('Network request '+req.url()); });
    await page.clock.setFixedTime(new Date(Number(process.env.SEED)||16));
    await page.goto(pathToFileURL(resolve(process.env.GAME||'糯米大作战.html')).href);
    const shot=name=>page.screenshot({path:resolve(dir,name+'.png')});
    const mode=process.env.MODE || 'normal';
    await page.locator('[data-mode='+mode+']').click();
    await page.locator('.start').click();
    const start=Date.now();
    await page.evaluate(() => {
      const find=s=>document.querySelector(s);
      const report = window.report = {steps:0, time:0, levels:[], frames:0, slow:0, seconds:0, rushes:0, notices:[]};
      const layout = [
        ['KeyD',1450],['KeyW',825],['KeyA',2900],['KeyS',1650],['KeyD',2900],['KeyW',1650]
      ];
      let clock=performance.now(),key='',remaining=0,index=0,lastChoice=0;
      let nextDash=9200;
      let rushing=false;
      report.dashes=0;
      report.encounters=[];
      function tick(now) {
        const scene=find('#game').dataset.scene;
        const dt=now-clock;
        clock=now;
        if (scene==='playing') {
          report.frames++;
          const active=find('#rush').classList.contains('active');
          if (active && !rushing) report.rushes++;
          rushing=active;
          const title=find('#notice b').textContent;
          if (!find('#notice').hidden && title!==report.notices.at(-1)) report.notices.push(title);
          report.time+=dt;
          if (dt>40) report.slow++;
          remaining-=dt;
          if(!find('#bossHud').hidden){
            const name=find('#enemyName').textContent;
            if(!report.encounters.includes(name)) report.encounters.push(name);
          }
          if (report.time>nextDash && remaining>760 && find('#dash').getAttribute('aria-disabled')==='false'){
            document.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}));
            document.dispatchEvent(new KeyboardEvent('keyup',{code:'Space'}));
            nextDash=report.time+5180;
            remaining-=552;
            report.dashes++;
          }
          if (remaining<=0) {
            if (key) document.dispatchEvent(new KeyboardEvent('keyup',{code:key}));
            const row=layout[index++];
            key=row[0];
            remaining+=row[1];
            if (index===layout.length) index=2;
            document.dispatchEvent(new KeyboardEvent('keydown',{code:key}));
            report.steps++;
          }
        } else if (scene==='level' && now-lastChoice>1000) {
          lastChoice=now;
          const hp=Number(find('#hearts').getAttribute('aria-valuenow'));
          const cards=[...find('#cards').children];
          const weapons=cards.filter(card=>card.dataset.kind==='weapon');
          const pick=(hp<48&&cards.find(c=>c.dataset.id==='milk')) ||
            weapons.find(card=>card.classList.contains('ultimate')) ||
            weapons.find(card=>card.dataset.rank==='SSR') ||
            weapons.find(card=>card.querySelector('.card-level').textContent.includes('新武器')) ||
            weapons.find(card=>card.dataset.rank==='SR') || weapons[0] || cards[0];
          report.levels.push({time:find('#timer').textContent,hp,id:pick.dataset.id,rank:pick.dataset.rank,ultimate:pick.classList.contains('ultimate')});
          setTimeout(()=>pick.click(),510);
        }
        if (scene==='playing'||scene==='level'||scene==='ending') requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
    let end='',prev='',i=0;
    const seen=new Set();
    while (Date.now()-start < 310000) {
      await page.waitForTimeout(270);
      const info = await page.evaluate(()=>({
        scene:document.querySelector('#game').dataset.scene,
        time:document.querySelector('#timer').textContent, wave:document.querySelector('#wave').textContent,
        level:document.querySelector('#level').textContent,hp:document.querySelector('#hearts').getAttribute('aria-valuenow'),
        kills:document.querySelector('#killCount').textContent,
        frames:window.report.frames,slow:window.report.slow,ultimate:!!document.querySelector('.card.ultimate'),rush:!!document.querySelector('#rush.active')
      }));
      if (info.wave!==prev) {console.log(Math.round((Date.now()-start)/1000),info);prev=info.wave;}
      if(info.scene==='level' && info.ultimate && !seen.has('ultimate')) {seen.add('ultimate');await shot('ultimate');}
      if(info.scene==='playing' && info.rush && !seen.has(info.wave+'rush')) {seen.add(info.wave+'rush');await shot('rush-'+info.wave.replace(/[^0-9首领战]/g,''));}
      const name=info.scene==='level'?'level-'+info.level:info.wave.replace(/[^0-9首领战]/g,'')+'-'+info.time.replace(':','');
      if (!seen.has(name) && (['02:56','02:35','02:31','02:14','01:40','01:35','01:13','00:39','00:38','00:34','00:19','00:14','00:05'].includes(info.time)
        || (info.scene==='level' && ['2','5','8','12'].includes(info.level)) || (info.wave==='首领战' && i++%9===0))) {
        seen.add(name);
        await shot(name);
      }
      if (['won','lost','paused'].includes(info.scene)) {
        end=info.scene;
        await page.waitForTimeout(550);
        await shot(end);
        break;
      }
    }
    const report=await page.evaluate(()=>window.report);
    report.seconds=(Date.now()-start)/1000;
    report.fps=Math.round(report.frames*1000/report.time);
    report.errors=errors;
    report.end=end;
    writeFileSync(resolve(dir,'report.json'),JSON.stringify(report,null,2));
    console.log(report);
    assert.deepEqual(errors,[]);
    assert.ok(['won','lost'].includes(end));
    if (end==='won') {
      assert.deepEqual(report.encounters,['巨型葡萄冻','闪电柠檬','夹心蟹将军','布丁国王']);
      assert.ok(report.dashes>0);
      assert.ok(report.rushes>0);
      assert.equal(report.levels.filter(card=>card.ultimate).length,1);
      const shares=await page.locator('.damage-row strong').allTextContents();
      assert.equal(shares.length,4);
      assert.equal(shares.reduce((s,x)=>s+parseInt(x),0),100);
    }
    await page.locator('#again').click();
    assert.equal(await page.locator('#level').textContent(),'1');
    assert.equal(await page.locator('#killCount').textContent(),'0');
    assert.equal(await page.locator('#hearts').getAttribute('aria-valuenow'),'100');
    await page.keyboard.press('Escape');
    await page.locator('#summary [data-go=home]').click();
    assert.equal(await page.locator('#game').getAttribute('data-scene'),'menu');
    console.log('Replay and return to menu OK.');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
