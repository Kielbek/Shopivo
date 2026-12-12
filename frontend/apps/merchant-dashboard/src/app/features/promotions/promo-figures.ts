import type { ArtStyle } from './occasions';

/**
 * The illustration of each occasion (Santa for Mikołajki, a heart for Walentynki, grandparents for Dzień Babci
 * i Dziadka…). Flat vector drawings in a 400×400 box, coloured from the occasion's style so each graphic stays one
 * palette; promo-art scales and places them beside the discount.
 */
export type Figure =
  | 'santa' | 'tree' | 'gifts' | 'snowman' | 'grandparents' | 'heart' | 'tulips' | 'sprout' | 'easter' | 'grill'
  | 'roses' | 'balloons' | 'shirt' | 'beach' | 'backpack' | 'gamepad' | 'pumpkin' | 'single_bag' | 'bags' | 'tag'
  | 'laptop' | 'calendar' | 'stopwatch' | 'cake' | 'cart';

const SKIN = '#f3cba9';
const SKIN_SHADE = '#e7b48f';
const WHITE = '#ffffff';
const FONT = `'Inter','Helvetica Neue',Helvetica,Arial,sans-serif`;

/** Heart in a 100×100 box. */
const HEART = 'M50 88 C20 66 4 50 4 31 C4 16 16 6 29 6 C39 6 46 12 50 20 C54 12 61 6 71 6 C84 6 96 16 96 31 C96 50 80 66 50 88Z';
const heart = (x: number, y: number, size: number, fill: string, extra = '') =>
  `<path transform="translate(${x} ${y}) scale(${size / 100})" d="${HEART}" fill="${fill}" ${extra}/>`;

const star = (cx: number, cy: number, r: number, fill: string) => {
  const p: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (Math.PI / 5) * i, rr = i % 2 ? r * 0.45 : r;
    p.push(`${Math.round((cx + Math.cos(a) * rr) * 10) / 10},${Math.round((cy + Math.sin(a) * rr) * 10) / 10}`);
  }
  return `<polygon points="${p.join(' ')}" fill="${fill}"/>`;
};

const sparkle = (cx: number, cy: number, r: number, fill: string, opacity = 1) =>
  `<path d="M${cx} ${cy - r} Q${cx + r * 0.18} ${cy - r * 0.18} ${cx + r} ${cy} Q${cx + r * 0.18} ${cy + r * 0.18} ${cx} ${cy + r} Q${cx - r * 0.18} ${cy + r * 0.18} ${cx - r} ${cy} Q${cx - r * 0.18} ${cy - r * 0.18} ${cx} ${cy - r}Z" fill="${fill}" opacity="${opacity}"/>`;

const DRAW: Record<Figure, (s: ArtStyle) => string> = {
  // Mikołajki: Santa's portrait
  santa: (s) => {
    const red = s.accent, dark = s.ink;
    return [
      `<path d="M78 400 C80 318 132 292 200 290 C268 292 320 318 322 400Z" fill="${red}"/>`,
      `<path d="M178 292 H222 V400 H178Z" fill="${WHITE}" opacity=".95"/>`,
      `<circle cx="200" cy="332" r="6" fill="${dark}" opacity=".5"/><circle cx="200" cy="366" r="6" fill="${dark}" opacity=".5"/>`,
      `<circle cx="134" cy="214" r="14" fill="${SKIN_SHADE}"/><circle cx="266" cy="214" r="14" fill="${SKIN_SHADE}"/>`,
      `<circle cx="200" cy="210" r="66" fill="${SKIN}"/>`,
      // Beard
      `<path d="M128 206 C118 300 158 368 200 376 C242 368 282 300 272 206 C258 246 236 254 200 254 C164 254 142 246 128 206Z" fill="${WHITE}"/>`,
      `<path d="M150 300 C162 330 180 346 200 350 C220 346 238 330 250 300" stroke="#e6e1dc" stroke-width="5" fill="none" stroke-linecap="round"/>`,
      `<circle cx="166" cy="226" r="13" fill="#f2a3a0" opacity=".7"/><circle cx="234" cy="226" r="13" fill="#f2a3a0" opacity=".7"/>`,
      `<ellipse cx="177" cy="204" rx="6" ry="8" fill="${dark}"/><ellipse cx="223" cy="204" rx="6" ry="8" fill="${dark}"/>`,
      `<path d="M163 186 Q177 176 190 186 M210 186 Q223 176 237 186" stroke="${WHITE}" stroke-width="7" stroke-linecap="round" fill="none"/>`,
      `<circle cx="200" cy="226" r="12" fill="#ec9c86"/>`,
      `<path d="M200 240 C184 228 156 230 148 250 C170 262 190 258 200 248 C210 258 230 262 252 250 C244 230 216 228 200 240Z" fill="${WHITE}"/>`,
      // Hat
      `<path d="M134 168 C138 98 196 56 256 66 C306 76 328 118 338 164 L306 176 C298 146 280 126 258 120 C266 140 268 156 266 168Z" fill="${red}"/>`,
      `<path d="M258 120 C280 126 298 146 306 176 L318 172 C308 134 288 112 262 106Z" fill="${dark}" opacity=".18"/>`,
      `<rect x="120" y="150" width="160" height="40" rx="20" fill="${WHITE}"/>`,
      `<circle cx="330" cy="176" r="24" fill="${WHITE}"/>`,
    ].join('');
  },
  // Święta: a decorated tree with presents
  tree: (s) => {
    const gold = s.accent;
    return [
      `<rect x="184" y="292" width="32" height="34" fill="#7a4a2a"/>`,
      `<path d="M200 168 L324 300 H76Z" fill="#2f8a5c"/>`,
      `<path d="M200 108 L296 226 H104Z" fill="#37a06b"/>`,
      `<path d="M200 58 L266 152 H134Z" fill="#46b67c"/>`,
      `<path d="M150 138 Q200 160 246 128 M124 210 Q200 238 274 198 M100 282 Q200 312 300 272" stroke="${gold}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
      `<circle cx="172" cy="178" r="11" fill="#e04848"/><circle cx="236" cy="168" r="10" fill="${gold}"/><circle cx="150" cy="252" r="12" fill="${gold}"/>`,
      `<circle cx="214" cy="250" r="12" fill="#e04848"/><circle cx="270" cy="244" r="10" fill="#fff4dc"/><circle cx="196" cy="118" r="8" fill="#e04848"/>`,
      star(200, 54, 28, gold),
      // Presents
      `<rect x="232" y="300" width="96" height="76" rx="6" fill="#e04848"/><rect x="226" y="290" width="108" height="22" rx="5" fill="#c93a3a"/>`,
      `<rect x="272" y="290" width="16" height="86" fill="${gold}"/>`,
      `<path d="M280 290 C262 266 244 276 256 290Z M280 290 C298 266 316 276 304 290Z" fill="${gold}"/>`,
      `<rect x="70" y="318" width="84" height="58" rx="6" fill="#fff4dc"/><rect x="66" y="310" width="92" height="18" rx="5" fill="#f1e3c2"/>`,
      `<rect x="104" y="310" width="14" height="66" fill="#e04848"/>`,
      `<rect x="160" y="340" width="60" height="36" rx="5" fill="${gold}"/><rect x="184" y="340" width="12" height="36" fill="#2f8a5c"/>`,
    ].join('');
  },
  // After Christmas: presents with a sale tag
  gifts: (s) => {
    const a = s.accent;
    return [
      `<rect x="60" y="232" width="110" height="120" rx="8" fill="${WHITE}" opacity=".92"/><rect x="52" y="210" width="126" height="34" rx="7" fill="${WHITE}"/>`,
      `<rect x="106" y="210" width="18" height="142" fill="#ff7b7b"/>`,
      `<rect x="138" y="170" width="180" height="186" rx="10" fill="${a}"/>`,
      `<rect x="124" y="132" width="208" height="50" rx="9" fill="${WHITE}" opacity=".9"/><rect x="124" y="132" width="208" height="50" rx="9" fill="${a}" opacity=".55"/>`,
      `<rect x="216" y="132" width="26" height="224" fill="${WHITE}"/>`,
      `<path d="M229 132 C196 82 158 98 182 132Z M229 132 C262 82 300 98 276 132Z" fill="${WHITE}"/>`,
      `<circle cx="229" cy="130" r="12" fill="${WHITE}"/>`,
      // Sale tag on a string
      `<path d="M300 180 C320 200 326 222 320 236" stroke="${WHITE}" stroke-width="3" fill="none"/>`,
      `<g transform="rotate(14 330 280)"><path d="M296 240 H364 V320 L330 340 L296 320Z" fill="#ff6b6b"/>`,
      `<circle cx="330" cy="254" r="6" fill="${s.bg}"/>`,
      `<text x="330" y="306" text-anchor="middle" font-family="${FONT}" font-weight="900" font-size="38" fill="${WHITE}">%</text></g>`,
    ].join('');
  },
  // Winter sale: a snowman in a scarf
  snowman: (s) => {
    const line = '#c9dbe8';
    return [
      `<ellipse cx="200" cy="378" rx="150" ry="16" fill="${s.accent}" opacity=".14"/>`,
      `<path d="M122 198 L62 150 M74 160 L58 170 M278 198 L338 146 M326 156 L344 164" stroke="#7a5136" stroke-width="7" stroke-linecap="round" fill="none"/>`,
      `<circle cx="200" cy="300" r="84" fill="${WHITE}" stroke="${line}" stroke-width="4"/>`,
      `<circle cx="200" cy="196" r="60" fill="${WHITE}" stroke="${line}" stroke-width="4"/>`,
      `<circle cx="200" cy="112" r="46" fill="${WHITE}" stroke="${line}" stroke-width="4"/>`,
      `<circle cx="200" cy="186" r="7" fill="${s.ink}"/><circle cx="200" cy="216" r="7" fill="${s.ink}"/><circle cx="200" cy="282" r="8" fill="${s.ink}"/><circle cx="200" cy="316" r="8" fill="${s.ink}"/>`,
      // Scarf
      `<path d="M150 146 Q200 170 250 146 L254 166 Q200 192 146 166Z" fill="${s.accent}"/>`,
      `<path d="M224 166 L250 166 L262 236 L236 240Z" fill="${s.accent}"/><path d="M236 214 L260 212 M238 226 L262 224" stroke="${WHITE}" stroke-width="3" opacity=".6"/>`,
      // Face
      `<circle cx="184" cy="104" r="6" fill="${s.ink}"/><circle cx="216" cy="104" r="6" fill="${s.ink}"/>`,
      `<path d="M200 114 L240 124 L200 126Z" fill="#f08a3c"/>`,
      `<path d="M184 134 Q200 142 216 134" stroke="${s.ink}" stroke-width="4" fill="none" stroke-linecap="round"/>`,
      // Hat
      `<rect x="146" y="68" width="108" height="14" rx="7" fill="${s.ink}"/><rect x="166" y="22" width="68" height="52" rx="6" fill="${s.ink}"/>`,
      `<rect x="166" y="56" width="68" height="10" fill="${s.accent}"/>`,
    ].join('');
  },
  // Dzień Babci i Dziadka: grandma and grandpa
  grandparents: (s) => {
    const hair = '#dcdad6', ink = s.ink;
    return [
      // Grandpa
      `<path d="M176 400 C178 314 214 288 272 286 C330 288 366 314 368 400Z" fill="#6c8796"/>`,
      `<path d="M248 290 L272 332 L296 290Z" fill="${WHITE}"/>`,
      `<path d="M272 304 L252 292 V316Z M272 304 L292 292 V316Z" fill="${s.accent}"/><circle cx="272" cy="304" r="6" fill="${s.accent}"/>`,
      `<rect x="256" y="252" width="32" height="40" fill="${SKIN_SHADE}"/>`,
      `<circle cx="210" cy="206" r="13" fill="${SKIN_SHADE}"/><circle cx="334" cy="206" r="13" fill="${SKIN_SHADE}"/>`,
      `<circle cx="272" cy="198" r="62" fill="${SKIN}"/>`,
      `<path d="M212 200 C206 168 218 150 234 146 C226 164 226 184 228 204Z M332 200 C338 168 326 150 310 146 C318 164 318 184 316 204Z" fill="${hair}"/>`,
      `<path d="M240 162 Q252 156 262 162 M282 162 Q292 156 304 162" stroke="${hair}" stroke-width="6" stroke-linecap="round" fill="none"/>`,
      `<circle cx="251" cy="194" r="17" fill="${WHITE}" fill-opacity=".35" stroke="${ink}" stroke-width="4"/><circle cx="293" cy="194" r="17" fill="${WHITE}" fill-opacity=".35" stroke="${ink}" stroke-width="4"/>`,
      `<path d="M268 192 Q272 188 276 192" stroke="${ink}" stroke-width="4" fill="none"/>`,
      `<circle cx="251" cy="195" r="4" fill="${ink}"/><circle cx="293" cy="195" r="4" fill="${ink}"/>`,
      `<path d="M272 224 C258 214 238 218 234 232 C250 240 264 236 272 228 C280 236 294 240 310 232 C306 218 286 214 272 224Z" fill="${hair}"/>`,
      `<path d="M258 244 Q272 252 286 244" stroke="${ink}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
      // Grandma
      `<path d="M30 400 C32 316 72 294 132 292 C192 294 232 316 234 400Z" fill="${s.accent}"/>`,
      `<path d="M108 296 L132 326 L156 296Z" fill="${WHITE}"/>`,
      `<rect x="116" y="256" width="32" height="40" fill="${SKIN_SHADE}"/>`,
      ...[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const t = Math.PI * (0.15 + (0.7 * i) / 6);
        return `<circle cx="${Math.round(132 - Math.cos(t) * 40)}" cy="${Math.round(300 + Math.sin(t) * 26)}" r="5.5" fill="${WHITE}"/>`;
      }),
      `<circle cx="132" cy="200" r="68" fill="${hair}"/>`,
      `<circle cx="132" cy="122" r="28" fill="${hair}"/><path d="M110 126 Q132 140 154 126" stroke="#c6c3be" stroke-width="3" fill="none"/>`,
      `<circle cx="132" cy="208" r="56" fill="${SKIN}"/>`,
      `<path d="M76 206 C74 160 104 146 132 146 C162 146 192 160 188 206 C178 180 158 170 132 172 C106 170 86 182 76 206Z" fill="${hair}"/>`,
      `<circle cx="112" cy="212" r="16" fill="${WHITE}" fill-opacity=".35" stroke="${ink}" stroke-width="4"/><circle cx="152" cy="212" r="16" fill="${WHITE}" fill-opacity=".35" stroke="${ink}" stroke-width="4"/>`,
      `<path d="M128 210 Q132 206 136 210" stroke="${ink}" stroke-width="4" fill="none"/>`,
      `<circle cx="112" cy="213" r="4" fill="${ink}"/><circle cx="152" cy="213" r="4" fill="${ink}"/>`,
      `<circle cx="100" cy="238" r="9" fill="#f2a3a0" opacity=".6"/><circle cx="164" cy="238" r="9" fill="#f2a3a0" opacity=".6"/>`,
      `<path d="M118 244 Q132 254 146 244" stroke="${ink}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
      heart(186, 64, 44, '#e0244d', 'opacity=".9"'),
    ].join('');
  },
  // Walentynki: a heart pierced by an arrow
  heart: (s) => [
    `<path d="M62 334 L338 92" stroke="${s.ink}" stroke-width="8" stroke-linecap="round"/>`,
    `<path d="M338 92 L300 98 M338 92 L330 130" stroke="${s.ink}" stroke-width="8" stroke-linecap="round" fill="none"/>`,
    `<path d="M62 334 L56 300 M62 334 L96 340 M78 320 L72 290 M78 320 L108 326" stroke="${s.ink}" stroke-width="6" stroke-linecap="round"/>`,
    heart(64, 58, 272, s.accent),
    `<ellipse cx="130" cy="128" rx="30" ry="18" transform="rotate(-35 130 128)" fill="${WHITE}" opacity=".35"/>`,
    heart(300, 210, 54, s.accent, 'opacity=".55"'),
    heart(30, 120, 40, s.accent, 'opacity=".4"'),
  ].join(''),
  // Dzień Kobiet: three tulips tied with a ribbon
  tulips: (s) => {
    const green = '#4f9a5a';
    const tulip = (x: number, y: number, rot: number, c: string) =>
      `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M-34 -4 C-36 -46 -24 -62 -14 -70 L0 -46 L14 -70 C24 -62 36 -46 34 -4 C30 26 -30 26 -34 -4Z" fill="${c}"/>`
      + `<path d="M0 -46 C-10 -20 -8 10 0 20 C8 10 10 -20 0 -46Z" fill="${WHITE}" opacity=".18"/></g>`;
    return [
      `<path d="M136 158 Q170 250 196 318 M200 128 Q200 240 200 318 M266 158 Q230 250 204 318" stroke="${green}" stroke-width="8" fill="none" stroke-linecap="round"/>`,
      `<path d="M196 300 C150 290 120 250 116 214 C150 230 180 260 196 300Z" fill="${green}"/>`,
      `<path d="M204 300 C250 290 282 250 286 214 C252 230 222 260 204 300Z" fill="#5fb06a"/>`,
      `<path d="M200 318 L176 378 M200 318 L224 378 M200 318 L200 384" stroke="${green}" stroke-width="8" stroke-linecap="round"/>`,
      tulip(134, 156, -16, s.accent), tulip(266, 156, 16, '#e86aa6'), tulip(200, 126, 0, '#a8357a'),
      `<path d="M200 316 C170 290 146 300 160 320 C170 334 190 324 200 316Z M200 316 C230 290 254 300 240 320 C230 334 210 324 200 316Z" fill="${s.ink}"/>`,
      `<path d="M196 320 L178 360 M204 320 L222 360" stroke="${s.ink}" stroke-width="7" stroke-linecap="round"/>`,
      `<circle cx="200" cy="318" r="10" fill="${s.ink}"/>`,
    ].join('');
  },
  // Spring: a potted daisy and a butterfly
  sprout: (s) => {
    const petals: string[] = [];
    for (let k = 0; k < 10; k++) petals.push(`<ellipse cx="200" cy="96" rx="13" ry="34" transform="rotate(${k * 36} 200 130)" fill="${WHITE}"/>`);
    return [
      `<path d="M200 300 V164" stroke="${s.accent}" stroke-width="8" stroke-linecap="round"/>`,
      `<path d="M200 260 C160 262 130 232 124 196 C164 196 194 226 200 260Z" fill="${s.accent}"/>`,
      `<path d="M200 228 C240 230 268 202 274 168 C236 168 206 196 200 228Z" fill="#7cc05a"/>`,
      ...petals,
      `<circle cx="200" cy="130" r="22" fill="#f2b84b"/><circle cx="194" cy="124" r="6" fill="${WHITE}" opacity=".5"/>`,
      `<path d="M122 290 H278 L262 380 H138Z" fill="#d9824e"/><rect x="112" y="276" width="176" height="30" rx="6" fill="#e8955f"/>`,
      `<path d="M140 330 H260" stroke="#c46f3e" stroke-width="5" stroke-linecap="round"/>`,
      // Butterfly
      `<g transform="translate(318 96) rotate(18)"><ellipse cx="-16" cy="-10" rx="18" ry="22" fill="#f2b84b"/><ellipse cx="16" cy="-10" rx="18" ry="22" fill="#f2b84b"/>`,
      `<ellipse cx="-12" cy="16" rx="12" ry="14" fill="#e98f3a"/><ellipse cx="12" cy="16" rx="12" ry="14" fill="#e98f3a"/>`,
      `<rect x="-3" y="-24" width="6" height="52" rx="3" fill="${s.ink}"/><path d="M-2 -24 Q-10 -40 -16 -42 M2 -24 Q10 -40 16 -42" stroke="${s.ink}" stroke-width="2.5" fill="none"/></g>`,
    ].join('');
  },
  // Easter: a basket of painted eggs with a bunny behind it
  easter: (s) => {
    const a2 = s.accent2 ?? s.accent;
    const egg = (cx: number, cy: number, rot: number, c: string, id: string) =>
      `<g transform="rotate(${rot} ${cx} ${cy})"><clipPath id="${id}"><ellipse cx="${cx}" cy="${cy}" rx="38" ry="50"/></clipPath>`
      + `<ellipse cx="${cx}" cy="${cy}" rx="38" ry="50" fill="${c}"/><g clip-path="url(#${id})" stroke="${WHITE}" stroke-width="6" fill="none" opacity=".8">`
      + `<path d="M${cx - 40} ${cy - 10} q10 -10 20 0 t20 0 t20 0 t20 0"/><path d="M${cx - 40} ${cy + 16} l13 -10 l13 10 l13 -10 l13 10 l13 -10 l13 10"/></g>`
      + `<circle cx="${cx}" cy="${cy - 30}" r="4" fill="${WHITE}" opacity=".8"/></g>`;
    return [
      // Bunny
      `<ellipse cx="174" cy="70" rx="18" ry="56" transform="rotate(-10 174 70)" fill="${WHITE}" stroke="#eadfc4" stroke-width="3"/>`,
      `<ellipse cx="174" cy="74" rx="8" ry="40" transform="rotate(-10 174 74)" fill="#f6b5c2"/>`,
      `<ellipse cx="232" cy="70" rx="18" ry="56" transform="rotate(12 232 70)" fill="${WHITE}" stroke="#eadfc4" stroke-width="3"/>`,
      `<ellipse cx="232" cy="74" rx="8" ry="40" transform="rotate(12 232 74)" fill="#f6b5c2"/>`,
      `<circle cx="204" cy="160" r="50" fill="${WHITE}" stroke="#eadfc4" stroke-width="3"/>`,
      `<circle cx="186" cy="152" r="6" fill="${s.ink}"/><circle cx="222" cy="152" r="6" fill="${s.ink}"/>`,
      `<ellipse cx="204" cy="170" rx="7" ry="5" fill="#f08aa0"/>`,
      `<circle cx="170" cy="174" r="8" fill="#f6b5c2" opacity=".7"/><circle cx="238" cy="174" r="8" fill="#f6b5c2" opacity=".7"/>`,
      // Eggs
      egg(140, 228, -16, s.accent, 'fe1'), egg(264, 226, 14, a2, 'fe2'), egg(204, 222, 0, '#f28aa0', 'fe3'),
      // Basket
      `<path d="M78 250 H322 L296 372 H104Z" fill="#c08a57"/>`,
      `<path d="M90 284 H310 M98 318 H302 M104 350 H296" stroke="#a7723f" stroke-width="5"/>`,
      `<path d="M120 252 L130 372 M160 252 L164 372 M200 252 V372 M240 252 L236 372 M280 252 L270 372" stroke="#a7723f" stroke-width="4" opacity=".6"/>`,
      `<rect x="70" y="240" width="260" height="24" rx="12" fill="#d29b67"/>`,
    ].join('');
  },
  // Majówka: a grill (and the Polish flag of the 3rd of May)
  grill: (s) => [
    `<path d="M162 120 C150 100 174 88 162 66 M200 116 C188 92 214 80 200 52 M238 120 C226 100 250 88 238 66" stroke="${s.ink}" stroke-opacity=".3" stroke-width="7" fill="none" stroke-linecap="round"/>`,
    `<path d="M140 276 L112 368 M260 276 L288 368 M200 300 V368" stroke="#2a3433" stroke-width="9" stroke-linecap="round"/>`,
    `<circle cx="112" cy="370" r="12" fill="#2a3433"/><circle cx="288" cy="370" r="12" fill="#2a3433"/>`,
    `<rect x="80" y="152" width="240" height="10" rx="5" fill="#8b9796"/>`,
    `<rect x="112" y="134" width="56" height="22" rx="11" fill="#b5532f"/><rect x="176" y="134" width="56" height="22" rx="11" fill="#a3482a"/><rect x="240" y="134" width="50" height="22" rx="11" fill="#b5532f"/>`,
    `<path d="M124 140 l6 10 M146 140 l6 10 M188 140 l6 10 M210 140 l6 10 M252 140 l6 10 M272 140 l6 10" stroke="#6e2a14" stroke-width="3" stroke-linecap="round"/>`,
    `<path d="M80 166 H320 C320 236 266 292 200 292 C134 292 80 236 80 166Z" fill="${s.accent}"/>`,
    `<path d="M96 170 H304" stroke="${WHITE}" stroke-opacity=".35" stroke-width="5"/>`,
    `<path d="M118 200 C130 240 160 264 196 272" stroke="${WHITE}" stroke-opacity=".25" stroke-width="8" fill="none" stroke-linecap="round"/>`,
    `<circle cx="200" cy="292" r="10" fill="#2a3433"/>`,
    // Flag
    `<path d="M336 50 V210" stroke="${s.ink}" stroke-width="5" stroke-linecap="round"/>`,
    `<path d="M338 54 C356 48 372 62 392 56 V84 C372 90 356 76 338 82Z" fill="${WHITE}" stroke="#d1dedb" stroke-width="2"/>`,
    `<path d="M338 82 C356 76 372 90 392 84 V112 C372 118 356 104 338 110Z" fill="#dc143c"/>`,
  ].join(''),
  // Dzień Matki: a wrapped bouquet of roses
  roses: (s) => {
    const rose = (cx: number, cy: number, r: number, c: string) =>
      `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c}"/><path d="M${cx} ${cy - r * 0.15} m-${r * 0.2} 0 a${r * 0.2} ${r * 0.2} 0 1 1 ${r * 0.4} 0 a${r * 0.42} ${r * 0.42} 0 1 1 -${r * 0.7} ${r * 0.1} a${r * 0.64} ${r * 0.64} 0 0 1 ${r * 1.1} -${r * 0.3}" stroke="${WHITE}" stroke-opacity=".45" stroke-width="${Math.round(r * 0.12)}" fill="none" stroke-linecap="round"/>`;
    return [
      `<path d="M110 150 C86 130 92 100 116 104 C128 120 126 140 110 150Z M292 150 C316 130 310 100 286 104 C274 120 276 140 292 150Z" fill="#5c9a62"/>`,
      `<path d="M150 108 C128 80 146 58 166 70 C170 90 164 104 150 108Z M254 104 C276 76 258 56 238 68 C234 88 240 100 254 104Z" fill="#6cae72"/>`,
      rose(150, 150, 38, s.accent), rose(250, 150, 38, '#f08f8f'), rose(200, 118, 42, '#c94a5a'),
      rose(124, 196, 30, '#f08f8f'), rose(276, 196, 30, s.accent), rose(200, 180, 36, s.accent),
      `<path d="M96 192 L200 384 L304 192 C280 214 240 226 200 226 C160 226 120 214 96 192Z" fill="#fff8f1"/>`,
      `<path d="M96 192 L200 384 L172 220 C140 218 116 208 96 192Z" fill="#f6e5d6"/>`,
      `<path d="M200 300 C168 272 140 284 156 306 C168 322 190 310 200 300Z M200 300 C232 272 260 284 244 306 C232 322 210 310 200 300Z" fill="${s.ink}"/>`,
      `<path d="M196 304 L180 348 M204 304 L220 348" stroke="${s.ink}" stroke-width="7" stroke-linecap="round"/>`,
      heart(282, 280, 64, s.accent),
    ].join('');
  },
  // Dzień Dziecka: a bunch of balloons
  balloons: (s) => {
    const a2 = s.accent2 ?? s.accent;
    const balloon = (cx: number, cy: number, c: string) =>
      `<ellipse cx="${cx}" cy="${cy}" rx="56" ry="66" fill="${c}"/><path d="M${cx - 9} ${cy + 72} L${cx} ${cy + 62} L${cx + 9} ${cy + 72}Z" fill="${c}"/>`
      + `<ellipse cx="${cx - 20}" cy="${cy - 26}" rx="11" ry="20" transform="rotate(25 ${cx - 20} ${cy - 26})" fill="${WHITE}" opacity=".4"/>`;
    return [
      `<path d="M132 206 Q150 290 200 374 M200 170 Q190 270 200 374 M272 196 Q250 290 200 374" stroke="${s.ink}" stroke-opacity=".5" stroke-width="3" fill="none"/>`,
      balloon(132, 134, s.accent), balloon(272, 124, a2), balloon(200, 98, '#ffc23d'),
      `<path d="M188 370 L200 376 L212 370 L206 386 L194 386Z" fill="${s.ink}"/>`,
      star(330, 270, 16, '#ffc23d'), star(70, 270, 12, s.accent), sparkle(340, 40, 14, a2), sparkle(60, 60, 12, '#ffc23d'),
    ].join('');
  },
  // Dzień Ojca: a shirt with a tie
  shirt: (s) => [
    `<path d="M92 110 L150 72 H250 L308 110 L322 380 H78Z" fill="${WHITE}" stroke="#cfd8e6" stroke-width="4"/>`,
    `<path d="M200 98 V380" stroke="#e3e9f1" stroke-width="4"/>`,
    `<rect x="244" y="250" width="46" height="40" rx="4" fill="none" stroke="#cfd8e6" stroke-width="4"/>`,
    `<path d="M150 72 L200 108 L178 146 L132 98Z M250 72 L200 108 L222 146 L268 98Z" fill="${WHITE}" stroke="#cfd8e6" stroke-width="4" stroke-linejoin="round"/>`,
    `<clipPath id="ftie"><path d="M186 108 H214 L222 132 L238 300 L200 340 L162 300 L178 132Z"/></clipPath>`,
    `<path d="M186 108 H214 L222 132 L238 300 L200 340 L162 300 L178 132Z" fill="${s.accent}"/>`,
    `<g clip-path="url(#ftie)" stroke="${s.ink}" stroke-opacity=".35" stroke-width="10"><path d="M150 170 L260 120 M150 220 L260 170 M150 270 L260 220 M150 320 L260 270"/></g>`,
    `<path d="M184 104 H216 L222 132 H178Z" fill="${s.ink}"/>`,
  ].join(''),
  // Summer sale: a beach umbrella and a ball
  beach: (s) => {
    const wedges: string[] = [];
    for (let i = 0; i < 6; i++) {
      const x0 = 50 + i * 50, x1 = x0 + 50;
      if (i % 2 === 0) wedges.push(`M200 60 L${x0} 210 L${x1} 210Z`);
    }
    return [
      `<path d="M30 370 C120 330 280 330 370 370 V400 H30Z" fill="#f6c983"/>`,
      `<path d="M200 70 L226 352" stroke="${s.ink}" stroke-width="8" stroke-linecap="round"/>`,
      `<clipPath id="fumb"><path d="M50 196 C70 110 130 64 200 64 C270 64 330 110 350 196 C326 180 300 180 276 196 C252 180 224 180 200 196 C176 180 148 180 124 196 C100 180 74 180 50 196Z"/></clipPath>`,
      `<path d="M50 196 C70 110 130 64 200 64 C270 64 330 110 350 196 C326 180 300 180 276 196 C252 180 224 180 200 196 C176 180 148 180 124 196 C100 180 74 180 50 196Z" fill="${WHITE}"/>`,
      `<path d="${wedges.join(' ')}" fill="${s.accent}" clip-path="url(#fumb)"/>`,
      `<circle cx="200" cy="62" r="9" fill="${s.ink}"/>`,
      // Ball
      `<circle cx="112" cy="320" r="44" fill="${WHITE}"/>`,
      `<path d="M112 276 C90 300 90 340 112 364 C134 340 134 300 112 276Z" fill="${s.accent}"/>`,
      `<path d="M70 306 C100 296 124 296 154 306 L156 330 C124 320 100 320 68 330Z" fill="#2fa3c4"/>`,
      `<circle cx="112" cy="320" r="44" fill="none" stroke="${s.ink}" stroke-opacity=".15" stroke-width="3"/>`,
      // Sunglasses
      `<g transform="translate(276 336) rotate(-8)"><ellipse cx="-22" cy="0" rx="20" ry="15" fill="${s.ink}"/><ellipse cx="22" cy="0" rx="20" ry="15" fill="${s.ink}"/><path d="M-4 -4 Q0 -8 4 -4" stroke="${s.ink}" stroke-width="4" fill="none"/></g>`,
    ].join('');
  },
  // Back to school: a backpack and a pencil
  backpack: (s) => [
    `<path d="M150 112 C150 70 250 70 250 112" stroke="${s.ink}" stroke-width="14" fill="none" stroke-linecap="round"/>`,
    `<rect x="104" y="104" width="192" height="262" rx="48" fill="${s.accent}"/>`,
    `<path d="M104 170 C104 130 140 104 200 104 C260 104 296 130 296 170Z" fill="${s.ink}" opacity=".18"/>`,
    `<rect x="132" y="232" width="136" height="104" rx="22" fill="${s.ink}" opacity=".22"/>`,
    `<path d="M132 262 H268" stroke="${WHITE}" stroke-width="4" stroke-dasharray="8 8" opacity=".8"/>`,
    `<rect x="190" y="252" width="20" height="22" rx="4" fill="${WHITE}"/>`,
    `<path d="M120 170 C124 150 140 140 160 140" stroke="${WHITE}" stroke-width="6" opacity=".4" fill="none" stroke-linecap="round"/>`,
    // Pencil
    `<g transform="translate(320 220) rotate(24)"><rect x="-14" y="-110" width="28" height="170" fill="#f6c343"/><rect x="-14" y="-110" width="9" height="170" fill="#f9d673"/>`,
    `<rect x="-14" y="-132" width="28" height="22" rx="4" fill="#f08aa0"/><rect x="-14" y="-114" width="28" height="8" fill="#b8c0cc"/>`,
    `<path d="M-14 60 L0 100 L14 60Z" fill="#f3d6b0"/><path d="M-5 86 L0 100 L5 86Z" fill="${s.ink}"/></g>`,
  ].join(''),
  // Dzień Chłopaka: a game controller
  gamepad: (s) => [
    `<g transform="rotate(-8 200 220)">`,
    `<path d="M120 140 H280 C330 140 356 190 364 250 C372 312 330 336 304 304 L272 266 H128 L96 304 C70 336 28 312 36 250 C44 190 70 140 120 140Z" fill="${s.ink}"/>`,
    `<path d="M120 150 H280" stroke="${WHITE}" stroke-opacity=".12" stroke-width="6" stroke-linecap="round"/>`,
    `<rect x="102" y="184" width="22" height="66" rx="5" fill="${WHITE}" opacity=".9"/><rect x="80" y="206" width="66" height="22" rx="5" fill="${WHITE}" opacity=".9"/>`,
    `<circle cx="292" cy="190" r="14" fill="${s.accent}"/><circle cx="320" cy="218" r="14" fill="#4fc3f7"/><circle cx="264" cy="218" r="14" fill="#ef5350"/><circle cx="292" cy="246" r="14" fill="#66bb6a"/>`,
    `<circle cx="170" cy="256" r="20" fill="#2b3a5c"/><circle cx="230" cy="256" r="20" fill="#2b3a5c"/>`,
    `<rect x="176" y="190" width="18" height="8" rx="4" fill="${WHITE}" opacity=".5"/><rect x="206" y="190" width="18" height="8" rx="4" fill="${WHITE}" opacity=".5"/></g>`,
    sparkle(320, 80, 20, s.accent), sparkle(80, 100, 14, s.accent, 0.7), star(356, 128, 10, s.accent),
  ].join(''),
  // Halloween: a carved pumpkin and bats
  pumpkin: (s) => {
    const bat = (x: number, y: number, k: number) =>
      `<path transform="translate(${x} ${y}) scale(${k})" d="M0 0 C-6 -10 -16 -12 -24 -8 C-20 -4 -22 2 -30 2 C-38 2 -44 -6 -50 -2 C-40 4 -32 14 -20 16 C-12 16 -6 10 0 14 C6 10 12 16 20 16 C32 14 40 4 50 -2 C44 -6 38 2 30 2 C22 2 20 -4 24 -8 C16 -12 6 -10 0 0Z" fill="${s.ink}" opacity=".85"/>`;
    return [
      `<circle cx="300" cy="90" r="46" fill="#fff2c4" opacity=".9"/>`,
      bat(108, 82, 1.1), bat(318, 170, 0.7),
      `<path d="M200 140 C196 116 204 96 222 86" stroke="#4f7a3a" stroke-width="14" fill="none" stroke-linecap="round"/>`,
      `<ellipse cx="136" cy="262" rx="76" ry="102" fill="${s.accent}"/><ellipse cx="264" cy="262" rx="76" ry="102" fill="${s.accent}"/>`,
      `<ellipse cx="200" cy="262" rx="84" ry="112" fill="#ff8f3d"/>`,
      `<path d="M156 160 C140 210 140 310 156 368 M244 160 C260 210 260 310 244 368" stroke="#d65f10" stroke-width="5" fill="none" opacity=".6"/>`,
      `<path d="M146 222 L176 206 L178 240Z M254 222 L224 206 L222 240Z" fill="#3a1c06"/>`,
      `<path d="M200 244 L188 266 H212Z" fill="#3a1c06"/>`,
      `<path d="M126 288 C150 330 250 330 274 288 L254 296 L244 312 L228 300 L212 318 L200 302 L188 318 L172 300 L156 312 L146 296Z" fill="#3a1c06"/>`,
      `<path d="M170 222 L176 216 L176 232Z M230 222 L224 216 L224 232Z" fill="#ffd36b"/>`,
    ].join('');
  },
  // 11.11: a single shopping bag with a heart
  single_bag: (s) => [
    `<path d="M150 136 C150 70 250 70 250 136" stroke="${WHITE}" stroke-width="14" fill="none" stroke-linecap="round"/>`,
    `<path d="M92 128 H308 L326 372 H74Z" fill="${WHITE}"/>`,
    `<path d="M92 128 H308 L312 168 H88Z" fill="${s.accent}" opacity=".7"/>`,
    `<circle cx="150" cy="148" r="8" fill="${s.bg}"/><circle cx="250" cy="148" r="8" fill="${s.bg}"/>`,
    heart(150, 206, 100, s.bg),
    `<text x="200" y="350" text-anchor="middle" font-family="${FONT}" font-weight="900" font-size="34" letter-spacing="2" fill="${s.bg}">11.11</text>`,
    sparkle(340, 90, 18, WHITE), sparkle(56, 120, 12, WHITE, 0.8),
  ].join(''),
  // Black Week: shopping bags
  bags: (s) => {
    const bag = (x: number, y: number, w: number, h: number, c: string, handle: string, extra = '') =>
      `<path d="M${x + w * 0.3} ${y} C${x + w * 0.3} ${y - h * 0.32} ${x + w * 0.7} ${y - h * 0.32} ${x + w * 0.7} ${y}" stroke="${handle}" stroke-width="10" fill="none" stroke-linecap="round"/>`
      + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${c}"/>${extra}`;
    return [
      bag(56, 190, 130, 170, WHITE, WHITE),
      bag(222, 176, 124, 184, '#2b2b2e', '#2b2b2e', `<text x="284" y="300" text-anchor="middle" font-family="${FONT}" font-weight="900" font-size="58" fill="${s.accent}">%</text>`),
      bag(132, 140, 140, 220, s.bg, s.bg, `<rect x="132" y="140" width="140" height="220" rx="8" fill="none" stroke="${WHITE}" stroke-opacity=".25" stroke-width="3"/>`
        + `<text x="202" y="276" text-anchor="middle" font-family="${FONT}" font-weight="900" font-size="64" fill="${s.accent}">−%</text>`),
    ].join('');
  },
  // Black Friday: a big price tag
  tag: (s) => [
    `<path d="M300 60 C340 40 360 70 330 100" stroke="${WHITE}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
    `<g transform="rotate(-18 200 220)">`,
    `<path d="M110 120 H254 L320 220 L254 320 H110 C96 320 86 310 86 296 V144 C86 130 96 120 110 120Z" fill="${WHITE}"/>`,
    `<circle cx="266" cy="220" r="16" fill="${s.bg}"/>`,
    `<text x="164" y="258" text-anchor="middle" font-family="${FONT}" font-weight="900" font-size="112" fill="${s.bg}">%</text></g>`,
  ].join(''),
  // Cyber Monday: a laptop with a cart on screen
  laptop: (s) => {
    const a2 = s.accent2 ?? s.accent;
    return [
      `<rect x="70" y="96" width="260" height="176" rx="14" fill="#1c2160" stroke="${s.accent}" stroke-width="6"/>`,
      `<rect x="88" y="114" width="224" height="140" rx="6" fill="#121650"/>`,
      `<path d="M30 286 H370 L350 316 H50Z" fill="${s.accent}"/><rect x="170" y="286" width="60" height="8" rx="4" fill="#121650"/>`,
      // Cart
      `<path d="M140 142 H160 L176 214 H250 L266 162 H168" stroke="${a2}" stroke-width="9" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`,
      `<circle cx="184" cy="234" r="9" fill="${a2}"/><circle cx="242" cy="234" r="9" fill="${a2}"/>`,
      `<path d="M210 176 L222 190 L246 168" stroke="${s.accent}" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
      // Cursor
      `<path d="M286 196 L286 240 L298 228 L308 250 L318 246 L308 224 L324 224Z" fill="${WHITE}" stroke="#121650" stroke-width="3" stroke-linejoin="round"/>`,
      sparkle(352, 70, 16, a2), sparkle(48, 90, 12, s.accent),
    ].join('');
  },
  // Weekend: a calendar with the weekend marked
  calendar: (s) => {
    const cells: string[] = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) {
      const x = 92 + c * 32, y = 178 + r * 40, weekend = c >= 5;
      cells.push(`<rect x="${x}" y="${y}" width="24" height="28" rx="5" fill="${weekend ? s.accent : '#e7e7e4'}" ${weekend && r === 1 ? '' : weekend ? 'opacity=".45"' : ''}/>`);
    }
    return [
      `<rect x="72" y="92" width="256" height="282" rx="18" fill="${WHITE}"/>`,
      `<path d="M72 110 C72 100 80 92 90 92 H310 C320 92 328 100 328 110 V152 H72Z" fill="${s.accent}"/>`,
      `<rect x="122" y="72" width="14" height="44" rx="7" fill="#3a3a3d"/><rect x="264" y="72" width="14" height="44" rx="7" fill="#3a3a3d"/>`,
      ...cells,
      `<circle cx="284" cy="232" r="34" fill="none" stroke="${s.bg}" stroke-width="5"/>`,
      sparkle(350, 80, 18, s.accent), sparkle(44, 300, 12, WHITE, 0.6),
    ].join('');
  },
  // Flash sale: a stopwatch with a lightning bolt
  stopwatch: (s) => [
    `<rect x="182" y="42" width="36" height="24" rx="6" fill="${s.ink}"/><rect x="194" y="62" width="12" height="22" fill="${s.ink}"/>`,
    `<path d="M282 96 L304 74" stroke="${s.ink}" stroke-width="12" stroke-linecap="round"/>`,
    `<circle cx="200" cy="226" r="140" fill="${s.ink}"/><circle cx="200" cy="226" r="116" fill="${WHITE}"/>`,
    `<path d="M200 226 L200 110 A116 116 0 0 1 300 168Z" fill="${s.bg}"/>`,
    ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => {
      const a = (Math.PI / 6) * i, r0 = i % 3 ? 104 : 96;
      return `<path d="M${Math.round(200 + Math.sin(a) * r0)} ${Math.round(226 - Math.cos(a) * r0)} L${Math.round(200 + Math.sin(a) * 112)} ${Math.round(226 - Math.cos(a) * 112)}" stroke="${s.ink}" stroke-width="${i % 3 ? 3 : 6}" stroke-linecap="round"/>`;
    }),
    `<path d="M214 150 L170 238 H204 L188 304 L240 206 H206Z" fill="${s.ink}"/>`,
    `<path d="M42 180 H100 M30 226 H84 M46 272 H96" stroke="${s.ink}" stroke-width="9" stroke-linecap="round"/>`,
  ].join(''),
  // Shop birthday: a cake with candles
  cake: (s) => {
    const a2 = s.accent2 ?? s.accent;
    const candle = (x: number, c: string) =>
      `<rect x="${x - 7}" y="110" width="14" height="58" rx="4" fill="${c}"/><path d="M${x} 82 C${x - 12} 98 ${x - 8} 110 ${x} 110 C${x + 8} 110 ${x + 12} 98 ${x} 82Z" fill="#ffd36b"/>`;
    return [
      `<ellipse cx="200" cy="364" rx="150" ry="18" fill="${WHITE}" opacity=".9"/>`,
      `<rect x="84" y="262" width="232" height="96" rx="12" fill="${a2}"/>`,
      `<rect x="110" y="168" width="180" height="100" rx="12" fill="#fff4f8"/>`,
      `<path d="M110 186 C110 176 118 168 128 168 H272 C282 168 290 176 290 186 V200 C280 214 270 200 260 214 C250 228 240 200 230 214 C220 228 210 200 200 214 C190 228 180 200 170 214 C160 228 150 200 140 214 C130 228 120 200 110 210Z" fill="${s.accent}"/>`,
      `<path d="M84 280 C84 270 92 262 102 262 H298 C308 262 316 270 316 280 V290 C300 304 288 286 272 300 C256 314 244 286 228 300 C212 314 200 286 184 300 C168 314 156 286 140 300 C124 314 110 286 84 300Z" fill="#fff4f8"/>`,
      ...[110, 150, 190, 230, 270].map((x, i) => `<circle cx="${x + 10}" cy="${328 + (i % 2) * 10}" r="6" fill="${WHITE}" opacity=".7"/>`),
      candle(150, WHITE), candle(200, s.accent), candle(250, WHITE),
      star(66, 120, 16, s.accent), star(340, 150, 12, a2), sparkle(330, 60, 16, WHITE, 0.8),
    ].join('');
  },
  // Sale: a shopping cart full of boxes
  cart: (s) => [
    `<rect x="132" y="110" width="80" height="74" rx="6" fill="${s.accent}" opacity=".95"/><rect x="164" y="110" width="16" height="74" fill="${s.bg}" opacity=".5"/>`,
    `<rect x="214" y="132" width="70" height="52" rx="6" fill="#ffd2d6"/>`,
    `<path d="M40 92 H92 L134 276 H300 L338 140 H106" stroke="${WHITE}" stroke-width="16" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`,
    `<path d="M118 190 H326 M126 232 H314" stroke="${WHITE}" stroke-width="6" opacity=".6"/>`,
    `<circle cx="152" cy="322" r="24" fill="${WHITE}"/><circle cx="282" cy="322" r="24" fill="${WHITE}"/>`,
    `<circle cx="152" cy="322" r="9" fill="${s.bg}"/><circle cx="282" cy="322" r="9" fill="${s.bg}"/>`,
    `<g transform="rotate(16 320 70)"><path d="M290 44 H344 L362 70 L344 96 H290Z" fill="${WHITE}"/><circle cx="346" cy="70" r="5" fill="${s.bg}"/>`,
    `<text x="314" y="80" text-anchor="middle" font-family="${FONT}" font-weight="900" font-size="28" fill="${s.bg}">%</text></g>`,
  ].join(''),
};

/** The figure as SVG, scaled to `size` and centred on (cx, cy); ids are prefixed so two graphics can share a page. */
export function figureSvg(name: Figure, style: ArtStyle, cx: number, cy: number, size: number): string {
  const k = size / 400;
  return `<g transform="translate(${Math.round(cx - size / 2)} ${Math.round(cy - size / 2)}) scale(${Math.round(k * 1000) / 1000})">${DRAW[name](style)}</g>`;
}
