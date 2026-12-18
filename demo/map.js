// The bike app's map for the demo (SPEC 16.7, Ida's pick 5a): drawn here, with made-up streets and station pins,
// so the demo needs no map service. Returns one SVG string sized 390 x 844 (the phone's screen).
// The bike app's greens (Ida's pick 1a: copy the layout and greens). Also set in demo.css as --bike-green(-dark).
const GREEN = '#2d5e2e';
const GREEN_DARK = '#1e4620';

const STREETS = [
  // [x1, y1, x2, y2, width, name, name x, name y, angle]
  [-20, 150, 420, 60, 22, 'Birch St', 230, 108, -12],
  [-20, 400, 420, 300, 22, 'Cedar Ave', 120, 372, -14],
  [-20, 660, 420, 560, 26, 'Market St W', 90, 640, -13],
  [70, -20, 150, 870, 18, 'Willow St', 0, 0, 0],
  [260, -20, 330, 870, 18, 'Harbour St', 0, 0, 0],
  [-20, 260, 420, 190, 10, '', 0, 0, 0],
  [-20, 520, 420, 440, 10, '', 0, 0, 0],
  [-20, 790, 420, 700, 12, 'Lakeview Rd', 250, 735, -13],
];
const PINS = [[250, 92, 5], [300, 170, 14], [190, 248, 28], [40, 420, 5], [250, 455, 61], [150, 605, 25], [170, 712, 11], [330, 724, 15]];

const bike = (cx, cy) =>
  `<g fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="${cx - 5}" cy="${cy + 2.5}" r="3.4"/><circle cx="${cx + 5}" cy="${cy + 2.5}" r="3.4"/>
    <path d="M${cx - 5} ${cy + 2.5} l3 -6 h5 l2 6 M${cx - 2} ${cy - 3.5} l3 6 M${cx + 3} ${cy - 5} h2"/></g>`;

const pin = ([x, y, n]) => {
  const w = n > 9 ? 70 : 60;
  return `<g class="pin">
    <path d="M${x + 22} ${y + 34} l6 7 l6 -7" fill="${GREEN}"/>
    <rect x="${x}" y="${y}" width="${w}" height="36" rx="18" fill="${GREEN}"/>
    <circle cx="${x + 18}" cy="${y + 18}" r="15" fill="${GREEN_DARK}"/>
    ${bike(x + 18, y + 17)}
    <text x="${x + 40}" y="${y + 25}" fill="#fff" font-size="18" font-weight="700">${n}</text></g>`;
};

export function mapSvg() {
  const roads = STREETS.map(([x1, y1, x2, y2, w]) =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#fff" stroke-width="${w}" stroke-linecap="round"/>`).join('');
  const names = STREETS.filter((s) => s[5] && s[6]).map(([, , , , , name, x, y, a]) =>
    `<text x="${x}" y="${y}" transform="rotate(${a} ${x} ${y})" fill="#8a8f96" font-size="16" letter-spacing=".5">${name}</text>`).join('');
  return `<svg viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" font-family="system-ui, sans-serif">
    <rect width="390" height="844" fill="#efefed"/>
    <path d="M150 470 L270 440 L290 560 L170 590 Z" fill="#e2e2df"/>
    <path d="M160 480 L250 458 L262 520 L176 545 Z" fill="#cfe5b4"/>
    <path d="M10 700 L120 676 L132 740 L20 770 Z" fill="#cfe5b4"/>
    <path d="M300 330 L370 316 L380 380 L310 394 Z" fill="#cfe5b4"/>
    <rect x="200" y="540" width="44" height="26" rx="3" fill="#a9d4f2" transform="rotate(-13 222 553)"/>
    ${roads}
    <path d="M140 -10 L118 380 L104 640 L118 700 L400 610" fill="none" stroke="${GREEN}" stroke-width="5" stroke-linejoin="round"/>
    <text x="112" y="560" transform="rotate(-86 112 560)" fill="#8a8f96" font-size="16">Willow St</text>
    <text x="300" y="460" transform="rotate(80 300 460)" fill="#8a8f96" font-size="16">Harbour St</text>
    ${names}
    <text x="168" y="512" fill="#7b8088" font-size="14">Town Square</text>
    ${PINS.map(pin).join('')}
  </svg>`;
}
