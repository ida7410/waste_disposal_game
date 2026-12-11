// Kitchen sink with tap, drawn in code. The tap sits on the left so the
// `.stream` (shown while pouring) falls from where a tipped container's
// mouth ends up when it's docked over the basin.
const LINE = '#2b3442';
const O = `stroke="${LINE}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"`;

// The sink in scene units (docs/design/binday-target.html): the box is 128 x 110 units from (164, 60); the basin foot
// sits on the counter line at y 170. The spout ends at x 222 and the streams fall from there.
export function sinkSvg() {
  return `<svg viewBox="164 60 128 110" aria-hidden="true" focusable="false">
    <path d="M190 104 V74 a10 10 0 0 1 10 -10 h14 a8 8 0 0 1 8 8 v8" fill="none" stroke="#8a96a3" stroke-width="7" stroke-linecap="round"/>
    <rect class="stream" x="218" y="80" width="8" height="32" rx="4" fill="#4ea3ea"/>
    <rect class="tap-stream" x="218" y="80" width="8" height="32" rx="4" fill="#8cc8f2"/>
    <path d="M172 112h112l-10 58h-92z" fill="#d9dfe6" ${O}/>
    <rect x="166" y="104" width="124" height="8" rx="2" fill="#e8ecf0" ${O}/>
    <ellipse cx="228" cy="150" rx="9" ry="3.5" fill="#5b5d70"/>
  </svg>`;
}
