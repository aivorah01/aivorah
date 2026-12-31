/**
 * The drawings of the Aivorah IB books that icons cannot show (number lines, graphs, shapes ...). Each returns the inside
 * of an SVG 900 wide and 300 high. Used by build-ib-books.cjs; content/ib-pyp/pictures.txt names them as "#name arguments".
 */
const C = { ink: '#2f2a4a', red: '#e4572e', blue: '#2a7fd4', green: '#2f9e5b', yellow: '#f5b700', purple: '#8250c4', pale: '#ffffff' };
const t = (x, y, s, o = {}) => `<text x="${x}" y="${y}" text-anchor="${o.a || 'middle'}" font-size="${o.s || 28}" font-weight="${o.w || 700}" fill="${o.c || C.ink}">${String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;
const rect = (x, y, w, h, f, o = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${f}" ${o}/>`;
const line = (a, b, c, d, w = 4, s = C.ink, o = '') => `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="${s}" stroke-width="${w}" stroke-linecap="round" ${o}/>`;
const circ = (x, y, r, f, o = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${o}/>`;
const poly = (p, f, o = '') => `<polygon points="${p}" fill="${f}" stroke-linejoin="round" ${o}/>`;
const arrow = (x1, y1, x2, y2, c = C.ink, w = 6) => {
  const a = Math.atan2(y2 - y1, x2 - x1); const h = 20;
  const p = (d) => `${x2 - h * Math.cos(a + d)},${y2 - h * Math.sin(a + d)}`;
  return line(x1, y1, x2 - 10 * Math.cos(a), y2 - 10 * Math.sin(a), w, c) + poly(`${x2},${y2} ${p(0.5)} ${p(-0.5)}`, c);
};
const comma = (n) => Number(n).toLocaleString('en-US');

const D = {
  line(arg) {
    const n = arg.split(',').map(Number); const step = 780 / (n.length - 1); const x = (i) => 60 + i * step; const jump = n[1] - n[0];
    return line(40, 190, 860, 190, 5) + n.map((v, i) => line(x(i), 176, x(i), 204, 5) + t(x(i), 246, comma(v), { s: v > 99999 ? 24 : 32 })
      + (i ? `<path d="M${x(i - 1) + 5} 168 Q${(x(i) + x(i - 1)) / 2} 80 ${x(i) - 5} 168" fill="none" stroke="${C.red}" stroke-width="5"/>${t((x(i) + x(i - 1)) / 2, 104, `+${comma(jump)}`, { c: C.red, s: 24 })}` : '')).join('');
  },
  compare(arg) {
    const [a, b] = arg.split(',');
    return rect(110, 80, 260, 130, C.blue) + rect(530, 80, 260, 130, C.green) + t(240, 166, comma(a), { s: 60, c: '#fff' }) + t(660, 166, comma(b), { s: 60, c: '#fff' })
      + t(450, 172, '>', { s: 90, c: C.red }) + t(240, 250, 'bigger') + t(660, 250, 'smaller');
  },
  place(arg) {
    const names = ['Thousands', 'Hundreds', 'Tens', 'Ones']; const f = [C.purple, C.blue, C.green, C.red]; const m = [1000, 100, 10, 1];
    return [...arg].map((d, i) => { const x = 80 + i * 190; return rect(x, 40, 170, 60, f[i]) + t(x + 85, 80, names[i], { c: '#fff', s: 26 }) + rect(x, 108, 170, 90, '#fff', `stroke="${f[i]}" stroke-width="4"`) + t(x + 85, 174, d, { s: 60 }) + t(x + 85, 246, comma(d * m[i]), { s: 32, c: f[i] }); }).join('')
      + [0, 1, 2].map((i) => t(260 + i * 190, 246, '+', { s: 32 })).join('');
  },
  ops() {
    return [['+', 'Add', '12 + 4 = 16', C.green], ['−', 'Subtract', '12 − 4 = 8', C.red], ['×', 'Multiply', '12 × 4 = 48', C.blue], ['÷', 'Divide', '12 ÷ 4 = 3', C.purple]]
      .map(([s, n, e, c], i) => { const x = 45 + i * 206; return rect(x, 40, 190, 220, '#fff', `stroke="${c}" stroke-width="4"`) + circ(x + 95, 104, 44, c) + t(x + 95, 126, s, { s: 64, c: '#fff' }) + t(x + 95, 190, n) + t(x + 95, 234, e, { s: 25, c }); }).join('');
  },
  clock() {
    const face = (cx, h, m, label) => {
      const p = (deg, r) => [cx + r * Math.sin((deg * Math.PI) / 180), 130 - r * Math.cos((deg * Math.PI) / 180)];
      let s = circ(cx, 130, 108, '#fff', `stroke="${C.blue}" stroke-width="8"`);
      for (let i = 1; i <= 12; i += 1) { const [x, y] = p(i * 30, 84); s += t(x, y + 8, i, { s: 22 }); }
      s += line(cx, 130, ...p(h * 30 + m / 2, 50), 9, C.red) + line(cx, 130, ...p(m * 6, 74), 5, C.ink) + circ(cx, 130, 7, C.ink);
      return s + t(cx, 282, label);
    };
    return face(170, 3, 0, '3 o’clock') + face(450, 4, 30, '4:30, half past 4') + face(740, 7, 15, '7:15, quarter past 7');
  },
  units() {
    return [['1 km', '1,000 m', C.blue, 'Length'], ['1 kg', '1,000 g', C.green, 'Weight'], ['1 L', '1,000 mL', C.red, 'Capacity']]
      .map(([a, b, c, n], i) => { const y = 38 + i * 82; return t(60, y + 46, n, { a: 'start', c }) + rect(270, y, 170, 66, c) + t(355, y + 45, a, { c: '#fff', s: 34 }) + t(490, y + 46, '=', { s: 40 }) + rect(540, y, 260, 66, '#fff', `stroke="${c}" stroke-width="4"`) + t(670, y + 45, b, { s: 34 }); }).join('');
  },
  shapes() {
    const y = 105; const L = (x, s) => t(x, 212, s, { s: 23 });
    return rect(40, 60, 90, 90, C.blue) + L(85, 'Square') + poly('205,60 255,150 155,150', C.green) + L(205, 'Triangle') + circ(320, y, 46, C.red) + L(320, 'Circle')
      + `<line x1="400" y1="40" x2="400" y2="260" stroke="${C.ink}" stroke-width="2" stroke-dasharray="8 8"/>`
      + poly('450,84 520,84 520,154 450,154', '#5fa8ea') + poly('450,84 474,58 544,58 520,84', '#9acbf5') + poly('520,84 544,58 544,128 520,154', C.blue) + L(497, 'Cube')
      + circ(625, y, 47, C.red) + `<ellipse cx="610" cy="86" rx="16" ry="10" fill="#fff" opacity=".45"/>` + L(625, 'Sphere')
      + rect(708, 72, 74, 74, C.green, '') + `<ellipse cx="745" cy="146" rx="37" ry="12" fill="${C.green}"/><ellipse cx="745" cy="72" rx="37" ry="12" fill="#8fd6ab"/>` + L(745, 'Cylinder')
      + poly('845,50 885,146 805,146', C.yellow) + `<ellipse cx="845" cy="146" rx="40" ry="12" fill="#dba400"/>` + L(845, 'Cone')
      + t(200, 262, 'Flat (2D) shapes', { s: 25, c: C.purple }) + t(660, 262, 'Solid (3D) shapes', { s: 25, c: C.purple });
  },
  props() {
    const s = (cx, n, r, c, name, rot = 0) => { const p = []; for (let i = 0; i < n; i += 1) { const a = rot + (i * 2 * Math.PI) / n - Math.PI / 2; p.push([cx + r * Math.cos(a), 112 + r * Math.sin(a)]); } return poly(p.map((q) => q.join(',')).join(' '), c) + p.map((q) => circ(q[0], q[1], 8, C.ink)).join('') + t(cx, 222, name, { s: 26 }) + t(cx, 256, `${n} sides, ${n} corners`, { s: 21, w: 400 }); };
    return s(120, 3, 72, C.green, 'Triangle') + s(340, 4, 76, C.blue, 'Square', Math.PI / 4) + s(560, 5, 72, C.yellow, 'Pentagon') + s(780, 6, 72, C.red, 'Hexagon');
  },
  views() {
    const cube = (x, y) => poly(`${x},${y} ${x + 60},${y} ${x + 60},${y + 60} ${x},${y + 60}`, '#5fa8ea', 'stroke="#fff" stroke-width="2"') + poly(`${x},${y} ${x + 22},${y - 22} ${x + 82},${y - 22} ${x + 60},${y}`, '#9acbf5', 'stroke="#fff" stroke-width="2"') + poly(`${x + 60},${y} ${x + 82},${y - 22} ${x + 82},${y + 38} ${x + 60},${y + 60}`, C.blue, 'stroke="#fff" stroke-width="2"');
    const sq = (x, y) => rect(x, y, 58, 58, C.red, 'stroke="#fff" stroke-width="3"');
    return cube(80, 150) + cube(140, 150) + cube(200, 150) + cube(80, 90) + t(180, 262, 'The model') + sq(440, 150) + sq(498, 150) + sq(556, 150) + sq(440, 92) + t(527, 262, 'From the front') + sq(700, 122) + sq(758, 122) + sq(816, 122) + t(787, 262, 'From the top');
  },
  moves() {
    const L = (x, y, c, tr = '') => `<path d="M${x} ${y}h26v64h38v26h-64z" fill="${c}" ${tr}/>`;
    return L(50, 80, C.blue) + arrow(126, 125, 172, 125) + L(186, 80, '#8fc2f2') + t(150, 232, 'Slide') + t(150, 264, 'translation', { s: 21, w: 400 })
      + L(360, 80, C.green) + line(440, 60, 440, 190, 4, C.ink, 'stroke-dasharray="8 10"') + L(0, 0, '#93d5ad', 'transform="translate(520 80) scale(-1 1)"') + t(440, 232, 'Flip') + t(440, 264, 'reflection', { s: 21, w: 400 })
      + L(650, 80, C.red) + arrow(730, 125, 772, 125) + L(0, 0, '#f3a48f', 'transform="translate(876 92) rotate(90)"') + t(750, 232, 'Turn') + t(750, 264, 'rotation', { s: 21, w: 400 });
  },
  compass() {
    return circ(450, 148, 84, '#fff', `stroke="${C.blue}" stroke-width="6"`) + poly('450,72 468,148 432,148', C.red) + poly('450,224 468,148 432,148', C.ink) + circ(450, 148, 8, '#fff')
      + t(450, 50, 'North', { c: C.red }) + t(450, 266, 'South') + t(552, 158, 'East', { a: 'start' }) + t(348, 158, 'West', { a: 'end' }) + t(740, 158, 'The Sun rises here', { s: 22, w: 400 }) + t(160, 158, 'The Sun sets here', { s: 22, w: 400 });
  },
  tally() {
    const g = (x, y, n) => { let s = ''; for (let i = 0; i < n; i += 1) { const k = i % 5; const gx = x + Math.floor(i / 5) * 92; s += k < 4 ? line(gx + k * 16, y, gx + k * 16, y + 40, 5) : line(gx - 10, y + 34, gx + 58, y + 6, 5, C.red); } return s; };
    return [['Mango', 8], ['Banana', 5], ['Apple', 11]].map(([n, v], i) => { const y = 34 + i * 82; return rect(120, y, 660, 70, '#fff', `stroke="${C.blue}" stroke-width="3"`) + t(150, y + 46, n, { a: 'start', s: 30 }) + g(360, y + 15, v) + t(730, y + 47, v, { s: 34, c: C.red }); }).join('');
  },
  venn() {
    return circ(360, 150, 130, C.blue, 'opacity=".28"') + circ(540, 150, 130, C.red, 'opacity=".28"') + t(290, 106, 'Can fly', { s: 24, c: C.blue }) + t(612, 106, 'Can swim', { s: 24, c: C.red }) + t(296, 160, 'butterfly', { s: 22 }) + t(450, 144, 'duck', { s: 22 }) + t(606, 160, 'fish', { s: 22 }) + t(450, 180, 'both', { s: 20, w: 400 });
  },
  bars(arg) {
    const d = [['Mango', 8, C.yellow], ['Banana', 5, C.green], ['Apple', 6, C.red], ['Grapes', 3, C.purple]]; const y = (v) => 240 - v * 22;
    return [0, 2, 4, 6, 8].map((v) => line(170, y(v), 760, y(v), 1.5, '#b9b5cc') + t(150, y(v) + 8, v, { s: 22 })).join('') + d.map(([n, v, c], i) => `<rect x="${210 + i * 140}" y="${y(v)}" width="80" height="${v * 22}" fill="${c}"/>` + t(250 + i * 140, 272, n, { s: 24 })).join('')
      + (arg ? line(160, y(5), 345, y(5), 5, C.ink, 'stroke-dasharray="3 10"') + t(420, y(5) - 8, '5 children', { s: 24 }) : '');
  },
  chance() {
    return line(80, 120, 820, 120, 8) + [['Impossible', 'A dog will read', C.red], ['Even chance', 'A coin lands on heads', C.yellow], ['Certain', 'Monday comes after Sunday', C.green]].map(([n, e, c], i) => { const x = 100 + i * 350; const a = i === 0 ? 'start' : i === 2 ? 'end' : 'middle'; const tx = i === 0 ? 60 : i === 2 ? 840 : x; return circ(x, 120, 24, c) + t(tx, 76, n, { a, s: 28 }) + t(tx, 186, e, { a, s: 21, w: 400 }); }).join('');
  },
  shapepat() {
    const s = (i, x) => [circ(x, 130, 38, C.red), rect(x - 36, 94, 72, 72, C.blue), poly(`${x},92 ${x + 42},168 ${x - 42},168`, C.green)][i % 3];
    return [0, 1, 2, 3, 4, 5, 6].map((i) => s(i, 80 + i * 105)).join('') + rect(774, 90, 84, 84, '#fff', `stroke="${C.ink}" stroke-width="4" stroke-dasharray="9 9"`) + t(816, 150, '?', { s: 50 }) + line(44, 200, 330, 200, 5, C.purple) + t(187, 240, 'this part repeats', { s: 24, c: C.purple });
  },
  table() {
    return t(450, 50, 'Rule: multiply by 4', { c: C.purple }) + ['Cars', 'Wheels'].map((n, r) => rect(110, 76 + r * 92, 160, 80, r ? C.red : C.blue) + t(190, 128 + r * 92, n, { c: '#fff' }) + [1, 2, 3, 4].map((v, i) => rect(282 + i * 130, 76 + r * 92, 118, 80, '#fff', `stroke="${r ? C.red : C.blue}" stroke-width="4"`) + t(341 + i * 130, 130 + r * 92, r ? v * 4 : v, { s: 38 })).join('')).join('');
  },
  balance() {
    return poly('450,120 500,250 400,250', C.ink) + line(190, 120, 710, 120, 10) + rect(130, 60, 80, 52, C.purple) + t(170, 97, '?', { c: '#fff', s: 36 }) + t(238, 98, '+', { s: 36 }) + rect(264, 60, 80, 52, C.blue) + t(304, 97, 7, { c: '#fff', s: 34 }) + rect(600, 60, 110, 52, C.green) + t(655, 97, 12, { c: '#fff', s: 34 }) + t(237, 190, '? + 7') + t(655, 190, '12') + t(450, 288, 'The missing number is 5', { s: 25, c: C.purple });
  },
  machine(arg) {
    const [a, rule, b] = (arg || '5,× 2 + 1,11').split(',');
    return rect(320, 60, 260, 150, C.blue) + t(450, 118, 'The rule', { c: '#fff', s: 26 }) + t(450, 172, rule, { c: '#fff', s: 44 }) + circ(130, 135, 52, C.yellow) + t(130, 150, a, { s: 46 }) + arrow(200, 135, 304, 135) + arrow(596, 135, 700, 135) + circ(770, 135, 52, C.green) + t(770, 150, b, { s: 46, c: '#fff' }) + t(130, 250, 'In') + t(770, 250, 'Out');
  },
  plant() {
    const g = '#3aa35c'; const L = (x1, y1, x2, y2, s) => line(x1, y1, x2, y2, 3, C.ink) + t(x2 + 10, y2 + 9, s, { a: 'start', s: 26 });
    return `<rect x="150" y="216" width="420" height="76" rx="10" fill="#b98555"/>` + line(360, 90, 360, 220, 10, g) + `<ellipse cx="312" cy="160" rx="46" ry="17" fill="${g}" transform="rotate(20 312 160)"/><ellipse cx="410" cy="140" rx="46" ry="17" fill="${g}" transform="rotate(-20 410 140)"/>`
      + [0, 60, 120, 180, 240, 300].map((a) => `<ellipse cx="360" cy="34" rx="15" ry="23" fill="${C.red}" transform="rotate(${a} 360 62)"/>`).join('') + circ(360, 62, 16, C.yellow)
      + [[360, 220, 360, 284], [360, 226, 310, 270], [360, 226, 410, 270]].map((q) => line(...q, 5, '#fff3df')).join('')
      + L(395, 55, 600, 55, 'Flower: makes seeds') + L(446, 128, 600, 118, 'Leaf: makes food') + L(366, 190, 600, 182, 'Stem: carries water') + L(396, 258, 600, 250, 'Roots: take in water');
  },
  states() {
    const box = (x, n, d, pts, c) => rect(x, 30, 200, 170, '#fff', `stroke="${C.ink}" stroke-width="5"`) + pts.map(([a, b]) => circ(x + a, 30 + b, 14, c)).join('') + t(x + 100, 236, n) + t(x + 100, 268, d, { s: 20, w: 400 });
    const grid = []; for (let r = 0; r < 4; r += 1) for (let k = 0; k < 6; k += 1) grid.push([28 + k * 29, 150 - r * 29]);
    return box(60, 'Solid', 'parts are packed close', grid, C.blue) + box(350, 'Liquid', 'parts slide past each other', [[24, 150], [56, 146], [90, 151], [124, 147], [160, 151], [36, 116], [72, 112], [108, 117], [144, 112], [176, 120]], C.green) + box(640, 'Gas', 'parts are far apart', [[36, 36], [110, 60], [170, 30], [60, 110], [150, 125], [100, 150]], C.red);
  },
  layers() {
    return circ(300, 150, 132, '#7a5230') + circ(300, 150, 120, C.red) + circ(300, 150, 76, '#f58a1f') + circ(300, 150, 36, C.yellow)
      + [['Crust: thin and rocky', 42, 300, 24], ['Mantle: very hot rock', 114, 390, 105], ['Outer core: melted metal', 186, 350, 180], ['Inner core: solid metal', 258, 310, 165]].map(([s, y, x, yy]) => line(x, yy, 510, y, 3) + t(522, y + 9, s, { a: 'start', s: 26 })).join('');
  },
  planets() {
    const p = [['Mercury', 10, '#9a9a9a'], ['Venus', 16, '#e0b060'], ['Earth', 17, C.blue], ['Mars', 13, C.red], ['Jupiter', 44, '#cf9a6b'], ['Saturn', 36, '#e3c97d'], ['Uranus', 25, '#8fd3e0'], ['Neptune', 24, '#4464c9']]; const xs = [150, 225, 305, 380, 480, 610, 725, 825];
    return `<circle cx="0" cy="140" r="105" fill="${C.yellow}"/>` + t(48, 148, 'Sun', { s: 26 }) + p.map(([n, r, c], i) => (n === 'Saturn' ? `<ellipse cx="${xs[i]}" cy="140" rx="58" ry="12" fill="none" stroke="#a98f4a" stroke-width="6"/>` : '') + circ(xs[i], 140, r, c) + t(xs[i], i % 2 ? 236 : 262, n, { s: 21 })).join('') + t(450, 40, 'Sizes and distances are not to scale', { s: 19, w: 400 });
  },
  colours() {
    return [['#e0262e', 100, '#f7c600', 250, '#f08a1c', 'Orange', 'Red', 'Yellow'], ['#2467d1', 390, '#f7c600', 540, '#3aa655', 'Green', 'Blue', 'Yellow'], ['#e0262e', 680, '#2467d1', 830, '#7a3fa8', 'Purple', 'Red', 'Blue']]
      .map(([a, x, b, y, m, n, l, r]) => circ(x, 100, 40, a) + circ(y - 30, 100, 40, b) + t((x + y - 30) / 2, 112, '+', { s: 34 }) + arrow((x + y - 30) / 2, 146, (x + y - 30) / 2, 178) + circ((x + y - 30) / 2, 216, 32, m) + t((x + y - 30) / 2, 280, n, { s: 24 }) + t(x, 48, l, { s: 20 }) + t(y - 30, 48, r, { s: 20 })).join('');
  },
  rhythm() {
    return [1, 0.5, 0.5, 1, 1, 0.5, 0.5, 1].reduce((s, v) => { const w = v * 120; return { x: s.x + w + 10, o: s.o + rect(s.x, 90, w, 80, v === 1 ? C.blue : C.red) + t(s.x + w / 2, 142, v === 1 ? 'ta' : 'ti', { c: '#fff' }) }; }, { x: 55, o: '' }).o + t(300, 236, 'ta = long clap', { c: C.blue }) + t(600, 236, 'ti = short clap', { c: C.red });
  },
  melody() {
    const n = ['Sa', 'Re', 'Ga', 'Ma', 'Pa', 'Dha', 'Ni', 'Sa']; const f = [C.red, '#f08a1c', C.yellow, C.green, '#1aa5a5', C.blue, C.purple, C.red];
    return n.map((s, i) => { const h = 50 + i * 24; return rect(66 + i * 97, 262 - h, 88, h, f[i]) + t(110 + i * 97, 246, s, { c: '#fff' }); }).join('') + t(200, 80, 'The notes climb up', { s: 26 });
  },
  word(arg) {
    const p = arg.split(','); const whole = p.pop(); const w = 160; const x0 = 450 - (p.length * w + (p.length - 1) * 50) / 2;
    return p.map((s, i) => rect(x0 + i * (w + 50), 36, w, 90, [C.blue, C.green, C.red][i]) + t(x0 + i * (w + 50) + w / 2, 96, s, { c: '#fff', s: 40 }) + (i ? t(x0 + i * (w + 50) - 25, 94, '+', { s: 36 }) : '')).join('') + arrow(450, 140, 450, 182) + rect(250, 196, 400, 80, C.purple) + t(450, 250, whole, { c: '#fff', s: 40 });
  },
  // ── Class 5 ──
  voices() {
    return [['Riya', 'kicked', 'the ball.', 'Active: Riya does it'], ['The ball', 'was kicked', 'by Riya.', 'Passive: the ball comes first']].map(([a, b, c, n], i) => { const y = 24 + i * 138; return rect(80, y, 200, 72, i ? C.green : C.blue) + rect(296, y, 240, 72, C.red) + rect(552, y, 230, 72, i ? C.blue : C.green) + [[180, a], [416, b], [667, c]].map(([x, v]) => t(x, y + 47, v, { c: '#fff', s: 34 })).join('') + t(80, y + 106, n, { a: 'start', s: 24 }); }).join('');
  },
  factors() {
    const n = (x, y, v, c) => circ(x, y, 36, c) + t(x, y + 12, v, { c: '#fff', s: 34 });
    return line(450, 60, 360, 140) + line(450, 60, 540, 140) + line(360, 140, 290, 232) + line(360, 140, 430, 232) + n(450, 56, 12, C.purple) + n(360, 142, 4, C.blue) + n(540, 142, 3, C.red) + n(290, 236, 2, C.red) + n(430, 236, 2, C.red) + t(620, 90, '12 = 4 × 3', { a: 'start' }) + t(620, 200, '4 = 2 × 2', { a: 'start' }) + t(60, 80, 'Red circles', { a: 'start', c: C.red, s: 24 }) + t(60, 110, 'are prime', { a: 'start', c: C.red, s: 24 });
  },
  decimals() {
    const names = ['Hundreds', 'Tens', 'Ones', 'Tenths', 'Hundredths', 'Thousandths']; const f = [C.purple, C.blue, C.green, C.red, '#f08a1c', '#b0366f']; const v = ['200', '50', '4', '3/10', '7/100', '5/1000'];
    return names.map((n, i) => { const x = 20 + i * 142 + (i > 2 ? 16 : 0); return rect(x, 40, 134, 52, f[i]) + t(x + 67, 74, n, { c: '#fff', s: 21 }) + rect(x, 98, 134, 90, '#fff', `stroke="${f[i]}" stroke-width="4"`) + t(x + 67, 164, [2, 5, 4, 3, 7, 5][i], { s: 58 }) + t(x + 67, 232, v[i], { s: 28, c: f[i] }); }).join('') + circ(450, 180, 9, C.ink) + t(450, 280, '254.375', { s: 34 });
  },
  order() {
    return [['1', 'Brackets', '( )', C.purple], ['2', 'Powers', '3²', C.blue], ['3', 'Multiply, divide', '×  ÷', C.green], ['4', 'Add, subtract', '+  −', C.red]].map(([n, a, b, c], i) => { const x = 24 + i * 220; return rect(x, 60, 190, 170, '#fff', `stroke="${c}" stroke-width="5"`) + circ(x + 95, 60, 30, c) + t(x + 95, 72, n, { c: '#fff', s: 34 }) + t(x + 95, 154, b, { s: 50, c }) + t(x + 95, 206, a, { s: 21 }) + (i < 3 ? arrow(x + 192, 145, x + 218, 145, C.ink, 4) : ''); }).join('');
  },
  percent() {
    let g = ''; for (let i = 0; i < 100; i += 1) g += `<rect x="${60 + (i % 10) * 22}" y="${36 + Math.floor(i / 10) * 22}" width="20" height="20" fill="${i % 10 < 5 && i < 50 ? C.blue : '#e4e1ef'}"/>`;
    return g + t(170, 286, '25 of 100 squares', { s: 22 }) + [['1/4', 'fraction', C.blue], ['0.25', 'decimal', C.green], ['25%', 'percentage', C.red]].map(([v, n, c], i) => { const x = 340 + i * 184; return rect(x, 80, 150, 100, c) + t(x + 75, 146, v, { c: '#fff', s: 46 }) + t(x + 75, 216, n, { s: 24 }) + (i < 2 ? t(x + 167, 142, '=', { s: 38 }) : ''); }).join('');
  },
  volume() {
    const w = '#fff';
    return rect(50, 76, 190, 114, w, `stroke="${C.red}" stroke-width="9"`) + t(145, 142, '6 m by 4 m', { s: 24 }) + t(145, 236, 'Perimeter: 20 m') + `<rect x="350" y="76" width="190" height="114" fill="${C.blue}"/>` + [1, 2, 3, 4, 5].map((i) => line(350 + i * 31.7, 76, 350 + i * 31.7, 190, 2, w)).join('') + [1, 2, 3].map((i) => line(350, 76 + i * 28.5, 540, 76 + i * 28.5, 2, w)).join('') + t(445, 236, 'Area: 24 m²')
      + poly('650,100 790,100 790,200 650,200', '#5fa8ea') + poly('650,100 690,62 830,62 790,100', '#9acbf5') + poly('790,100 830,62 830,162 790,200', C.blue) + t(720, 158, '6 × 4 × 3', { s: 24 }) + t(740, 236, 'Volume: 72 m³');
  },
  clock24() {
    return [['6:00 am', '06:00', C.yellow, 'Morning'], ['1:30 pm', '13:30', C.red, 'Afternoon'], ['6:00 pm', '18:00', C.purple, 'Evening'], ['9:45 pm', '21:45', C.ink, 'Night']].map(([a, b, c, n], i) => { const x = 28 + i * 216; return rect(x, 40, 196, 200, '#fff', `stroke="${c}" stroke-width="5"`) + t(x + 98, 84, n, { s: 24 }) + t(x + 98, 136, a, { s: 34 }) + rect(x + 22, 160, 152, 60, '#22203a') + t(x + 98, 202, b, { s: 38, c: '#8ff0b2' }); }).join('');
  },
  profit() {
    return rect(90, 150, 190, 90, C.blue) + t(185, 204, 'Cost ₹160', { c: '#fff', s: 30 }) + t(185, 272, '20 pens bought') + arrow(310, 190, 400, 190) + rect(430, 150, 190, 90, C.blue) + rect(430, 96, 190, 50, C.green) + t(525, 131, 'Profit ₹40', { c: '#fff', s: 26 }) + t(525, 204, '₹160', { c: '#fff', s: 30 }) + t(525, 272, 'sold for ₹200') + t(760, 150, '200 − 160', { s: 30 }) + t(760, 194, '= 40', { s: 36, c: C.green });
  },
  convert() {
    return [['km', 'm', 0], ['kg', 'g', 1], ['L', 'ml', 2]].map(([a, b, i]) => { const x = 150 + i * 300; const c = [C.blue, C.green, C.red][i]; return circ(x - 72, 140, 46, c) + circ(x + 72, 140, 46, c) + t(x - 72, 153, a, { c: '#fff', s: 36 }) + t(x + 72, 153, b, { c: '#fff', s: 36 }) + `<path d="M${x - 62} 86 Q${x} 30 ${x + 56} 82" fill="none" stroke="${C.ink}" stroke-width="5"/><path d="M${x + 62} 194 Q${x} 250 ${x - 56} 198" fill="none" stroke="${C.ink}" stroke-width="5"/>` + poly(`${x + 64},90 ${x + 58},66 ${x + 40},80`, C.ink) + poly(`${x - 64},190 ${x - 58},214 ${x - 40},200`, C.ink) + t(x, 36, '× 1,000', { s: 24 }) + t(x, 266, '÷ 1,000', { s: 24 }); }).join('');
  },
  round() {
    const x = (v) => 110 + ((v - 48000) / 1000) * 680;
    return line(80, 170, 820, 170, 6) + [48000, 48500, 49000].map((v) => line(x(v), 152, x(v), 188, 6) + t(x(v), 230, comma(v), { s: 32 })).join('') + circ(x(48730), 170, 15, C.red) + t(x(48730), 128, '48,730', { s: 32, c: C.red }) + `<path d="M${x(48730) + 14} 90 Q${x(48880)} 50 ${x(49000) - 6} 130" fill="none" stroke="${C.green}" stroke-width="6"/>` + poly(`${x(49000)},146 ${x(49000) - 18},124 ${x(49000) + 6},120`, C.green);
  },
  net() {
    const q = (x, y, c) => `<rect x="${x}" y="${y}" width="66" height="66" fill="${c}" stroke="#fff" stroke-width="3"/>`;
    return q(130, 20, C.green) + q(64, 86, C.blue) + q(130, 86, C.red) + q(196, 86, C.blue) + q(262, 86, C.red) + q(130, 152, C.green) + t(180, 262, 'Net of a cube') + arrow(360, 120, 430, 120) + poly('470,90 560,90 560,180 470,180', C.red) + poly('470,90 500,60 590,60 560,90', C.green) + poly('560,90 590,60 590,150 560,180', C.blue) + t(530, 262, 'Cube')
      + poly('700,50 760,170 670,170', C.yellow) + poly('700,50 790,140 760,170', '#dba400') + t(730, 262, 'Pyramid') + poly('820,80 850,60 880,150 850,170', '#9d78d6') + poly('820,80 850,170 800,170', C.purple) + t(842, 262, 'Prism', { s: 24 });
  },
  angles() {
    const g = (x, d, n, e) => { const r = (d * Math.PI) / 180; const L = 88; const a = 34; const ex = x + a * Math.cos(r); const ey = 180 - a * Math.sin(r); return `<path d="M${x} 180 L${x + a} 180 A${a} ${a} 0 ${d > 180 ? 1 : 0} 0 ${ex} ${ey} Z" fill="${C.yellow}"/>` + line(x, 180, x + L, 180, 7, C.blue) + line(x, 180, x + L * Math.cos(r), 180 - L * Math.sin(r), 7, C.blue) + t(x + 10, 244 + (d > 180 ? 14 : 0), n) + t(x + 10, 274 + (d > 180 ? 14 : 0), e, { s: 20, w: 400 }); };
    return g(70, 50, 'Acute', 'less than 90°') + g(250, 90, 'Right', '90°') + g(440, 130, 'Obtuse', '90° to 180°') + g(640, 180, 'Straight', '180°') + g(800, 230, 'Reflex', 'more than 180°');
  },
  views3() {
    const cube = (x, y) => poly(`${x},${y} ${x + 50},${y} ${x + 50},${y + 50} ${x},${y + 50}`, '#5fa8ea', 'stroke="#fff" stroke-width="2"') + poly(`${x},${y} ${x + 20},${y - 20} ${x + 70},${y - 20} ${x + 50},${y}`, '#9acbf5', 'stroke="#fff" stroke-width="2"') + poly(`${x + 50},${y} ${x + 70},${y - 20} ${x + 70},${y + 30} ${x + 50},${y + 50}`, C.blue, 'stroke="#fff" stroke-width="2"');
    const sq = (x, y, c) => `<rect x="${x}" y="${y}" width="46" height="46" fill="${c}" stroke="#fff" stroke-width="3"/>`;
    return cube(90, 130) + cube(140, 130) + cube(70, 150) + cube(120, 150) + cube(70, 100) + t(140, 262, 'The solid') + [[330, 150], [376, 150], [330, 104]].map((p) => sq(...p, C.red)).join('') + t(376, 262, 'Front') + [[540, 104], [586, 104], [540, 150], [586, 150]].map((p) => sq(...p, C.green)).join('') + t(586, 262, 'Top') + [[750, 150], [796, 150], [796, 104]].map((p) => sq(...p, C.purple)).join('') + t(796, 262, 'Left side');
  },
  grid() {
    const X = (v) => 210 + v * 48; const Y = (v) => 262 - v * 40; let s = '';
    for (let i = 0; i <= 10; i += 1) s += line(X(i), Y(0), X(i), Y(6), 1.5, '#c4bfd6'); for (let i = 0; i <= 6; i += 1) s += line(X(0), Y(i), X(10), Y(i), 1.5, '#c4bfd6');
    const tri = (dx, dy, c) => poly([[1, 1], [4, 1], [1, 4]].map(([a, b]) => `${X(a + dx)},${Y(b + dy)}`).join(' '), c);
    return s + tri(0, 0, C.blue) + tri(4, 1, C.red) + arrow(X(2), Y(2), X(6), Y(3), C.ink, 5) + t(X(1.9), Y(1) - 14, 'A', { c: '#fff' }) + t(X(5.9), Y(2) - 12, 'B', { c: '#fff' });
  },
  quadrants() {
    const X = (v) => 450 + v * 46; const Y = (v) => 150 - v * 26; let s = '';
    for (let i = -8; i <= 8; i += 1) s += line(X(i), Y(-5), X(i), Y(5), 1.2, '#cfcadf'); for (let i = -5; i <= 5; i += 1) s += line(X(-8), Y(i), X(8), Y(i), 1.2, '#cfcadf');
    return s + line(X(-8), Y(0), X(8), Y(0), 5) + line(X(0), Y(-5), X(0), Y(5), 5) + [[4, 3, C.red], [-5, 2, C.blue], [-3, -4, C.green], [6, -2, C.purple]].map(([a, b, c]) => circ(X(a), Y(b), 11, c) + t(X(a) + 18, Y(b) - 8, `(${a}, ${b})`.replace(/-/g, '−'), { a: 'start', c, s: 25 })).join('');
  },
  intervals() {
    return [['10 to 19', 4, C.blue], ['20 to 29', 7, C.green], ['30 to 39', 5, C.yellow], ['40 to 49', 2, C.red]].map(([n, v, c], i) => `<rect x="${200 + i * 130}" y="${236 - v * 27}" width="128" height="${v * 27}" fill="${c}"/>` + t(264 + i * 130, 226 - v * 27, v) + t(264 + i * 130, 270, n, { s: 24 })).join('') + line(190, 238, 730, 238, 5) + t(100, 150, 'How many', { s: 22 }) + t(100, 178, 'children', { s: 22 });
  },
  linepie() {
    const v = [2, 4, 3, 6, 7]; const p = v.map((y, i) => [80 + i * 80, 220 - y * 24]);
    return line(60, 30, 60, 226, 4) + line(60, 226, 430, 226, 4) + p.slice(1).map((q, i) => line(...p[i], ...q, 6, C.blue)).join('') + p.map((q, i) => circ(q[0], q[1], 9, C.red) + t(q[0], 256, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'][i], { s: 20 })).join('') + t(245, 288, 'Line graph', { s: 24 })
      + circ(620, 130, 100, C.green) + `<path d="M620 130 L620 30 A100 100 0 0 1 720 130 Z" fill="${C.red}"/><path d="M620 130 L520 130 A100 100 0 0 1 620 30 Z" fill="${C.green}"/><path d="M620 130 L720 130 A100 100 0 0 1 620 230 Z" fill="${C.yellow}"/>` + t(740, 80, 'Bus: 1/4', { a: 'start', s: 23, c: C.red }) + t(740, 220, 'Walk: 1/2', { a: 'start', s: 23, c: C.green }) + t(740, 150, 'Car: 1/4', { a: 'start', s: 23, c: '#a87b00' }) + t(620, 270, 'Pie chart', { s: 24 });
  },
  mean() {
    return [4, 6, 7, 9, 9].map((v, i) => circ(170 + i * 140, 70, 40, i === 2 ? C.red : i > 2 ? C.green : C.blue) + t(170 + i * 140, 84, v, { c: '#fff', s: 40 })).join('') + [['Mean', '35 ÷ 5 = 7', C.blue], ['Median', 'middle: 7', C.red], ['Mode', 'most often: 9', C.green], ['Range', '9 − 4 = 5', C.purple]].map(([n, e, c], i) => { const x = 28 + i * 216; return rect(x, 150, 196, 110, '#fff', `stroke="${c}" stroke-width="5"`) + t(x + 98, 194, n, { c }) + t(x + 98, 236, e, { s: 24 }); }).join('');
  },
  bag() {
    const b = [C.red, C.red, C.blue, C.red, C.green, C.blue, C.red, C.blue, C.red, C.green];
    return `<path d="M120 60 H380 L410 270 H90 Z" fill="#f3e4cf" stroke="${C.ink}" stroke-width="6" stroke-linejoin="round"/>` + b.map((c, i) => circ(150 + (i % 5) * 50, 150 + Math.floor(i / 5) * 62, 23, c)).join('') + [['Red', '5/10', C.red], ['Blue', '3/10', C.blue], ['Green', '2/10', C.green]].map(([n, v, c], i) => circ(520, 76 + i * 78, 22, c) + t(560, 86 + i * 78, `${n}: ${v}`, { a: 'start', s: 36 })).join('');
  },
  matches() {
    const m = (a, b, c, d) => line(a, b, c, d, 9, '#d9a25f') + circ(a, b, 8, C.red);
    const sq = (x, n) => { let s = ''; for (let i = 0; i < n; i += 1) s += m(x + i * 74 + 8, 80, x + i * 74 + 66, 80) + m(x + i * 74 + 8, 156, x + i * 74 + 66, 156) + m(x + i * 74, 90, x + i * 74, 146); return s + m(x + n * 74, 90, x + n * 74, 146); };
    return sq(70, 1) + sq(260, 2) + sq(530, 3) + t(107, 216, '4') + t(334, 216, '7') + t(641, 216, '10') + t(450, 268, 'Rule: 3 × squares + 1', { c: C.purple });
  },
  solve() {
    return [['3n + 5 = 26', '', C.blue], ['3n = 21', 'take 5 from both sides', C.green], ['n = 7', 'divide both sides by 3', C.red]].map(([e, w, c], i) => rect(90, 24 + i * 90, 300, 68, c) + t(240, 70 + i * 90, e, { c: '#fff', s: 38 }) + t(430, 68 + i * 90, w, { a: 'start', s: 26 }) + (i ? '' : t(430, 68, 'the equation', { a: 'start', s: 26 }))).join('');
  },
  taxi() {
    const X = (v) => 150 + v * 58; const Y = (v) => 236 - v * 0.82;
    return [0, 50, 100, 150, 200].map((v) => line(X(0), Y(v), X(10), Y(v), 1.5, '#c4bfd6') + t(138, Y(v) + 8, `₹${v}`, { a: 'end', s: 21 })).join('') + line(X(0), Y(0), X(10), Y(0), 4) + line(X(0), Y(0), X(0), Y(220), 4) + line(X(0), Y(50), X(10), Y(200), 7, C.red) + [0, 2, 4, 6, 8, 10].map((v) => circ(X(v), Y(50 + 15 * v), 8, C.blue) + t(X(v), 264, v, { s: 21 })).join('') + t(X(5), 292, 'Distance in km', { s: 21 }) + t(800, 140, '50 + 15 × d', { s: 26, c: C.red });
  },
  cell() {
    const L = (x1, y1, y2, s) => line(x1, y1, 560, y2, 3) + t(572, y2 + 9, s, { a: 'start', s: 25 });
    return `<rect x="110" y="24" width="330" height="250" rx="26" fill="#cfeac3" stroke="#3f8f46" stroke-width="14"/><rect x="128" y="42" width="294" height="214" rx="16" fill="#e9f7df" stroke="#7ab648" stroke-width="4"/><rect x="230" y="110" width="150" height="110" rx="24" fill="#bfe3f5"/>` + circ(186, 100, 34, C.purple) + [[170, 200], [270, 76], [350, 76], [396, 240], [220, 240]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="22" ry="11" fill="#2f9e5b"/>`).join('')
      + L(442, 60, 40, 'Cell wall: gives shape') + L(214, 96, 100, 'Nucleus: controls the cell') + L(370, 160, 160, 'Vacuole: stores water') + L(414, 240, 220, 'Chloroplast: makes food');
  },
  photo() {
    return circ(110, 80, 48, C.yellow) + t(110, 160, 'Sunlight') + arrow(172, 96, 318, 128, '#f08a1c') + `<path d="M330 160 Q430 40 590 90 Q560 230 400 220 Q350 210 330 160Z" fill="#3aa35c"/><path d="M345 168 Q450 150 575 98" stroke="#fff" stroke-width="5" fill="none"/>` + arrow(190, 236, 340, 196, C.blue) + t(110, 246, 'Water') + arrow(450, 282, 450, 228, C.ink) + t(330, 292, 'Carbon dioxide', { s: 24 }) + arrow(596, 130, 700, 100, C.red) + t(712, 104, 'Sugar (food)', { a: 'start' }) + arrow(580, 180, 700, 206, C.purple) + t(712, 216, 'Oxygen', { a: 'start' });
  },
  web() {
    const n = { Grass: [130, 240], Grain: [440, 250], Rabbit: [130, 140], Grasshopper: [340, 150], Mouse: [570, 170], Fox: [150, 40], Frog: [390, 50], Owl: [640, 40], Snake: [780, 130] }; const b = Object.entries(n);
    const e = [['Grass', 'Rabbit'], ['Grass', 'Grasshopper'], ['Grain', 'Mouse'], ['Grain', 'Grasshopper'], ['Rabbit', 'Fox'], ['Mouse', 'Fox'], ['Grasshopper', 'Frog'], ['Mouse', 'Owl'], ['Mouse', 'Snake'], ['Frog', 'Snake'], ['Rabbit', 'Owl']];
    return e.map(([p, q]) => { const [a, c] = n[p]; const [d, f] = n[q]; const L = Math.hypot(d - a, f - c); return arrow(a + ((d - a) * 34) / L, c + ((f - c) * 30) / L, d - ((d - a) * 46) / L, f - ((f - c) * 34) / L, '#8d88a6', 3); }).join('') + b.map(([k, [x, y]], i) => rect(x - (k.length * 7 + 18), y - 22, k.length * 14 + 36, 44, i < 2 ? C.green : i < 5 ? C.blue : C.red) + t(x, y + 8, k, { c: '#fff', s: 23 })).join('');
  },
  tug() {
    const man = (x, c, d) => circ(x, 104, 18, c) + line(x, 122, x - d * 14, 176, 12, c) + line(x - d * 14, 176, x + d * 12, 220, 10, c) + line(x - d * 14, 176, x - d * 40, 220, 10, c) + line(x - d * 2, 138, x + d * 34, 150, 9, c);
    return line(90, 150, 810, 150, 8, '#b98555') + [330, 250, 170].map((x) => man(x, C.blue, 1)).join('') + [570, 650, 730].map((x) => man(x, C.red, -1)).join('') + line(450, 120, 450, 184, 6, C.green) + arrow(300, 54, 120, 54, C.blue, 12) + arrow(600, 54, 740, 54, C.red, 8) + t(210, 270, 'Team A: 450 N', { c: C.blue }) + t(690, 270, 'Team B: 420 N', { c: C.red }) + t(450, 270, '30 N left over', { s: 23 });
  },
  bulb() {
    return rect(40, 90, 230, 100, C.purple) + t(155, 134, '60 J', { c: '#fff', s: 38 }) + t(155, 170, 'electrical', { c: '#fff', s: 23 }) + arrow(284, 140, 364, 140) + circ(450, 124, 66, C.yellow) + rect(422, 184, 56, 44, '#8d88a6') + t(450, 268, 'Bulb') + arrow(536, 110, 620, 76, '#f08a1c') + arrow(536, 158, 620, 206, C.red) + rect(636, 34, 220, 76, '#f08a1c') + t(746, 82, 'Light energy', { c: '#fff' }) + rect(636, 172, 220, 76, C.red) + t(746, 220, 'Heat energy', { c: '#fff' }) + t(746, 150, 'Together: 60 J', { s: 24 });
  },
  lever() {
    return poly('300,150 346,240 254,240', C.ink) + `<g transform="rotate(-4 300 146)">` + rect(150, 138, 660, 16, '#b98555') + '</g>' + rect(152, 70, 96, 84, C.purple) + t(200, 122, 'Load', { c: '#fff', s: 26 }) + arrow(780, 34, 780, 98, C.red, 10) + t(700, 60, 'Effort', { c: C.red }) + t(300, 274, 'Fulcrum') + line(300, 196, 200, 196, 3) + t(200, 228, 'short', { s: 22 }) + line(360, 196, 780, 196, 3) + t(580, 228, 'long', { s: 22 });
  },
  eclipse() {
    return `<rect width="900" height="300" fill="#14133a"/>` + poly('130,44 520,112 700,136 700,146 520,168 130,236', '#ffe79a', 'opacity=".25"') + circ(130, 140, 96, C.yellow) + poly('520,112 720,138 720,142 520,168', '#000', 'opacity=".55"') + circ(520, 140, 28, '#c9c9d6') + circ(760, 140, 52, C.blue) + `<path d="M735 112q22-14 40 4q-4 22-24 20z M748 160q24-6 30 14q-14 12-26 4z" fill="#3aa35c"/>` + [[130, 'Sun'], [520, 'Moon'], [760, 'Earth']].map(([x, s]) => t(x, 276, s, { c: '#fff' })).join('') + t(560, 44, 'Not to scale', { s: 19, w: 400, c: '#fff' });
  },
  greenhouse() {
    return `<rect y="220" width="900" height="80" fill="#3aa35c"/>` + circ(90, 66, 44, C.yellow) + `<path d="M20 120 Q450 10 880 120" fill="none" stroke="#b9c7d6" stroke-width="34" opacity=".9"/>` + t(480, 74, 'Greenhouse gases', { s: 25 }) + arrow(150, 90, 330, 216, '#f08a1c', 9) + t(170, 190, 'Sunlight', { s: 25 }) + arrow(420, 214, 470, 106, C.red) + arrow(520, 106, 590, 210, C.red) + arrow(660, 214, 740, 20, C.red) + t(630, 262, 'The Earth gets warm', { c: '#fff' }) + t(760, 180, 'Some heat', { a: 'start', s: 22 }) + t(760, 206, 'escapes', { a: 'start', s: 22 });
  },
  supply() {
    return [['Many mangoes', 6, 'Price goes down', C.green, 1], ['Few mangoes', 2, 'Price goes up', C.red, 0]].map(([n, k, p, c, d], i) => { const x = 40 + i * 430; let s = rect(x, 30, 390, 240, '#fff', `stroke="${c}" stroke-width="5"`); for (let j = 0; j < k; j += 1) s += `<ellipse cx="${x + 60 + (j % 3) * 66}" cy="${100 + Math.floor(j / 3) * 56}" rx="26" ry="20" fill="${C.yellow}"/><path d="M${x + 60 + (j % 3) * 66} ${80 + Math.floor(j / 3) * 56}q8-14 20-10" stroke="${C.green}" stroke-width="6" fill="none"/>`; return s + (d ? arrow(x + 320, 76, x + 320, 180, c, 6) : arrow(x + 320, 180, x + 320, 76, c, 6)) + t(x + 130, 214, n, { s: 26 }) + t(x + 195, 252, p, { c }); }).join('');
  },
  iceberg() {
    return `<rect y="110" width="900" height="190" fill="#a9d8f2"/>` + poly('450,16 540,110 360,110', '#f4fbff', `stroke="${C.blue}" stroke-width="4"`) + poly('320,110 580,110 660,190 560,286 370,290 250,200', '#d8effb', `stroke="${C.blue}" stroke-width="4"`) + t(570, 56, 'We see: food, clothes, music', { a: 'start', s: 21 }) + t(450, 160, 'Beliefs', { s: 26 }) + t(450, 204, 'Values', { s: 26 }) + t(450, 248, 'Ideas of respect', { s: 26 }) + t(690, 200, 'We do not see', { a: 'start', s: 22 }) + t(690, 228, 'these at once', { a: 'start', s: 22 });
  },
  timeline() {
    const x = (v) => 470 + v * 0.125;
    return line(40, 150, 860, 150, 7) + [[-3000, '3000 BCE', C.red], [-1500, '1500 BCE', C.red], [0, '1 CE', C.ink], [1500, '1500 CE', C.blue], [2026, '', C.blue]].filter((q) => q[1]).map(([v, n, c]) => circ(x(v), 150, 14, c) + t(x(v), 112, n, { s: 26 })).join('') + arrow(820, 150, 868, 150) + t(230, 210, 'BCE: count down to 1', { c: C.red, s: 25 }) + t(670, 210, 'CE: count up from 1', { c: C.blue, s: 25 });
  },
  landuse() {
    const s = [['Farms', 45, C.yellow, 4], ['Forest', 30, C.green, 1], ['Built up', 25, C.red, 1]]; let x = 60;
    return s.map(([n, v, c]) => { const w = v * 7.8; const o = `<rect x="${x}" y="70" width="${w}" height="110" fill="${c}"/>` + t(x + w / 2, 140, `${v}%`, { c: c === C.yellow ? C.ink : '#fff', s: 44 }) + t(x + w / 2, 222, n); x += w; return o; }).join('') + t(450, 270, 'The whole district is 100%', { s: 24 });
  },
  perspective() {
    return `<rect width="900" height="130" fill="#cfe8f7"/><rect y="130" width="900" height="170" fill="#a9d69a"/>` + poly('450,130 640,300 260,300', '#77738c') + [[450, 160, 5], [450, 195, 8], [450, 250, 13]].map(([x, y, w]) => poly(`${x - w / 3},${y} ${x + w / 3},${y} ${x + w / 2},${y + w * 2} ${x - w / 2},${y + w * 2}`, '#fff')).join('') + [[380, 24], [300, 48], [170, 90]].map(([x, h]) => rect(x - h / 14, 135 + h * 0.5 - h * 0.3, h / 7, h * 0.9, '#8a5a32') + circ(x, 130 + h * 0.2, h * 0.42, C.green)).join('') + circ(450, 130, 8, C.red) + t(560, 100, 'Vanishing point', { a: 'start', s: 24, c: C.red }) + line(552, 94, 462, 126, 3, C.red);
  },
  warmcool() {
    return [['Warm: happy, busy, hot', ['#d7263d', '#f46036', '#f9a620', '#ffd23f'], 40], ['Cool: calm, quiet, cold', ['#1b998b', '#2a7fd4', '#4353b8', '#6f42a8'], 470]].map(([n, c, x]) => c.map((f, i) => `<rect x="${x + i * 97}" y="50" width="97" height="140" fill="${f}"/>`).join('') + t(x + 194, 240, n)).join('');
  },
  prints() {
    return [['Relief', 'ink on the raised part'], ['Stencil', 'ink through the hole'], ['Single print', 'only one copy']].map(([n, d], i) => { const x = 40 + i * 290; const base = rect(x, 40, 240, 140, '#fff', `stroke="${C.ink}" stroke-width="4"`); const art = [`<rect x="${x + 30}" y="130" width="180" height="24" fill="#b98555"/>` + [30, 100, 170].map((k) => `<rect x="${x + k}" y="92" width="40" height="40" fill="#b98555"/><rect x="${x + k}" y="82" width="40" height="12" fill="${C.red}"/>`).join(''), `<rect x="${x + 30}" y="60" width="180" height="100" fill="#d9d4e8"/>` + circ(x + 120, 110, 34, C.blue), `<path d="M${x + 40} 140 q40 -90 80 -20 t80 -40" stroke="${C.green}" stroke-width="16" fill="none" stroke-linecap="round"/>`][i]; return base + art + t(x + 120, 224, n) + t(x + 120, 256, d, { s: 22, w: 400 }); }).join('');
  },
  harmony() {
    const w = (y, c, k) => `<path d="M170 ${y} C 260 ${y - k}, 340 ${y + k}, 430 ${y} S 600 ${y - k}, 690 ${y} S 790 ${y + 10}, 820 ${y}" fill="none" stroke="${c}" stroke-width="12" stroke-linecap="round"/>`;
    return w(90, C.red, 50) + w(180, C.blue, 50) + t(90, 98, 'Part 1', { c: C.red }) + t(90, 188, 'Part 2', { c: C.blue }) + t(490, 266, 'Different notes at the same time');
  },
  notes() {
    const head = (x, f) => `<ellipse cx="${x}" cy="150" rx="20" ry="15" fill="${f ? C.ink : '#fff'}" stroke="${C.ink}" stroke-width="6" transform="rotate(-18 ${x} 150)"/>`; const stem = (x) => line(x + 19, 144, x + 19, 66, 6);
    return head(130, 0) + t(130, 214, 'Whole note') + t(130, 248, '4 beats', { c: C.red }) + head(340, 0) + stem(340) + t(340, 214, 'Half note') + t(340, 248, '2 beats', { c: C.red }) + head(550, 1) + stem(550) + t(550, 214, 'Quarter note') + t(550, 248, '1 beat', { c: C.red }) + head(735, 1) + stem(735) + head(805, 1) + stem(805) + line(754, 68, 824, 68, 14) + t(772, 214, 'Two eighths') + t(772, 248, '1 beat together', { c: C.red });
  },
  stage() {
    const c = [['Upstage right', C.purple], ['Upstage centre', C.purple], ['Upstage left', C.purple], ['Downstage right', C.blue], ['Downstage centre', C.blue], ['Downstage left', C.blue]];
    return c.map(([n, f], i) => { const x = 90 + (i % 3) * 242; const y = 20 + Math.floor(i / 3) * 92; return rect(x, y, 236, 86, f) + t(x + 118, y + 52, n, { c: '#fff', s: 24 }); }).join('') + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => circ(150 + i * 66, 236, 15, C.yellow)).join('') + t(450, 286, 'Audience');
  },
  sheet() {
    const r = [['', 'A', 'B'], ['1', 'Item', 'Cost'], ['2', 'Paper', '40'], ['3', 'Glue', '25'], ['4', 'Total', '65']];
    return r.map((q, i) => q.map((v, j) => { const w = [60, 220, 220][j]; const x = [60, 120, 340][j]; return `<rect x="${x}" y="${20 + i * 50}" width="${w}" height="50" fill="${!i || !j ? '#dcd8ea' : i === 4 ? '#d3f0dd' : '#fff'}" stroke="#8d88a6" stroke-width="2"/>` + t(x + w / 2, 54 + i * 50, v, { s: 25 }); }).join('')).join('') + arrow(690, 178, 566, 238, C.red) + t(710, 130, '= SUM(B2:B3)', { s: 28, c: C.red }) + t(710, 162, 'adds 40 and 25', { s: 23 });
  },
  // ── Fractions, symmetry, powers, ratio, circles; Units of Inquiry ──
  fractions(arg) {
    const f = arg.split(',').map((x) => x.split('/').map(Number)); const h = f.length > 1 ? 62 : 110;
    return f.map(([a, b], r) => { const y = 24 + r * 86; let o = ''; for (let i = 0; i < b; i += 1) o += `<rect x="${220 + (i * 600) / b}" y="${y}" width="${600 / b}" height="${h}" fill="${i < a ? C.blue : '#fff'}" stroke="${C.ink}" stroke-width="4"/>`; return o + t(120, y + h / 2 + 16, `${a}/${b}`, { s: 46, c: C.blue }); }).join('') + (f.length > 1 ? '' : t(520, 190, `${f[0][0]} of ${f[0][1]} equal parts are coloured`));
  },
  hundred() {
    const sq = (x, n, c) => { let o = ''; for (let i = 0; i < 100; i += 1) o += `<rect x="${x + Math.floor(i / 10) * 20}" y="${24 + (i % 10) * 20}" width="18" height="18" fill="${i < n ? c : '#e4e1ef'}"/>`; return o; };
    return sq(60, 10, C.red) + t(290, 100, '0.1', { a: 'start', s: 46, c: C.red }) + t(290, 146, '1 tenth', { a: 'start' }) + t(290, 182, '10 squares', { a: 'start', s: 23, w: 400 }) + sq(500, 1, C.blue) + t(730, 100, '0.01', { a: 'start', s: 46, c: C.blue }) + t(730, 146, '1 hundredth', { a: 'start', s: 25 }) + t(730, 182, '1 square', { a: 'start', s: 23, w: 400 });
  },
  turns() {
    return [['Quarter turn', '90°', 'M{x} 130 L{x} 50 A80 80 0 0 1 {r} 130 Z'], ['Half turn', '180°', 'M{x} 130 L{x} 50 A80 80 0 0 1 {x} 210 Z'], ['Full turn', '360°', '']].map(([n, d, p], i) => { const x = 150 + i * 300; return circ(x, 130, 80, p ? '#fff' : C.yellow, `stroke="${C.ink}" stroke-width="4"`) + (p ? `<path d="${p.replace(/\{x\}/g, x).replace('{r}', x + 80)}" fill="${C.yellow}" stroke="${C.ink}" stroke-width="4"/>` : line(x, 130, x, 50, 4)) + t(x, 250, n) + t(x, 284, d, { c: C.red }); }).join('');
  },
  plane() {
    return `<path d="M250 150 Q270 118 340 118 H560 Q640 120 668 150 Q640 178 560 178 H330 Q270 178 250 150Z" fill="#dfe8f5" stroke="${C.ink}" stroke-width="4"/>` + poly('270,122 240,66 290,66 340,118', C.blue) + poly('400,152 350,206 420,206 520,152', C.blue) + [0, 1, 2, 3, 4].map((i) => circ(420 + i * 36, 136, 7, C.ink)).join('') + arrow(450, 108, 450, 34, C.green, 9) + arrow(560, 188, 560, 262, C.red, 9) + arrow(684, 150, 780, 150, C.purple, 9) + arrow(230, 150, 134, 150, '#f08a1c', 9) + t(480, 48, 'Lift', { a: 'start', c: C.green }) + t(590, 252, 'Weight', { a: 'start', c: C.red }) + t(746, 116, 'Thrust', { c: C.purple }) + t(170, 116, 'Drag', { c: '#c46a0c' });
  },
  budget() {
    let x = 60; return [['Needs', 50, C.blue], ['Wants', 30, C.red], ['Savings', 20, C.green]].map(([n, v, c]) => { const w = v * 7.8; const o = `<rect x="${x}" y="60" width="${w}" height="110" fill="${c}" stroke="#fff" stroke-width="4"/>` + t(x + w / 2, 130, `${v}%`, { c: '#fff', s: 44 }) + t(x + w / 2, 214, n); x += w; return o; }).join('') + t(450, 270, 'All the income: 100%', { s: 24 });
  },
  squares() {
    let x = 60; return [2, 3, 4, 5].map((n, k) => { let o = ''; for (let i = 0; i < n * n; i += 1) o += `<rect x="${x + (i % n) * 34}" y="${204 - Math.floor(i / n) * 34 - 34}" width="31" height="31" fill="${[C.red, C.green, C.blue, C.purple][k]}"/>`; o += t(x + n * 17, 250, `${n}² = ${n * n}`, { s: 32 }); x += n * 34 + 105; return o; }).join('');
  },
  ratio() {
    return [0, 1, 2, 3].map((i) => rect(90 + i * 110, 70, 96, 96, i ? C.yellow : C.red)).join('') + t(138, 212, '1') + t(358, 212, '3') + t(248, 212, ':') + arrow(540, 118, 610, 118) + circ(720, 118, 66, '#f08a1c') + t(720, 220, 'Orange paint') + t(300, 262, '1 part red to 3 parts yellow', { s: 24 });
  },
  circle() {
    return circ(300, 145, 112, '#eaf2fd', `stroke="${C.blue}" stroke-width="7"`) + line(188, 145, 412, 145, 6, C.green) + line(300, 145, 356, 48, 6, C.red) + circ(300, 145, 8, C.ink) + t(480, 80, 'Radius: centre to edge', { a: 'start', c: C.red }) + t(480, 144, 'Diameter: all the way across', { a: 'start', c: C.green }) + t(480, 208, 'Circumference: the way around', { a: 'start', c: C.blue });
  },
  bearing() {
    const p = (d, r) => [300 + r * Math.sin((d * Math.PI) / 180), 150 - r * Math.cos((d * Math.PI) / 180)];
    return circ(300, 150, 92, '#fff', `stroke="${C.ink}" stroke-width="5"`) + [[0, '000°'], [90, '090°'], [180, '180°'], [270, '270°']].map(([d, n]) => line(...p(d, 80), ...p(d, 92), 6) + t(p(d, 128)[0], p(d, 118)[1] + 9, n, { s: 25 })).join('') + `<path d="M300 150 L300 100 A50 50 0 0 1 ${p(45, 50).join(' ')} Z" fill="${C.yellow}"/>` + line(300, 150, 300, 66, 5, C.blue) + arrow(300, 150, ...p(45, 86), C.red, 6) + t(520, 110, 'Start at north.', { a: 'start' }) + t(520, 152, 'Turn clockwise.', { a: 'start' }) + t(520, 206, 'This bearing is 045°.', { a: 'start', c: C.red });
  },
};

module.exports = { D, C, text: t, arrow };
