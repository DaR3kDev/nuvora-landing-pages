// Cómo se mueven los personajes de los paisajes. Las cuentas son las de la app
// (nuvora/src/shared/ui/art/scenery), pasadas de Reanimated al DOM.

/** Dibuja su cuadro en un momento, en segundos desde que el paisaje se vio. */
export type Actor = (clock: number) => void;

const { sin, cos, asin, min, max, abs, round, floor, ceil, PI } = Math;

/** La parte del lienzo que se ve de lado a lado: lo demás lo corta el marco. */
function visible(svg: SVGSVGElement) {
	const { width, height } = svg.viewBox.baseVal;
	const box = { width: svg.clientWidth, height: svg.clientHeight };
	const half = box.width / max(box.width / width, box.height / height, 0.01) / 2;
	return { from: width / 2 - half, to: width / 2 + half };
}

function rabbit(root: SVGGElement, svg: SVGSVGElement): Actor {
	const home = Number(root.dataset.rabbit);
	const size = Number(root.dataset.size);
	const part = (name: string) => root.querySelector(`[data-${name}]`) as SVGElement;
	const [shadow, body, ears, front, back] = ['shadow', 'body', 'ears', 'front', 'back'].map(part);
	const HOP = 0.62;
	const REST = 4;
	const reach = 27 * size;
	return (clock) => {
		const { from, to } = visible(svg);
		// En una pantalla angosta su lugar puede quedar por fuera.
		const place = home > from + 40 && home < to - 40 ? home : (from + to) / 2;
		const margin = 40 * size;
		const before = ceil((place - from + margin) / reach);
		const start = place - before * reach;
		const hops = ceil((to + margin - start) / reach);
		const at = (clock + before * HOP) % (hops * HOP + REST + 3);
		const sitting = at >= before * HOP && at < before * HOP + REST;
		const moving = at < before * HOP ? at : max(at - REST, before * HOP);
		const count = min(moving / HOP, hops);
		const hop = floor(count);
		// Se recoge en el suelo, y luego salta.
		const air = sitting ? 0 : min(max((count - hop - 0.28) / 0.62, 0), 1);
		const up = 4 * air * (1 - air);
		const x = (start + (hop + air) * reach - home) / size;
		const flying = air > 0 && air < 1;
		const turn = flying ? sin((air - 0.5) * PI) * 17 * min(up * 3, 1) : 0;
		const breath = sitting ? sin(clock * 6) * 0.012 : 0;
		const beat = (clock + 0.6) % 1.7;
		const twitch = sitting && beat < 0.45 ? sin((beat / 0.45) * PI * 3) * 2.5 : 0;
		const push = sin(min(air * 1.6, 1) * PI) * up;
		root.setAttribute('transform', `translate(${x} 0)`);
		shadow.setAttribute('opacity', String(0.35 * (1 - up * 0.5)));
		shadow.setAttribute('transform', `scale(${1 - up * 0.25} 1)`);
		body.setAttribute(
			'transform',
			`translate(0 ${-up * 15}) rotate(${turn}) scale(${1 + up * 0.08} ${1 - up * 0.05 + breath})`,
		);
		back.setAttribute('d', `M-7 -7 L${-9 - push * 7} ${-3 + push * 2} L${-1 - push * 19} ${-1.5 + push * 2}`);
		front.setAttribute('d', `M8 -8 L${9 + up * 8} ${-1.5 - up * 2}`);
		ears.setAttribute(
			'd',
			`M10 -24 Q${8 - up * 5} -31 ${7 - up * 11 + twitch} ${-38 + up * 9} M13 -24 Q${13 - up * 5} -31 ${14 - up * 12 - twitch * 0.5} ${-38 + up * 8}`,
		);
	};
}

const LEG = 44;

/** Camina hasta su punto y, al llegar, mira lo que viene. */
function hiker(root: SVGGElement): Actor {
	const [fromX, fromY] = (root.dataset.hiker ?? '0,0').split(',').map(Number);
	const size = Number(root.dataset.size);
	const part = (name: string) => root.querySelector(`[data-${name}]`) as SVGElement;
	const [pole, arm, hand, boots, body, head] = ['pole', 'arm', 'hand', 'boots', 'body', 'head'].map(part);
	const legs = ([1, -1] as const).map((side) => ({ side, path: root.querySelector(`[data-leg="${side}"]`) as SVGElement }));
	const distance = abs(fromX) / size;
	// Tantos pasos como pide el camino, para que los pies no resbalen.
	const steps = max(round(distance / 34), 1);
	const stride = asin(min(distance / steps / (2 * LEG), 0.6));
	const duration = 0.5 + steps * 0.52;
	return (clock) => {
		const t = min(max((clock - 0.25) / duration, 0), 1);
		const left = (1 - t) ** 1.6;
		const turn = PI / 2 - left * PI * steps;
		const hip = -4 - LEG * cos(stride * cos(turn));
		const moving = min(left * steps * 1.5, 1);
		root.setAttribute('transform', `translate(${(left * fromX) / size} ${(left * fromY) / size})`);

		let soles = '';
		for (const { side, path } of legs) {
			const phase = side === 1 ? turn : turn + PI;
			const open = stride * cos(phase);
			// La rodilla solo se dobla para llevar el pie adelante.
			const bend = max(-sin(phase), 0) * 0.95 * moving;
			const x = side * 7;
			const kneeX = x + (LEG / 2) * sin(open + bend * 0.45);
			const kneeY = hip + (LEG / 2) * cos(open + bend * 0.45);
			const footX = kneeX + (LEG / 2) * sin(open - bend * 0.75);
			const footY = kneeY + (LEG / 2) * cos(open - bend * 0.75);
			const tilt = bend * 0.6;
			path.setAttribute('d', `M${x} ${hip} L${kneeX} ${kneeY} L${footX} ${footY - 2}`);
			soles += `M${footX - 4 * cos(tilt)} ${footY + 2 - 4 * sin(tilt)} L${footX + 6 * cos(tilt)} ${footY + 2 + 6 * sin(tilt)} `;
		}
		boots.setAttribute('d', soles);

		const swing = -cos(turn);
		const lift = max(sin(turn), 0);
		const handX = 35 + 8 * swing;
		const handY = hip - 15;
		pole.setAttribute('d', `M${handX} ${handY} L${41 + 18 * swing} ${-lift * moving * 9}`);
		arm.setAttribute('d', `M12 ${hip - 36} L${25 + 3 * swing} ${hip - 20} L${handX} ${handY}`);
		hand.setAttribute('cx', String(handX));
		hand.setAttribute('cy', String(handY));

		const breath = sin(clock * 1.9) * (1 - moving);
		const look = min(max(sin(clock * 0.55) * 2, -1), 1) * (1 - moving);
		const down = hip + 4 + LEG;
		body.setAttribute(
			'transform',
			`translate(0 ${down}) rotate(${moving * (2.5 + sin(turn * 2) * 1.2)}) scale(1 ${1 + breath * 0.012})`,
		);
		head.setAttribute(
			'transform',
			`translate(${look * 1.8 + moving * 4} ${down - breath}) rotate(${look * 1.2})`,
		);
	};
}

const birds = [
	{ dx: 24, dy: 0, size: 1, pace: 13 },
	{ dx: -10, dy: 13, size: 0.82, pace: 14.5 },
	{ dx: 50, dy: 16, size: 0.74, pace: 15.5 },
];

/** Cruzan el cielo, y al rato vuelven a pasar. */
function flock(root: SVGGElement, svg: SVGSVGElement): Actor {
	const y = Number(root.dataset.flock);
	const wings = [...root.querySelectorAll('path')];
	return (t) => {
		const { from, to } = visible(svg);
		const span = to - from + 120;
		const at = (t * 34 + 20) % (span * 1.5);
		root.setAttribute('visibility', at < span ? 'visible' : 'hidden');
		if (at >= span) return;
		root.setAttribute(
			'transform',
			`translate(${from - 80 + at} ${y + sin(at / 60) * 7 - (at / span) * 22}) rotate(${cos(at / 60) * 3 - 3})`,
		);
		birds.forEach(({ dx, dy, size, pace }, index) => {
			// Aletean unas veces, y luego planean.
			const beating = min(max(sin(t * 1.15 + dx) * 3 + 1.4, 0), 1);
			const turn = t * pace + dx;
			const wing = 0.7 + (sin(turn) - 0.7) * beating;
			const tip = 0.35 + (sin(turn - 0.9) - 0.35) * beating;
			const x = dx + sin(t * 0.8 + dy) * 3;
			const top = dy + sin(t * 0.6 + dx) * 3 - cos(turn) * 1.6 * beating;
			const reach = (12.5 - abs(tip) * 2.5) * size;
			const wingY = top - (2.5 + 7 * wing) * size;
			const tipY = top + (1 - 8.5 * tip) * size;
			wings[index].setAttribute(
				'd',
				`M${x - reach} ${tipY} Q${x - 6 * size} ${wingY} ${x} ${top} Q${x + 6 * size} ${wingY} ${x + reach} ${tipY}`,
			);
		});
	};
}

/** La tela de la bandera. La onda crece al alejarse del asta. */
function cloth(path: SVGPathElement): Actor {
	const start = Number(path.dataset.cloth);
	return (clock) => {
		const turn = clock * 5.5;
		const edge = (x: number, y: number, late: number) =>
			`${x} ${y + sin(turn - x * 0.12 - late) * (0.6 + x * 0.085)}`;
		const across = (step: number) => start + ((60 - start) * step) / 8;
		const points: string[] = [];
		for (let step = 0; step <= 8; step++) points.push(edge(across(step), -90, 0));
		points.push(edge(51, -73, 0.2));
		for (let step = 8; step >= 0; step--) points.push(edge(across(step), -57, 0.4));
		path.setAttribute('d', `M${points.join(' L')} Z`);
	};
}

export function actorsOf(target: Element): Actor[] {
	const svg = target.querySelector<SVGSVGElement>('.scene');
	if (!svg) return [];
	const all = <T extends SVGElement>(name: string) => [...svg.querySelectorAll<T>(`[data-${name}]`)];
	return [
		...all<SVGGElement>('rabbit').map((root) => rabbit(root, svg)),
		...all<SVGGElement>('hiker').map((root) => hiker(root)),
		...all<SVGGElement>('flock').map((root) => flock(root, svg)),
		...all<SVGPathElement>('cloth').map((path) => cloth(path)),
	];
}
