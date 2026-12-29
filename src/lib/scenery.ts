// Los paisajes de la bienvenida de la app (nuvora/src/shared/ui/art/scenery).
// Cada pieza devuelve SVG y se coloca en el punto (x, y). Lo que se mueve está en motion.css y, si
// cambia de forma, en scenery-motion.ts.

type Place = { x: number; y: number; size?: number };

const at = ({ x, y, size = 1 }: Place, content: string) =>
	`<g transform="translate(${x} ${y}) scale(${size})">${content}</g>`;

const points = (...pairs: [number, number][]) =>
	pairs.map((pair) => pair.map((n) => Number(n.toFixed(1))).join()).join(' ');

type PeakProps = {
	x: number;
	y: number;
	left: number;
	right: number;
	base?: number;
	lit: string;
	shade: string;
	snow?: [lit: string, shade: string];
};

/** Una montaña con la luz a la izquierda. */
export function peak({ x, y, left, right, base = 480, lit, shade, snow }: PeakProps) {
	const h = base - y;
	const shape = (fill: string, ...pairs: [number, number][]) =>
		`<polygon points="${points(...pairs)}" fill="${fill}"/>`;
	return (
		shape(lit, [x, y], [x - left, base], [x + right, base]) +
		shape(
			shade,
			[x, y],
			[x - left * 0.06, y + h * 0.2],
			[x + right * 0.1, y + h * 0.42],
			[x - left * 0.04, y + h * 0.62],
			[x + right * 0.14, base],
			[x + right, base],
		) +
		(snow
			? shape(
					snow[0],
					[x, y],
					[x - left * 0.3, y + h * 0.3],
					[x - left * 0.16, y + h * 0.25],
					[x - left * 0.08, y + h * 0.36],
					[x + right * 0.06, y + h * 0.26],
				) +
				shape(
					snow[1],
					[x, y],
					[x - left * 0.05, y + h * 0.18],
					[x + right * 0.05, y + h * 0.31],
					[x + right * 0.15, y + h * 0.23],
					[x + right * 0.27, y + h * 0.27],
				)
			: '')
	);
}

export const path = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;

export const circle = (x: number, y: number, r: number, fill: string, opacity = 1) =>
	`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" opacity="${opacity}"/>`;

/** Va con el viento, y vuelve a entrar por el otro lado. */
export function cloud({ color, x, y, size = 1, span = 400 }: Place & { color: string; span?: number }) {
	const speed = 4 + 7 * size;
	const seconds = (span + 200) / speed;
	return `<g class="drift" style="--from:${-100 - x}px;--to:${span + 100 - x}px;animation-duration:${seconds.toFixed(1)}s;animation-delay:${(-(x + 100) / speed).toFixed(1)}s">${at(
		{ x, y, size },
		`<g fill="${color}"><rect x="-58" y="-14" width="116" height="20" rx="10"/><circle cx="-24" cy="-16" r="17"/><circle cx="6" cy="-24" r="24"/><circle cx="32" cy="-13" r="14"/><rect x="-86" y="2" width="92" height="9" rx="4.5"/></g>`,
	)}</g>`;
}

/** El sol o la luna: sube hasta su lugar. */
export const rising = (content: string) => `<g class="once rise">${content}</g>`;

/** Tres pájaros. Los mueve scenery-motion.ts. */
export const flock = ({ y, color }: { y: number; color: string }) =>
	`<g data-flock="${y}" stroke="${color}" stroke-linecap="round" stroke-linejoin="round" fill="none" visibility="hidden"><path stroke-width="2.6"/><path stroke-width="2.1"/><path stroke-width="1.9"/></g>`;

export const pine = ({ lit, shade, ...place }: Place & { lit: string; shade: string }) =>
	at(
		place,
		`<g class="sway" style="animation-delay:${(-place.x / 90).toFixed(2)}s"><rect x="-3" y="-12" width="6" height="14" fill="${shade}"/><path d="M0 -86 L15 -56 H9 L22 -32 H13 L28 -8 H-28 L-13 -32 H-22 L-9 -56 H-15 Z" fill="${lit}"/><path d="M0 -86 L15 -56 H9 L22 -32 H13 L28 -8 H4 L8 -30 L-1 -34 L5 -56 Z" fill="${shade}"/></g>`,
	);

export const flag = (place: Place) =>
	at(
		place,
		`<g class="once plant" style="animation-delay:2.3s"><path d="M0 0 V-92" stroke="#F6F0FF" stroke-width="4" stroke-linecap="round"/><path data-cloth="1" d="M2 -91 Q18 -100 32 -90 T60 -88 L52 -72 L60 -56 Q46 -50 32 -58 T2 -58 Z" fill="#6334DB"/><path data-cloth="31" d="M32 -90 T60 -88 L52 -72 L60 -56 Q46 -50 32 -58 Z" fill="#8B62F0"/></g>`,
	);

export const signpost = ({ delay, ...place }: Place & { delay: number }) =>
	at(
		place,
		`<g class="once plant" style="animation-delay:${delay}s"><rect x="-4" y="-66" width="8" height="68" rx="3" fill="#6B4630"/><polygon points="-26,-66 22,-66 36,-52 22,-38 -26,-38" fill="#8B62F0"/><path d="M-14 -53 L-7 -46 L6 -59" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g>`,
	);

/** Una cajita: se llena, y se cierra al cumplir su meta. */
export function crate({ full, color, delay, ...place }: Place & { full: number; color: string; delay: number }) {
	const closed = full === 1;
	const late = (seconds: number) => `animation-delay:${(delay + seconds).toFixed(2)}s`;
	return at(
		place,
		`<ellipse cx="0" cy="1" rx="42" ry="5" fill="#1D1740" opacity="0.3"/><rect x="-34" y="-62" width="68" height="62" rx="9" fill="#F6F0FF"/><g transform="translate(0 -2)"><path class="once fill" style="${late(0)}" d="M-30 ${-58 * full} H30 V0 H-30 Z" fill="${color}"/></g><g transform="translate(-33 -67)"><path class="once ${closed ? 'shut' : 'lid'}" style="${closed ? late(1.1) : `transform:rotate(-14deg);${late(0)}`}" d="M0 0 H66" stroke="${closed ? color : '#DCD1F5'}" stroke-width="10" stroke-linecap="round"/></g>${closed ? `<path class="once check" style="${late(1.6)}" pathLength="1" d="M-10 -32 L-3 -25 L11 -40" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>` : ''}`,
	);
}

export const tent = (place: Place) =>
	at(
		place,
		`<ellipse cx="6" cy="2" rx="92" ry="9" fill="#F2B95C" opacity="0.22"/><g class="flicker"><circle cx="-10" cy="-26" r="58" fill="#FBC765" opacity="0.1"/><circle cx="-10" cy="-26" r="36" fill="#FBC765" opacity="0.14"/></g><polygon points="0,-78 -68,0 40,0" fill="#E98B4E"/><polygon points="0,-78 40,0 78,0 30,-70" fill="#A84A35"/><polygon points="-6,-56 -32,0 16,0" fill="#FFE2A0"/><polygon points="-6,-56 -8,0 -32,0" fill="#FBC765"/><path d="M0 -78 L-4 -86 M30 -70 L36 -77" stroke="#F6E6C8" stroke-width="3"/>`,
	);

export const stars = () =>
	[
		[38, 60, 1.6],
		[92, 118, 1.2],
		[130, 42, 2],
		[176, 96, 1.3],
		[214, 34, 1.5],
		[262, 128, 1.2],
		[352, 150, 1.8],
		[372, 52, 1.3],
		[60, 176, 1.3],
		[318, 196, 1.1],
	]
		.map(([x, y, r]) => `<g class="twinkle" style="animation-delay:${-(x % 7)}s">${circle(x, y, r, '#FFF6DC')}</g>`)
		.join('');

/** De espaldas, mirando lo que viene. */
export const hiker = ({ from, ...place }: Place & { from: [number, number] }) =>
	at(
		place,
		`<g data-hiker="${from.join()}" data-size="${place.size ?? 1}"><ellipse cx="4" cy="2" rx="34" ry="5" fill="#1D1740" opacity="0.35"/>
<path data-pole d="M35 -63 L41 0" stroke="#E9DFC9" stroke-width="2.6" stroke-linecap="round"/>
<path data-arm d="M12 -84 L25 -68 L35 -63" stroke="#2A3F78" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
<circle data-hand cx="35" cy="-63" r="4.5" fill="#E3A982"/>
<path data-leg="1" fill="none" stroke-linejoin="round" d="M7 -48 V-6" stroke="#1B163D" stroke-width="13" stroke-linecap="round"/><path data-leg="-1" fill="none" stroke-linejoin="round" d="M-7 -48 V-6" stroke="#231C4B" stroke-width="13" stroke-linecap="round"/>
<path data-boots d="M3 -2 H13 M-11 -2 H-1" stroke="#120E2C" stroke-width="8" stroke-linecap="round"/>
<g data-body><path d="M-17 -88 Q0 -98 17 -88 L16 -44 H-16 Z" fill="#35509A"/>
<rect x="-18" y="-92" width="33" height="44" rx="9" fill="#C4523B"/><path d="M3 -92 H6 Q15 -92 15 -83 V-57 Q15 -48 6 -48 H3 Z" fill="#9A3B2C"/>
<rect x="-13" y="-68" width="23" height="15" rx="4" fill="#DB6F52"/><rect x="-21" y="-53" width="39" height="10" rx="5" fill="#F0C978"/></g>
<g data-head><circle cx="0" cy="-104" r="10" fill="#E3A982"/><path d="M-11 -103 Q-12 -119 0 -119 Q12 -119 11 -103 Q0 -99 -11 -103 Z" fill="#F2B95C"/><circle cx="0" cy="-120" r="3.6" fill="#FFF3D9"/></g></g>`,
	);

/** Pasa a saltos, y se detiene a escuchar en su punto. */
export const rabbit = (place: Place) =>
	at(
		place,
		`<g data-rabbit="${place.x}" data-size="${place.size ?? 1}"><ellipse data-shadow cx="1" cy="0.5" rx="18" ry="3" fill="#1D1740" opacity="0.35"/>
<g data-body><path data-ears d="M10 -24 Q8 -31 7 -38 M13 -24 Q13 -31 14 -38" stroke="#8C6248" stroke-width="4.6" stroke-linecap="round" fill="none"/>
<circle cx="-15" cy="-11" r="4.2" fill="#FFF6E8"/><path data-front d="M8 -8 L9 -1.5" stroke="#8C6248" stroke-width="4" stroke-linecap="round"/>
<path d="M-15 -8 Q-14 -20 -2 -20 Q8 -20 13 -13 Q13 -4 5 -3 H-9 Q-15 -3 -15 -8 Z" fill="#A97B5C"/><circle cx="-7" cy="-8.5" r="6.5" fill="#8C6248"/>
<path data-back d="M-7 -7 L-9 -3 L-1 -1.5" stroke="#8C6248" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
<ellipse cx="13" cy="-19" rx="7.5" ry="6.6" fill="#A97B5C"/><ellipse cx="17.5" cy="-16.8" rx="3.4" ry="2.8" fill="#E8CDB2"/><circle cx="14.6" cy="-20.6" r="1.3" fill="#221620"/><circle cx="20.4" cy="-18" r="1" fill="#221620"/></g></g>`,
	);

export type Scene = {
	sky: [string, string];
	width: number;
	height: number;
	art: string;
	/** Más suelo por debajo, para que la tarjeta de encima no tape lo que está en él. */
	ground?: { height: number; color: string };
};

const pines = (lit: string, shade: string, ...places: [number, number, number][]) =>
	places.map(([x, y, size]) => pine({ x, y, size, lit, shade })).join('');

const violetSnow: [string, string] = ['#FBF9FF', '#D3CBF3'];

/** Los colores del logo: el cielo violeta, la luna, las montañas nevadas y la colina verde. */
const hero: Scene = {
	sky: ['#5A2FC2', '#9468E6'],
	width: 1400,
	height: 700,
	art: [
		rising(circle(1010, 330, 210, '#FFE1AE')),
		cloud({ x: 850, y: 90, size: 0.7, color: '#7A50DA', span: 1400 }),
		cloud({ x: 1310, y: 170, size: 1.1, color: '#8A5FE2', span: 1400 }),
		peak({ x: 90, y: 470, left: 230, right: 250, base: 700, lit: '#7B62CF', shade: '#6A52BF' }),
		peak({ x: 430, y: 490, left: 220, right: 240, base: 700, lit: '#7B62CF', shade: '#6A52BF' }),
		peak({ x: 690, y: 400, left: 290, right: 300, base: 700, lit: '#5B4EAE', shade: '#41368A', snow: violetSnow }),
		peak({ x: 1290, y: 350, left: 300, right: 300, base: 700, lit: '#5B4EAE', shade: '#41368A', snow: violetSnow }),
		path('M-600 600 Q200 540 640 590 T2000 560 V700 H-600 Z', '#4C9080'),
		pines('#3F8578', '#2F6B63', [60, 590, 0.9], [120, 582, 0.7], [590, 598, 0.75], [1330, 596, 1.1], [1260, 600, 0.8]),
		path('M-600 660 Q300 600 800 650 T2000 630 V700 H-600 Z', '#3C7566'),
		flock({ y: 150, color: '#8A5FE2' }),
		rabbit({ x: 470, y: 640, size: 1.7 }),
	].join(''),
};

const viewpoint: Scene = {
	sky: ['#7D76D6', '#D9CFF7'],
	width: 400,
	height: 480,
	art: [
		rising(circle(300, 120, 34, '#FFF3DC')),
		peak({ x: 70, y: 196, left: 150, right: 140, lit: '#B4ABE6', shade: '#9F95DB' }),
		peak({ x: 352, y: 182, left: 150, right: 160, lit: '#B4ABE6', shade: '#9F95DB' }),
		peak({ x: 214, y: 130, left: 168, right: 176, lit: '#8F83D6', shade: '#6C5FBD', snow: violetSnow }),
		peak({ x: 26, y: 280, left: 130, right: 150, lit: '#6A5DBB', shade: '#54489F' }),
		peak({ x: 392, y: 262, left: 150, right: 120, lit: '#6A5DBB', shade: '#54489F' }),
		path('M-600 366 Q80 322 210 350 T1000 330 V480 H-600 Z', '#CFC6F1'),
		path('M206 350 Q170 366 214 382 T190 440 H262 Q270 404 238 384 T218 350 Z', '#EDE8FC'),
		path('M-600 420 Q60 372 180 398 T1000 402 V480 H-600 Z', '#372E75'),
		cloud({ x: 110, y: 92, color: '#EFEAFD' }),
		pines('#4A3F93', '#372E75', [38, 398, 1], [350, 392, 1.15]),
		flock({ y: 110, color: '#4A3F93' }),
		hiker({ x: 128, y: 396, size: 1.25, from: [-190, 6] }),
	].join(''),
};

const trail: Scene = {
	ground: { height: 70, color: '#4C9080' },
	sky: ['#5CA7B8', '#DDF1E6'],
	width: 400,
	height: 480,
	art: [
		peak({ x: 120, y: 150, left: 170, right: 180, lit: '#93C9C4', shade: '#75B2B1', snow: ['#FBFFFD', '#CFE8E3'] }),
		peak({ x: 322, y: 186, left: 150, right: 170, lit: '#7FBBB8', shade: '#5F9FA2', snow: ['#FBFFFD', '#CFE8E3'] }),
		path('M-600 300 Q100 250 220 284 T1000 262 V480 H-600 Z', '#6DAE9B'),
		path('M-600 356 Q40 300 190 330 T1000 316 V480 H-600 Z', '#4C9080'),
		path('M228 282 Q270 292 226 306 Q150 326 196 346 Q300 368 254 398 Q206 424 120 480 H268 Q320 420 326 392 Q326 352 226 334 Q204 326 254 308 Q300 290 236 282 Z', '#F3E3BE'),
		cloud({ x: 92, y: 140, size: 0.9, color: '#F1FAF6' }),
		cloud({ x: 318, y: 118, size: 0.75, color: '#E4F4EE' }),
		pines('#3F8578', '#2F6B63', [60, 300, 0.6], [94, 296, 0.5], [330, 294, 0.6], [362, 302, 0.75]),
		pines('#2F6B63', '#22524D', [30, 392, 1.3], [380, 396, 1.2]),
		signpost({ x: 252, y: 304, size: 0.42, delay: 1.6 }),
		signpost({ x: 152, y: 334, size: 0.55, delay: 1.15 }),
		signpost({ x: 286, y: 372, size: 0.7, delay: 0.7 }),
		flock({ y: 150, color: '#2F6B63' }),
		hiker({ x: 196, y: 414, from: [-70, 58] }),
	].join(''),
};

const camp: Scene = {
	ground: { height: 80, color: '#4A357D' },
	sky: ['#C58BC9', '#FFDCCB'],
	width: 400,
	height: 480,
	art: [
		rising(circle(118, 214, 46, '#FFF0D6')),
		peak({ x: 26, y: 232, left: 150, right: 150, lit: '#C79AD2', shade: '#B184C4' }),
		peak({ x: 268, y: 156, left: 170, right: 190, lit: '#A97CC6', shade: '#8661B0', snow: ['#FFF7F3', '#E9CBE4'] }),
		path('M-600 322 Q60 288 200 314 T1000 296 V480 H-600 Z', '#7E5CAE'),
		path('M-600 372 Q100 334 220 350 T1000 346 V480 H-600 Z', '#4A357D'),
		cloud({ x: 296, y: 128, color: '#F9DCE6' }),
		pines('#5D438F', '#483377', [34, 330, 0.9], [72, 322, 0.65], [368, 330, 1.05]),
		crate({ x: 104, y: 390, full: 0.6, color: '#8B62F0', delay: 0.3 }),
		crate({ x: 200, y: 394, full: 0.28, color: '#F0925E', delay: 0.65 }),
		crate({ x: 296, y: 390, full: 1, color: '#3E9C8B', delay: 1 }),
	].join(''),
};

const night: Scene = {
	sky: ['#1B1645', '#5A4BA6'],
	width: 400,
	height: 480,
	art: [
		stars(),
		rising(at({ x: 312, y: 99 }, path('M0 -30 A30 30 0 1 0 21 9 A25 25 0 0 1 0 -30 Z', '#FFF0CC'))),
		peak({ x: 86, y: 206, left: 160, right: 150, lit: '#453B8C', shade: '#382F77' }),
		peak({ x: 300, y: 176, left: 180, right: 180, lit: '#4F449B', shade: '#3B327C', snow: ['#C9C0F2', '#8F84CC'] }),
		path('M-600 330 Q90 290 210 322 T1000 300 V480 H-600 Z', '#2C2461'),
		path('M-600 376 Q80 340 220 356 T1000 352 V480 H-600 Z', '#17123A'),
		cloud({ x: 106, y: 150, size: 0.8, color: '#4A3F93' }),
		pines('#221B4F', '#18133C', [34, 352, 1.2], [76, 344, 0.85], [374, 350, 1.25]),
		tent({ x: 206, y: 384, size: 1.25 }),
	].join(''),
};

const summit: Scene = {
	sky: ['#6E5FD0', '#FFD9B8'],
	width: 400,
	height: 480,
	art: [
		rising(circle(200, 236, 92, '#FFE9C2', 0.45) + circle(200, 236, 56, '#FFF4DC')),
		peak({ x: 52, y: 272, left: 130, right: 130, lit: '#A690D8', shade: '#8C76C8' }),
		peak({ x: 352, y: 262, left: 130, right: 140, lit: '#A690D8', shade: '#8C76C8' }),
		cloud({ x: 70, y: 352, size: 1.3, color: '#F7E3E4' }),
		cloud({ x: 344, y: 346, size: 1.3, color: '#F7E3E4' }),
		'<polygon points="196,304 128,362 84,376 -40,480 460,480 330,384 292,372 262,322 236,306" fill="#5B4EAE"/>',
		'<polygon points="236,306 214,338 246,372 224,410 262,480 460,480 330,384 292,372 262,322" fill="#41368A"/>',
		'<polygon points="196,304 160,335 184,330 198,346 214,328 236,306" fill="#FBF9FF"/>',
		'<polygon points="236,306 214,328 228,342 240,330 256,338 262,322" fill="#D3CBF3"/>',
		cloud({ x: 76, y: 140, size: 0.85, color: '#EBDDF5' }),
		flag({ x: 246, y: 312 }),
		flock({ y: 176, color: '#5B4EAE' }),
		hiker({ x: 204, y: 308, size: 0.8, from: [-54, 44] }),
	].join(''),
};

/** El valle al atardecer, con el conejo que recuerda anotar. */
const valley: Scene = {
	sky: ['#C58BC9', '#FFDCCB'],
	width: 560,
	height: 400,
	art: [
		rising(circle(150, 150, 44, '#FFF0D6')),
		peak({ x: 20, y: 200, left: 180, right: 190, base: 400, lit: '#C79AD2', shade: '#B184C4' }),
		peak({ x: 410, y: 90, left: 230, right: 250, base: 400, lit: '#A97CC6', shade: '#8661B0', snow: ['#FFF7F3', '#E9CBE4'] }),
		path('M-600 290 Q80 240 280 280 T1400 250 V400 H-600 Z', '#7E5CAE'),
		cloud({ x: 290, y: 80, size: 0.8, color: '#F9DCE6', span: 560 }),
		pines('#5D438F', '#483377', [50, 312, 1.1], [104, 304, 0.8], [510, 312, 1.2]),
		path('M-600 350 Q140 300 320 328 T1400 320 V400 H-600 Z', '#4A357D'),
		flock({ y: 170, color: '#7E5CAE' }),
		rabbit({ x: 270, y: 346, size: 2.6 }),
	].join(''),
};

export const scenes: Record<SceneName, Scene> = { hero, viewpoint, trail, camp, night, summit, valley };
export type SceneName = 'hero' | 'viewpoint' | 'trail' | 'camp' | 'night' | 'summit' | 'valley';
