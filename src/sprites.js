'use strict';

// Each stamp occupies a 120×120 square centered at the origin. Paint once at
// high resolution, then composite layers with independent pose transforms.
const INK = '#713b38', EYE = '#532c36';
const STAMPS = new Map();
const SIZES = new WeakMap();
const STICKER_COLORS = ['#ff6a91', '#ffd94d', '#76e8ff', '#b897ff', '#a4ed56'];

function starPath(x, y, r, inner = 0.59, points = 5) {
  const p = new Path2D();
  for (let i = 0; i < points * 2; i++) {
    const a = i * Math.PI / points - Math.PI / 2;
    const size = i % 2 === 0 ? r : r * inner;
    p.lineTo(x + Math.cos(a) * size, y + Math.sin(a) * size);
  }
  p.closePath();
  return p;
}

function brushes(c) {
  function grad(y1, y2, ...colors) {
    const g = c.createLinearGradient(0, y1, 0, y2);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  function paint(shape, fill, line = null, width = 4.5) {
    const p = typeof shape === 'string' ? new Path2D(shape) : shape;
    if (fill) { c.fillStyle = fill; c.fill(p, 'evenodd'); }
    if (line) { c.strokeStyle = line; c.lineWidth = width; c.stroke(p); }
  }
  function oval(x, y, w, h, fill, line, width, angle = 0) {
    const p = new Path2D();
    p.ellipse(x, y, w, h, angle, 0, TAU);
    paint(p, fill, line, width);
  }
  const stroke = (s, color, width) => paint(s, null, color, width);
  function eye(x, y, w, h) {
    oval(x, y, w, h, grad(y - h, y + h, '#522632', '#512833', '#934630'));
    oval(x - w * 0.23, y - h * 0.49, w * 0.45, h * 0.3, '#fff');
    oval(x + w * 0.32, y + h * 0.52, w * 0.22, h * 0.12, '#ec9f7c');
  }
  function cheek(x, y, size = 8, shade = '#ff93a2') {
    oval(x, y, size, size * 0.69, shade);
    c.save(); c.translate(x,y); c.scale(size/9, size/9);
    stroke('M-4 1l2-3 M0 1l2-3 M4 1l1-2', '#ffe5d9', 1.35);
    c.restore();
  }
  function gloss(x, y, size = 1, color = '#fff') {
    oval(x, y, size * 7, size * 3.8, color, null, 0, -0.45);
    oval(x + size * 11, y - size * 3.5, size * 2.7, size * 2, color);
  }
  return {grad, paint, oval, stroke, eye, cheek, gloss};
}

function stamp(name, fn, pixels = 288) {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = pixels;
  const c = sheet.getContext('2d');
  c.scale(pixels / 120, pixels / 120);
  c.translate(60, 60);
  c.pixelsPerUnit = pixels/120;
  c.lineJoin = c.lineCap = 'round';
  fn(c, brushes(c));
  STAMPS.set(name, sheet);
}

// A single large reduction can skip thin contours on GPU-backed canvases.
// Cache half-size levels, then interpolate only the final small difference.
function scaledSheet(sheet, target) {
  while (sheet.width > 1.85 * target && sheet.width > 24) {
    if (!SIZES.has(sheet)) {
      const small = document.createElement('canvas');
      small.width = small.height = Math.round(sheet.width/2);
      const c = small.getContext('2d');
      c.drawImage(sheet,0,0,small.width,small.height);
      SIZES.set(sheet,small);
    }
    sheet = SIZES.get(sheet);
  }
  return sheet;
}

function put(c, key, x, y, size, angle = 0, sx = 1, sy = 1) {
  const sheet = scaledSheet(STAMPS.get(key),size*(c.pixelsPerUnit || 1));
  if (angle === 0 && sx === 1 && sy === 1) {
    c.drawImage(sheet, x - size / 2, y - size / 2, size, size);
    return;
  }
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(sx, sy);
  c.drawImage(sheet, -size / 2, -size / 2, size, size);
  c.restore();
}

function makeMochi() {
  stamp('leaf', (c, {paint, grad, stroke, gloss}) => {
    paint('M0 3Q-2-7-15-8C-38-10-34-35-17-33Q-3-32 1-14Q7-30 24-27C44-21 33 2 17-4Q8-8 4 3Z',
      grad(-34, 1, '#e9fa49','#b5e52f','#76b72a'), '#6d4b28', 3.6);
    paint('M2 2Q-2-18-20-23Q-8-19-3-7L-4 1 M2-2Q15-15 27-14Q13-17 3-9', '#75ac1c');
    gloss(-21,-26,0.68,'#ffffc2'); gloss(19,-21,0.59,'#fffec3');
  });
  stamp('foot', (c, {oval,grad}) => {
    oval(0,0,13.6,17.2,grad(-17,14,'#fffef7','#fff1dd','#ffd6cf'),INK,4);
    oval(0,4,10,11.8,'#f6bac4');
    oval(-4,-11,5,2.2,'#fff');
  });
  stamp('paw', (c, {oval,grad}) => {
    oval(0,0,14,11.5,grad(-10,11,'#fffff8','#ffefdf','#f4c1c4'),INK,3.8);
    oval(-2,-6,5,2.6,'#fff');
  });
  for (const face of ['smile','focus','blink','happy','hurt','sad']) {
    stamp('mochi-' + face, (c,{paint,stroke,oval,grad,eye,cheek,gloss}) => {
      const body = 'M-42 5C-42-20-23-34-1-34C23-34 42-18 42 6C42 29 26 40 0 40C-28 40-42 28-42 5Z';
      paint(body, grad(-29,41, '#fffffa','#fff8ef','#ffeedf','#f6c8cd'), INK,4.6);
      paint('M-40 1C-35 21-18 29 3 29Q31 28 39 7C38 30 24 37 1 37Q-37 38-40 1', '#f5bdc061');
      stroke('M-35-9Q-26-27-8-28', '#fff', 4.3);
      // Shoulder strap and envelope-shaped star pouch.
      stroke('M-37 6Q-23 22 16 28', '#a45227', 7.8);
      stroke('M-37 6Q-23 22 16 28', '#ffc135', 4.7);
      c.save(); c.translate(23,26); c.rotate(-0.13);
      paint('M-14-3Q-14-10-7-10L8-10Q15-10 15-3L15 6Q14 13 8 13L-8 13Q-15 13-14 5Z',
        grad(-10,13,'#fff487','#ffce23','#ff9022'), '#8c4724',3);
      paint('M-14-3Q-14-10-7-10L9-10Q16-10 15-3Q14 3 1 3Q-13 3-14-3', '#ffcf32','#a25920',2.6);
      paint(starPath(1,2,6.5), '#fff68b', '#c67718', 1.9);
      gloss(-8,-6,0.34); c.restore();
      cheek(-26,6,8.5); cheek(26,6,8.5);
      if (face === 'smile' || face === 'focus') {
        eye(-15,-2,5.35,8.4); eye(15,-2,5.35,8.4);
      }
      if (face === 'smile' || face === 'happy') {
        if (face === 'happy') stroke('M-21-1Q-15-12-9-1 M9-1Q15-12 21-1', EYE,4.3);
        paint('M-8 2Q0 6 8 2Q7 17 0 17Q-8 17-8 2Z','#a03748',INK,2.9);
        paint('M-5 11Q0 6 5 11Q4 15 0 15Q-4 15-5 11','#ff8593');
      } else if (face === 'focus') {
        stroke('M-21-12L-10-8 M10-8L21-12', EYE, 3.9);
        stroke('M-4 10Q0 7 4 10',EYE,2.8);
      } else if (face === 'blink') {
        stroke('M-20-1Q-15 2-10-1 M10-1Q15 2 20-1 M-4 6Q0 11 4 6',EYE,3.3);
      } else if (face === 'hurt') {
        stroke('M-21-8L-11-3L-21 1 M21-8L11-3L21 1 M-4 11Q0 5 4 11',EYE,4);
        paint(body, '#ff5a6345');
      } else {
        stroke('M-21-6Q-17 0-10-4 M10-4Q17 0 21-6 M-5 11Q0 6 5 11', EYE,3.6);
        for (const side of [-1,1]) {
          oval(17*side, 5, 4, 7, '#90edff','#509ad3',1.4);
          oval(17*side-1,2,1.4,2.5,'#fff');
        }
      }
    });
  }
  for (const face of ['smile','happy','sad']) {
    stamp('hero-' + face, c => drawMochi(c,0,3,118,face,0.4,0.65), 360);
  }
}

function drawMochi(c,x,y,size,face,swing=0,bounce=0,facing=1,tilt=0,sx=1,sy=1) {
  c.save();
  const unit = c.pixelsPerUnit;
  c.pixelsPerUnit = (unit || 1)*size/120;
  c.translate(x,y);
  c.rotate(tilt);
  c.scale(facing * sx * size / 120, sy * size / 120);
  const happy = face === 'happy';
  const sad = face === 'sad';
  put(c,'foot',-21 - swing*3,34 - swing*6,106,-0.46 - swing*0.4);
  put(c,'foot',21 - swing*3,34 + swing*6,106,0.46 - swing*0.4);
  put(c,'paw',-41 - swing*2,(happy ? -8 : 11) - bounce*13 - swing*4,114,happy ? 0.8 : 0.2 + swing*0.6);
  put(c,'paw',41 - swing*2,(happy ? -8 : 11) - bounce*13 + swing*4,114,happy ? -0.8 : -0.2 + swing*0.6);
  put(c,'mochi-' + face,0,0,120);
  put(c,'leaf',0,-29,92,0.1 + swing*0.14 + (sad ? 0.65 : 0) - bounce*0.22);
  c.pixelsPerUnit = unit;
  c.restore();
}

function makeMonsters() {
  for (const hurt of [false,true]) {
    stamp(hurt?'grape-hit':'grape', (c,{paint,stroke,oval,eye,cheek,gloss,grad}) => {
      paint('M-38 16Q-40 40-23 36Q-8 46 1 39Q18 47 27 37Q44 36 37 14Z',
        grad(16,45,'#9245b5','#c561eb','#9a49c5'),'#6e3d82',4.8);
      const jelly = 'M-45 3Q-45-14-32-23Q-30-34-16-34Q-6-45 5-37Q18-42 25-31Q38-29 40-15Q47-8 46 4C62 23 41 34 29 26Q20 40 4 31Q-9 42-23 30Q-37 37-42 25C-56 23-56 9-45 3Z';
      paint(jelly,grad(-39,34,'#f8b4ff','#cc73ef','#be6dea','#efacf8'),'#713f7d',5.1);
      stroke('M-47 13Q-47 24-37 21Q-31 32-22 24Q-7 35 3 25Q18 34 28 20Q41 27 46 17','#f9c5ff',3.2);
      stroke('M-38-8Q-35-20-25-22Q-23-29-14-29Q-7-36 1-32','#e696fe',5);
      gloss(-23,-23,1.13); gloss(14,-29,0.56,'#fffaff');
      oval(-39,9,4.8,2.7,'#ffa9fa');
      cheek(-28,8,8.5,'#ff8eba'); cheek(28,8,8.5,'#ff8eba');
      if (hurt) stroke('M-22-8L-12-3L-22 1 M22-8L12-3L22 1',EYE,4.6);
      else { eye(-15,-4,5.4,7.7); eye(15,-4,5.4,7.7); }
      oval(0,9,6.7,10.2,'#a13c5d',EYE,3.3);
      oval(0,13,4.5,4.8,'#ff89a1');
      if (hurt) paint(jelly, '#fff7ea80');
    });
    stamp(hurt?'lemon-hit':'lemon', (c,{paint,stroke,oval,eye,cheek,gloss,grad}) => {
      const rim = '#8e4b23';
      for (const s of [-1,1]) oval(s*21,36,14,10,'#ffbd38',rim,4.2,s*-0.4);
      const lemon = 'M-45 14C-52-7-34-34-8-35Q20-41 36-16Q52-15 49 0Q48 8 42 10C38 31 15 41-10 39Q-39 37-45 14Z';
      paint(lemon,grad(-35,39,'#fff883','#ffdd44','#ffd12c','#ff9e20'),rim,5.1);
      stroke('M-39 4Q-38-19-15-27','#fff89d',5);
      gloss(-23,-18,1.1);
      paint('M-7-30Q-22-24-37-35C-24-36-28-58-1-47Q5-45 8-40Q9-52 18-51Q23-48 16-45L9-34Z',
        grad(-49,-30,'#c9f347','#88ca22'), '#6f531d',4.3);
      stroke('M-25-36Q-6-42 7-36','#69a524',3);
      oval(28,-11,2.6,4,'#ffc132'); oval(34,-5,2.2,2.8,'#ffbf2b');
      for (const s of [-1,1]) {
        oval(s*41,17,12,10,grad(5,25,'#fff8b3','#ffcd45'),rim,4.1,s*-0.6);
        cheek(s*28,10,7,'#ffa050');
      }
      if (!hurt) { eye(-15,2,5.2,7); eye(15,2,5.2,7); }
      else stroke('M-23-4L-13 1L-23 5 M23-4L13 1L23 5', EYE,4);
      stroke('M-24-9L-10-2 M10-2L24-9',INK,5.6);
      stroke('M-7 18Q-1 7 7 17',INK,3.9);
      if (hurt) paint(lemon,'#fff8d580');
    });
    for (const shape of ['matcha','king']) {
      const king=shape==='king';
      stamp(shape + (hurt?'-hit':''), (c,{paint,stroke,oval,eye,cheek,gloss,grad}) => {
        if (!king) { c.scale(1.035,1.035); c.translate(0,-10); }
        const rim = '#74442c';
        for (const s of [-1,1]) {
          oval(43*s,22,10,14,'#d7ef75',rim,4.4,s*0.59);
          oval(22*s,44,13,7,'#aacf49',rim,4);
        }
        const flan = 'M-43 32L-34-11Q-32-26-1-26Q31-26 34-13L43 30Q47 50 0 50Q-46 50-43 32Z';
        paint(flan, grad(-19,50,'#e9f584','#cde961','#e1ee84','#96bf41'),rim,4.8);
        stroke('M-37 24L-30-4 M-38 32L-37 34','#f9ffd0',4);
        stroke('M-34 40Q0 50 33 40','#91ba37',3.6);
        paint('M-34-9Q-34-26-1-26Q30-26 34-13L35 0Q32 6 27 0L25-5C17-7 20 4 13 3Q7 2 7-4Q-5-2-12-5C-15-3-13 7-21 6Q-28 5-27-6Q-31-11-34-2Z',
          grad(-26,6,'#e78a3d','#c35b21','#f3992c'), '#89431e',3.3);
        stroke('M-26-15Q-16-22 6-20','#ffc762',3.1); gloss(-13,-18,0.7);
        cheek(-29,24,7.4,'#ff9e74'); cheek(29,24,7.4,'#ff9e74');
        if (hurt) stroke('M-23 9L-12 14L-23 18 M23 9L12 14L23 18',EYE,4.2);
        else { eye(-16,15,4.9,king?7.3:5.6); eye(16,15,4.9,king?7.3:5.6); }
        if (king) {
          stroke('M-23 6L-10 11 M23 6L10 11',INK,4.2);
          paint('M-8 23Q0 26 8 23Q7 35 0 35Q-7 35-8 23', '#a43547',INK,2.7);
          oval(0,31,4.9,3,'#fa778e');
          c.save(); c.rotate(0.1); c.translate(0,-35); drawCrown(c,0.95); c.restore();
        } else {
          stroke('M-6 24Q-1 31 6 24',INK,3.4);
        }
        if (hurt) paint(flan,'#fff9ed80');
      },king?512:240);
    }
  }
}

function drawCrown(c,scale) {
  const {paint,grad,oval,stroke} = brushes(c);
  c.save();
  c.scale(scale,scale);
  const line='#91481f';
  paint('M-15 14L-21-10L-9-2L0-18L10-2L22-11L16 14Z',grad(-15,16,'#fff9ad','#ffd642','#ff9925'),line,3.3);
  stroke('M-13 9L14 9','#fff989',3);
  for (const [x,y] of [[-21,-10],[0,-18],[22,-11]]) {
    oval(x,y,4.3,4.3,'#ffdc3c',line,2.5); oval(x-1,y-1,1.7,1.5,'#fff');
  }
  paint('M0-6L5 0L0 6L-5 0Z','#ff6071','#b34c28',1.7);
  c.restore();
}

function makeItems() {
  stamp('bubble',(c,{oval,paint,stroke,gloss}) => {
    const g = c.createRadialGradient(-7,-12,3,0,0,52);
    for (const [pos,color] of [[0,'#fffbef'],[0.4,'#b8faff'],[0.68,'#75e3ff'],[0.86,'#b6a2ff'],[0.95,'#ffaade'],[1,'#fff']]) {
      g.addColorStop(pos,color);
    }
    oval(0,0,50,50,g,'#4f77bd',5);
    oval(0,0,46.8,46.8,null,'#fff',3.8);
    stroke('M-29 27Q-5 50 29 28','#ffe5fa',5);
    gloss(-23,-28,1.35);
    paint(starPath(5,2,26,0.43,4),'#fffce5','#ffba38',4);
    oval(29,-17,4.3,4.3,'#fff');
  });
  stamp('donut',(c,{paint,grad,stroke,oval,gloss}) => {
    const hole='M-15-3A15 14 0 1 0 15-3A15 14 0 1 0-15-3Z';
    const outer='M-51 0A51 47 0 1 0 51 0A51 47 0 1 0-51 0Z';
    paint(outer+hole,grad(-48,47,'#cb612c','#bf5827','#ffa443','#ffd178','#dc7025'), '#813e2b',5);
    const frosting='M-48-7C-44-32-27-46-3-46C30-47 45-28 48-9Q51 2 43 6Q40 9 37 4Q33 1 29 14Q23 24 16 17Q9 14 6 25Q0 36-10 24Q-15 16-20 22Q-31 29-34 12Q-35 4-41 8Q-50 10-48-7Z';
    const rim='M-17-7C-16-26 16-26 18-8Q19 7 0 10Q-17 7-17-7Z';
    paint(frosting+rim,grad(-45,26,'#ffbfd8','#ff85b7','#ff5d93'),'#af4d54',3.7);
    stroke('M-29-26Q-4-46 22-31','#ffdcdf',4.4);
    stroke('M-38 24Q-6 52 32 27','#ffe8a7',4.6);
    gloss(-27,-30,0.86);
    const sprinkles = [[-32,-11,-0.6],[-13,-31,0.4],[1,-27,-0.85],[29,-18,0.4],[33,-5,-0.9],[19,7,0.65],[-4,17,-0.1],[-22,8,-0.45],[-28,0,0.24],[15,-29,0.7]];
    sprinkles.forEach(([x,y,r],i)=>{
      oval(x,y,5.8,2.6,['#fff88d','#62f1ff','#fa3967','#e9e7ff','#aaed5c'][i%5],null,0,r);
    });
  });
  stamp('berry',(c,{paint,grad,oval,gloss}) => {
    c.rotate(-0.28);
    paint('M-42-10C-42-39-21-43-3-37C21-45 44-32 42-9C40 14 18 51 0 52C-17 52-41 17-42-10Z',
      grad(-33,49,'#ffada2','#ff5e6a','#ff3d5e','#cb154c'),'#852f37',5);
    paint('M-37-6Q-34 18-6 44Q-25 19-26-9','#ff8e83');
    for (let j=0;j<4;j++) {
      const n=5-j;
      for (let i=0;i<n;i++) {
        const x=(i-(n-1)/2)*13.5, y=-10+j*13+Math.abs(x)*0.1;
        oval(x,y+1,2.8,4.5,'#de3455',null,0,x*0.011);
        oval(x,y,2,3.5,'#ffeb9b',null,0,x*0.011);
      }
    }
    paint('M-3-37Q-8-54 1-54Q7-54 4-38Q23-46 32-35L18-29Q29-25 29-17Q12-16 5-25Q-2-12-14-14L-12-27Q-29-17-36-23Q-34-40-18-41Q-10-41-3-37Z',
      grad(-54,-14,'#eff868','#bce92d','#63bb3f'),'#557728',4.1);
    gloss(-24,-11,0.89); gloss(-16,-33,0.54,'#ecff96');
  });
  stamp('heart',(c,{paint,grad,gloss,stroke})=>{
    const body = 'M0 46C-9 42-50 14-50-14C-50-45-17-52 0-30C18-53 50-44 50-14C50 14 8 43 0 46Z';
    paint(body,grad(-43,47,'#ffabb3','#ff607d','#fa3e67','#dd2351'),'#943248',6);
    stroke('M13 26Q33 10 40-7','#ff7692',4.2);
    gloss(-28,-26,1.32);
  });
  stamp('heart-empty',(c,{paint,grad})=>{
    paint('M0 46C-9 42-50 14-50-14C-50-45-17-52 0-30C18-53 50-44 50-14C50 14 8 43 0 46Z',
      grad(-40,40,'#d8ad9d','#f3dace'),'#c69487',5);
  });
  stamp('star',(c,{paint,grad,gloss})=>{
    paint(starPath(0,3,52,0.58),grad(-53,55,'#fffcb0','#ffe248','#ff9e21'),'#a75724',7);
    paint(starPath(0,2,43,0.59),null,'#fff699',3.6);
    gloss(-7,-17,0.93);
  });
  stamp('crown', c=>{ c.translate(0,7); drawCrown(c,2.07); });
  for (const [id,dark,medium,light] of [
    ['candy','#99425f','#ff6490','#ffe3ed'],['mint','#337790','#41dcde','#ccffff'],
    ['gold','#ab5420','#ffb41c','#fff391'],['milk','#945992','#bf8dff','#fff6ff']
  ]) {
    stamp(id, (c,{paint,grad,oval,stroke,gloss})=>{
      c.rotate(-0.38);
      for(const side of [-1,1]) {
        c.save(); c.scale(side,1);
        paint('M20-6L43-20Q49-23 51-15L47-6Q61 0 50 8L52 16Q51 25 41 19L20 8Z',grad(-20,20,light,medium,light),dark,4.7);
        stroke('M28-3L41-8 M28 4L41 9',dark,3.3); c.restore();
      }
      oval(0,0,30,28,grad(-28,28,light,medium,medium),dark,5);
      c.save();
      c.beginPath(); c.ellipse(0,0,27.8,25.8,0,0,TAU); c.clip();
      stroke('M-24-29Q-14-9-35 8 M-1-32Q10-1-18 28 M24-23Q32 0 5 33',light,10);
      c.restore();
      gloss(-11,-15,1.15);
    });
  }
  stamp('orb',(c,{oval,paint,grad,gloss})=>{
    oval(0,0,51,51,'#fff4d0','#ad2c45',6);
    oval(0,0,43,43,grad(-40,42,'#ffb34c','#fc3f43','#e32052'));
    paint(starPath(0,3,28,0.53),'#ffeda2');
    gloss(-18,-27,0.9);
  });
  stamp('sparkle',(c,{paint})=>{
    paint('M0-53Q6-6 47 0Q6 5 0 53Q-6 6-47 0Q-7-6 0-53','#fffdd0','#ffc847',4);
  });
  stamp('cloud',(c,{oval})=>{
    c.filter='blur(10px)';
    oval(-22,2,27,15,'#579ba7');
    oval(19,1,29,18,'#579ba7');
    oval(-3,-10,20,19,'#579ba7');
    oval(3,9,32,14,'#579ba7');
  },180);
}

function makeStamps() {
  makeMochi();
  makeMonsters();
  makeItems();
  makeSpecialStamps();
  makeBattleStamps();
  const forms={bee:'hive',lightning:'storm',berry:'volcano',laser:'satellite'};
  for (const id of WEAPONS) {
    stamp('final-'+id,(ctx,{oval,grad,paint})=>{
      oval(0,3,46,46,grad(-43,49,'#ebc4ff','#ff79b2','#ab4dda'),'#972078',3);
      oval(0,3,39,39,'#fff3fc','#ffdd62',3);
      put(ctx,forms[id]||id,0,4,85);
      put(ctx,'crown',20,-37,45,.24);
      for (const side of [-1,1]) paint(starPath(40*side,side*24,13,.53),'#ffef69','#a45031',2.7);
    });
  }
}

function stampUrl(key) {
  return STAMPS.get(key).toDataURL();
}

function makeSpecialStamps() {
  stamp('sugar-claw',(ctx,{paint,grad,stroke,gloss,oval})=>{
    const rim='#802d47';
    paint('M-42 23Q-64-24-21-40Q15-54 48-25L12-9L1-14L-6-4L12 9L20 4L49 14Q38 39 2 43Q-28 46-42 23Z',
      grad(-42,44,'#ffb2ba','#ff4565','#cc2454'),rim,5);
    paint('M-31 22Q-5 37 39 17Q26 34 4 36Q-20 39-31 22Z','#ffa678');
    stroke('M-37-5Q-32-24-10-30','#fff3df',6);
    gloss(1,-31,.83);
    oval(-29,15,4,4,'#ffd98f');
    oval(-18,20,2.6,2.6,'#ffd98f');
  });
  for (const hit of ['','-hit']) {
    stamp('elite-grape'+hit,(c,{paint,grad,stroke,oval,gloss})=>{
      put(c,'grape'+hit,0,6,115);
      c.save(); c.translate(-15,-26); c.rotate(-0.35);
      for(const s of [1,-1]) {
        c.save(); c.scale(s,1);
        paint('M0-1Q23-22 28-10Q33-1 26 12Q21 19 1 5Z',grad(-13,14,'#ffadb8','#ff4677','#ed2c67'),'#883549',3.7);
        paint('M7 2L21-3L13 4L23 7Z','#cd295d');
        gloss(20,-8,0.5); c.restore();
      }
      oval(0,1,8,9,'#ffda57','#9b4230',3.3);
      gloss(-1,-3,0.45); c.restore();
    });
    stamp('elite-lemon'+hit,(c,{paint,grad,stroke,oval})=>{
      put(c,'lemon'+hit,0,0,111);
      const rim='#73402f';
      stroke('M-43-2H43',rim,10);
      for(const side of [-1,1]) {
        c.save(); c.scale(side,1);
        paint('M36-11L55-21L50-8L56-8L39 6Z','#ffed77',rim,3.3);
        paint('M4-12Q10-15 32-18Q38-18 35-5L32 6Q29 13 16 13Q4 13 4 3Z',
          grad(-16,14,'#c2ffff','#66c9f8','#2886d1'), '#663234',4.3);
        stroke('M12-8L24-11','#523947',3.5);
        oval(16,-1,3.8,5.2,'#26304e');
        stroke('M25-2L31-10 M24 4L30-3','#ffffffbb',3.2);
        c.restore();
      }
      paint('M-6 2Q0-1 6 2L6-7Q2-11-6-7Z','#ff8d2c',rim,3.1);
      paint('M-1-32L9-32L2-23L10-23L-6-9L-1-19L-9-19Z','#fff471','#cb6a26',2.4);
    });
    stamp('elite-crab'+hit,(ctx,{paint,grad,stroke,oval,eye,cheek,gloss})=>{
      const rim='#802d47';
      for (const side of [-1,1]) {
        ctx.save(); ctx.scale(side,1);
        const legs='M25 17Q44 9 50 21 M22 24Q42 22 43 33 M15 29Q30 31 30 40 M25 6Q43 5 42-16';
        stroke(legs,rim,10);
        stroke(legs,'#ff6c68',5);
        put(ctx,'sugar-claw',40,-21,45,-1.95);
        ctx.restore();
      }
      oval(0,21,31,15,grad(17,36,'#ff9989','#ed3458'),rim,3.6);
      oval(0,15,34,13,'#fff2c3',rim,3);
      paint('M-35 12Q-32-17-1-17Q31-17 35 12Q34 21 0 21Q-34 21-35 12Z',
        grad(-15,21,'#ffb5b0','#ff6e79','#ff5267'),rim,3.6);
      gloss(-20,-6,.7);
      paint(starPath(0,-16,9),'#ffeb61','#a34528',2.7);
      for (const side of [-1,1]) {
        ctx.save(); ctx.scale(side,1);
        cheek(24,12,5,'#ffc693');
        if (hit) stroke('M16 1L10 5L16 8',EYE,3.2);
        else eye(13,4,4,6);
        stroke('M8-1L18-5',EYE,3.4);
        ctx.restore();
      }
      stroke('M-6 10Q-4 14 0 10Q4 14 6 10',EYE,2.6);
    });
  }
  stamp('lightning',(c,{paint,grad,stroke,oval,gloss})=>{
    c.rotate(0.16);
    oval(0,0,46,46,grad(-46,44,'#adfcfc','#56d1f5','#6293f7'),'#485392',4);
    stroke('M-38-7Q-35-23-21-31','#edffff',5);
    paint('M-8-49L24-49L9-13L36-13L-13 52L-7 11L-33 11Z',
      grad(-46,50,'#fff89b','#ffde41','#ffa732'),'#9f5822',4.8);
    gloss(1,-39,0.76,'#fffde3');
  });
  stamp('plum',(c,{oval,paint,grad,gloss})=>{
    oval(0,0,51,51,'#fff3e5','#ab264e',6);
    oval(0,0,43,43,grad(-43,44,'#ff86cf','#ea3f7f','#b52366'));
    paint(starPath(0,3,29,0.48),'#fff5d2');
    gloss(-18,-27,0.91);
  });
}
