'use strict';

function makeBattleStamps() {
  stamp('shard',(ctx,{paint,grad,stroke})=>{
    paint('M0 -54L25 -4L0 49L-25 -4Z',grad(-51,48,'#fff','#9af6ff','#45a5ff'),'#296fc5',6);
    stroke('M0 -44L-9 -4L0 36 M-20 -4H15','#fff',5);
  });
  stamp('satellite',(ctx,{paint,grad,stroke,oval,gloss})=>{
    oval(0,0,35,34,grad(-35,36,'#fffbce','#d5abff','#916be3'),'#663574',5);
    oval(1,3,50,12,null,'#764385',13,-.42);
    oval(1,3,50,12,null,'#fff079',7,-.42);
    paint(starPath(32,-27,16,.5),'#fff693','#ae5430',3);
    gloss(-12,-19,1.15);
    stroke('M-25 10Q5 4 24 -8','#ff8db6',5);
  });
  stamp('storm',(ctx,{paint,grad,stroke,eye})=>{
    paint('M-31 20C-57 17 -59 -20 -31 -20C-22 -53 23 -50 28 -20C58 -23 61 18 33 20Z',
      grad(-40,22,'#fff','#c4c7ff','#9182e9'),'#594585',5);
    for (const side of [-1,1]) {
      eye(side*17,-4,5,7);
      stroke(`M${side*11} -12l${side*11} -6`,'#522e65',4);
    }
    paint('M-4 6H14L3 25H17L-13 54L-6 31H-19Z','#ffed52','#ad501b',4);
  });
  stamp('hive',(ctx,{oval,grad,stroke,gloss})=>{
    for (const side of [-1,1]) oval(side*31,-18,26,12,'#e3ffff','#588eae',4,side*-.83);
    for (const [index,radius] of [23,33,40,34,24].entries()) {
      const height=index*16-29;
      oval(0,height,radius,13,grad(height-13,height+13,'#fff584','#ffa419'),'#9a5025',4);
    }
    oval(0,16,12,14,'#6f3131','#fff3a0',4);
    stroke('M-1 -44Q1 -55 14 -51','#6d4935',6);
    gloss(-15,-21,.84);
  });
  stamp('volcano',(ctx,{paint,grad,oval,stroke})=>{
    paint('M-48 35Q-22 4 -20 -23H20Q23 6 48 35Q0 54 -48 35Z',
      grad(-24,44,'#ffae64','#db673f','#a94343'),'#7d3437',5);
    paint('M-20 -24Q0 -30 20 -24L28 6Q25 18 17 9L11 -3Q2 -14 -2 2L-6 17Q-10 26 -16 14L-15 1Q-27 11 -29 -2Z',
      grad(-25,21,'#fff6b4','#ff6670','#f52e63'),'#a9244d',3);
    oval(0,-24,21,7,'#ffed77','#9f3747',4);
    stroke('M-13 -38L-20 -48 M0 -37L2 -54 M15 -38L22 -45','#ffef75',6);
    put(ctx,'berry',24,24,41,.18);
  });
  stamp('chest',(c,{paint,grad,stroke,oval,gloss})=>{
    const edge='#813922';
    paint('M-47 -4L47 -4L44 31Q43 42 31 42H-31Q-42 42 -43 32Z',
      grad(-6,41,'#fb9141','#e85627','#c83b29'),edge,5);
    paint('M-47 -2V-15Q-47 -39 -25 -39H24Q47 -39 47 -15V-2Z',
      grad(-38,-2,'#ffe693','#ffb133','#f57816'),edge,5);
    stroke('M-42 -10V-18Q-42 -34 -26 -34H22','#fff3b8',4);
    for(const side of [-1,1]){
      c.save();c.scale(side,1);
      paint('M24 -38Q36 -39 38 -17L35 39H23L25 -14Q26 -31 15 -39Z','#ffdf57',edge,2.6);
      oval(30,31,2.5,2.5,edge);
      c.restore();
    }
    paint('M-46 -9H46Q53 -9 52 -3L51 4Q50 8 44 8H-45Q-52 8 -52 2V-4Q-52 -9 -46 -9Z',
      grad(-10,8,'#fff990','#ffbc21'),edge,3.7);
    paint(starPath(0,3,22,.7),grad(-20,17,'#fffbac','#ffce2a'),edge,3.6);
    oval(0,0,5,5,edge);
    stroke('M0 3V9',edge,5);gloss(-10,-9,.5);
  });
  stamp('bolt',(ctx,{paint,grad,stroke,oval})=>{
    stroke('M0 0L-22 50',INK,10);
    stroke('M0 0L-22 50','#ffc765',5);
    ctx.translate(1,-6);
    for (const color of ['#ff6b83','#ffa735','#70dccc','#a883fa']) {
      paint('M0 0Q-35 -14 -29 -42Q-3 -48 21 -32Z',grad(-42,0,'#fff4cf',color),INK,4);
      stroke('M-27 -39L0 0',INK,2);
      ctx.rotate(Math.PI/2);
    }
    oval(0,0,10,10,'#ffea61',INK,4);
  });
  stamp('laser',(ctx,{paint,stroke,grad,gloss})=>{
    ctx.rotate(-.62);
    for (const [index,color] of ['#ff4674','#ffc32e','#78e1b3','#51caff','#ac87ff'].entries()) {
      const offset=(index-2)*6;
      stroke(`M-1 ${offset}H55`,color,6.8);
    }
    paint('M-42 -24H-4V24H-42Q-57 4 -42 -24',grad(-24,24,'#ffdf95','#ff7383','#ce466e'),INK,5);
    paint('M-23 -30H-5Q5 -30 5 0T-5 30H-23Q-13 0 -23 -30',grad(-30,30,'#ffffd3','#ffd03d','#ef9135'),INK,4);
    paint(starPath(15,0,21,.42,4),'#fffef2','#f68b3a',3);
    gloss(-39,-15,.7);
  });
  stamp('ice',(ctx,{paint,grad,stroke,oval,eye,cheek,gloss})=>{
    paint('M-32 7L-5 49Q0 57 6 49L33 7Z',grad(6,52,'#ffe7ae','#efa74b'),INK,4);
    stroke('M-11 17L9 38M12 15L-8 37','#ce8135',3);
    paint('M-40 3Q-42 -20 -25 -25Q-24 -36 -9 -38Q4 -39 0 -51Q28 -48 26 -27Q42 -20 40 2Q53 21 32 20Q22 33 12 19Q0 29 -12 18Q-24 30 -32 18Q-52 19 -40 3Z',
      grad(-50,22,'#f5ffff','#88ecfe','#53b8eb'),'#425692',4.5);
    stroke('M-25 -25Q7 -17 24 -27','#539fcd',3.2);
    eye(-14,-3,4.3,6); eye(14,-3,4.3,6);
    cheek(-24,5,6); cheek(24,5,6);
    stroke('M-5 4Q0 10 5 4',INK,3);gloss(-23,-14);
    paint(starPath(31,-30,14,.5,6),'#fff','#6abaff',2);
  });
  stamp('bee',(ctx,{oval,grad,stroke,paint,eye,cheek,gloss})=>{
    for (const side of [-1,1]) {
      oval(-9+side*13,-25,15,24,grad(-47,-6,'#fff','#a8edff'),'#557b93',4,side*.55);
    }
    paint('M-39 2L-56 15L-33 22Z',INK,INK,4);
    oval(0,10,44,32,grad(-18,43,'#fff590','#ffcd32','#f19722'),INK,5);
    stroke('M-17 -15Q-33 11 -17 35M-1 -17Q-15 12 -1 37',INK,8);
    eye(12,7,4.6,7); eye(33,6,4.1,6.6);
    cheek(10,20,7); stroke('M18 16Q23 22 28 16',INK,3);
    stroke('M22 -16Q19 -32 32 -31',INK,3);
    oval(32,-31,5,5,'#ffa83b',INK,3);gloss(-33,-5,.64);
  });
  stamp('honey',(ctx,{paint,stroke,grad,oval,gloss})=>{
    paint('M-30 -30Q-57 3 -37 36Q-29 49 0 49T37 36Q57 3 30 -30Z',grad(-28,49,'#fff594','#ffbe35','#dd6817'),INK,5);
    paint('M-35 -34Q-50 -12 -39 -9Q-34 -7 -33 7Q-26 19 -19 7L-17 -8Q-13 -2 -4 -10Q10 -16 11 0Q18 13 24 1L27 -12Q45 2 37 -31Z',
      grad(-34,10,'#fff099','#ffad16'),'#aa531b',3.4);
    paint('M-35 -44Q-45 -40 -37 -29H37Q45 -40 35 -44Z','#ef9961',INK,5);
    stroke('M-25 -39H9','#ffdfa3',4);
    oval(1,23,22,16,'#fff1af','#ab5a23',3);
    paint(starPath(1,22,13,.67),'#ffb624','#b65619',2);
    gloss(-29,-21,.85);
  });
  stamp('magnet',(ctx,{stroke})=>{
    ctx.rotate(.58);
    for (const [color,width] of [[INK,31],['#ff5675',22]]) stroke('M-30 -34V9A30 30 0 0 0 30 9V-34',color,width);
    stroke('M-30 -34V-20M30 -34V-20','#aceaff',21);
    stroke('M-35 -9Q-38 19 -25 26','#fff2c6',4);
  });
  stamp('giant',ctx=>{
    put(ctx,'hero-happy',-7,6,110);
    put(ctx,'star',29,-28,55,.18);
  });
  stamp('blast',(ctx,{paint,stroke,oval,grad,gloss})=>{
    stroke('M9 -22Q8 -47 34 -40',INK,7);
    oval(-5,8,41,40,grad(-35,48,'#ad9ee9','#7654ad','#48377d'),INK,5);
    paint(starPath(-3,10,23,.58),'#fff48a','#743d60',3);
    paint(starPath(34,-37,18,.45,7),'#ffe14e','#ed552b',3);
    gloss(-25,-13,1.1);
  });
  stamp('juice',(ctx,{oval,grad,gloss,paint})=>{
    oval(0,0,49,49,'#fff9c7','#403783',6);
    oval(0,0,41,41,grad(-41,41,'#81dfff','#3567ff','#4725a1'));
    paint(starPath(3,4,24,.54,4),'#c9fcff');gloss(-17,-24);
  });
  for (const hit of ['', '-hit']) {
    const face=(tools,offset,height,scale=1)=>{
      const {stroke,eye,cheek}=tools;
      for (const side of [-1,1]) {
        const pos=offset+side*15*scale;
        if (hit) stroke(`M${pos+side*5*scale} ${height-5*scale}l${-side*9*scale} ${5*scale}l${side*9*scale} ${5*scale}`,EYE,4*scale);
        else eye(pos,height,5*scale,7*scale);
        cheek(offset+side*25*scale,height+9*scale,7*scale);
      }
      stroke(`M${offset-5*scale} ${height+9*scale}q${5*scale} ${6*scale} ${10*scale} 0`,INK,3*scale);
    };
    for (const kind of ['cherry','cherry-mini']) stamp(kind+hit,(ctx,tools)=>{
      const {stroke,paint,oval,grad,gloss}=tools;
      const single=kind==='cherry-mini';
      stroke('M-23 0Q-19 -28 6 -43Q22 -30 26 2','#62402a',7);
      paint('M6 -43Q-15 -63 -36 -35Q-7 -23 6 -43','#93db55','#596135',4);
      for (const side of single?[0]:[-1,1]) {
        const pos=side*23, height=13-side*5, radius=single?36:28;
        oval(pos,height,radius,radius,grad(-16,45,'#ffacac','#ff3e70','#bc1646'),'#862340',4.4);
        gloss(pos-12,height-radius*.67,.74);
        face(tools,pos,height,single?.94:.67);
      }
    });
    stamp('blueberry'+hit,(ctx,tools)=>{
      const {paint,oval,grad,gloss}=tools;
      oval(0,6,42,41,grad(-39,46,'#c9c5ff','#7b9bff','#5555c6'),'#44347d',5);
      paint('M-22 -28L-31 -44L-9 -39L0 -53L12 -38L33 -42L23 -24Q0 -13 -22 -28Z','#5556b8','#3b3168',4);
      gloss(-25,-16);face(tools,0,1);
      oval(22,23,20,13,'#a6dcff','#433875',4,-.18);
      oval(30,21,9,10,'#463877');
    });
    stamp('pepper'+hit,(ctx,tools)=>{
      const {paint,grad,stroke,gloss}=tools;
      paint('M-26 -21Q-10 -39 20 -29Q47 -23 43 8Q41 49 -42 47Q-53 43 -39 36Q-26 30 -31 10Q-37 -10 -26 -21Z',
        grad(-29,48,'#ffae52','#ff4839','#cf1635'),'#952333',5);
      paint('M-26 -22Q-19 -36 -4 -34L-12 -48Q-5 -55 1 -49L9 -34Q25 -36 31 -21L13 -24L3 -12L-8 -24Z','#85da44','#60522d',4);
      gloss(-17,-10,.76);face(tools,7,4,.9);
      stroke('M-15 -3L-5 0M29 -3L19 0',INK,3);
    });
    stamp('knight'+hit,(ctx,tools)=>{
      const {oval,paint,grad,stroke}=tools;
      oval(0,6,42,42,grad(-30,48,'#ffe4a5','#ffba5e','#bb692f'),'#884224',5);
      oval(0,6,34,34,null,'#bb6a30',2.6);
      for (const [pos,height] of [[-14,32],[9,29],[30,0],[-28,-7]]) oval(pos,height,4,4,'#96492b');
      paint('M-45 -7Q-42 -41 -4 -42Q38 -46 45 -8L5 -12L-3 1L-12 -12Z',grad(-41,0,'#ffffff','#aac5dc','#628bb9'),'#4f4870',4.5);
      stroke('M-32 -22Q-27 -31 -14 -32','#fff',5);
      paint(starPath(0,-32,16,.6),'#ffdb4e',INK,3);
      face(tools,0,7);
    });
    stamp('popcorn'+hit,(ctx,tools)=>{
      const {paint,grad,oval,stroke,gloss}=tools;
      const cream=grad(-50,2,'#fffdef','#ffec91','#ffc563');
      for (const [pos,height] of [[-30,-13],[27,-18],[-14,-32],[11,-31],[0,-15]]) oval(pos,height,20,18,cream,'#a85627',3.7);
      paint('M-41 -6H41L34 37Q0 53 -34 37Z',grad(-6,43,'#ff8976','#ed3e50'),INK,4.5);
      stroke('M-30 0L-24 36M30 0L24 36','#fff9d9',8);
      stroke('M-41 -6H41',INK,12);stroke('M-41 -6H41','#fff5bd',6);
      oval(0,18,21,18,'#fff4ce');face(tools,0,14,.65);
      gloss(-22,-39);
    });
  }
}
