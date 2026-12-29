import { Color, MathUtils } from 'three';

// El viaje: una parada por capítulo. `t` va de una a otra, 0 en la portada y 6 en la despedida.
// Las estaciones ya están en el terreno (blender/nuvora.py); aquí van la hora y la cámara.

type Stop = {
	/** Dónde se sienta el conejo, sobre el camino. */
	x: number;
	/** Cuánto gira hacia la cámara al sentarse. */
	yaw: number;
	/** Horas desde la medianoche del primer día. */
	hour: number;
	/** Cielo arriba, cielo en el horizonte y luz. */
	top: string;
	low: string;
	light: string;
	power: number;
	/** Luz que llega de todas partes. */
	air: number;
	/** Cámara: hacia dónde mira desde el conejo, qué tan lejos y qué tan alto. */
	ahead: number;
	far: number;
	up: number;
	look: number;
	/** De qué lado queda el texto: el conejo se corre hacia el otro. */
	text: -1 | 0 | 1;
};

const stops: Stop[] = [
	{ x: 0, yaw: -1.05, hour: 6.4, top: '#4a2aa8', low: '#f5a9bf', light: '#ffd3b5', power: 2.5, air: 1.5, ahead: 0, far: 7.6, up: 1.5, look: 2.1, text: -1 },
	{ x: 21, yaw: -0.8, hour: 9.5, top: '#4d86ea', low: '#cbe6fb', light: '#fff0d6', power: 2.9, air: 1.9, ahead: 0, far: 9.4, up: 2.3, look: 2.3, text: -1 },
	{ x: 44, yaw: -1.2, hour: 12.6, top: '#2a7fdc', low: '#b4e4f3', light: '#fffaf0', power: 3.2, air: 2, ahead: 1, far: 10.4, up: 2.6, look: 2.5, text: -1 },
	{ x: 64.8, yaw: -0.5, hour: 17.7, top: '#5836a6', low: '#ffab6b', light: '#ffbd8a', power: 2.9, air: 1.5, ahead: 3.1, far: 12.6, up: 3, look: 2.3, text: -1 },
	{ x: 90, yaw: -0.75, hour: 22, top: '#0b0e2c', low: '#33327a', light: '#a9bcff', power: 1.3, air: 1.05, ahead: 2.2, far: 11, up: 1.7, look: 2.9, text: -1 },
	{ x: 118.4, yaw: -0.7, hour: 30.3, top: '#6a4bd8', low: '#ffc79f', light: '#ffd9b0', power: 2.8, air: 1.6, ahead: 1, far: 9.4, up: 1.6, look: 2.2, text: -1 },
	{ x: 118.4, yaw: -1.35, hour: 32.4, top: '#5a8df0', low: '#d9ecff', light: '#fff0d6', power: 3, air: 1.9, ahead: 0.6, far: 7.4, up: 1.3, look: 1.7, text: -1 },
];

export const LAST = stops.length - 1;
const colors = stops.map(({ top, low, light }) => ({ top: new Color(top), low: new Color(low), light: new Color(light) }));

const seasons = [
	{ from: -99, name: 'Primavera' },
	{ from: 32, name: 'Verano' },
	{ from: 56, name: 'Otoño' },
	{ from: 80, name: 'Invierno' },
	{ from: 106, name: 'Primavera' },
];

/** La estación en un punto del camino, y cuánto falta para que mande la siguiente. */
export function seasonAt(x: number) {
	const index = seasons.findLastIndex(({ from }) => x >= from);
	const next = seasons[index + 1];
	return {
		index: index % 4,
		next: (index + 1) % 4,
		mix: next ? MathUtils.smoothstep(x, next.from - 6, next.from + 1) : 0,
		name: seasons[index].name,
	};
}

export const moment = { top: new Color(), low: new Color(), light: new Color() };

/** Todo lo que depende de por dónde va el viaje. */
export function read(t: number) {
	const index = Math.min(Math.floor(t), LAST - 1);
	const part = MathUtils.clamp(t - index, 0, 1);
	const [a, b] = [stops[index], stops[index + 1]];
	const mix = (key: Exclude<keyof Stop, 'top' | 'low' | 'light'>) => MathUtils.lerp(a[key], b[key], part);
	for (const key of ['top', 'low', 'light'] as const)
		moment[key].lerpColors(colors[index][key], colors[index + 1][key], part);
	return {
		x: mix('x'),
		yaw: (part < 0.5 ? a : b).yaw,
		hour: mix('hour'),
		power: mix('power'),
		air: mix('air'),
		ahead: mix('ahead'),
		far: mix('far'),
		// En el camino se aleja un poco, para ver más paisaje.
		back: Math.sin(part * Math.PI) * (index === LAST - 1 ? 0 : 2),
		up: mix('up'),
		look: mix('look'),
		text: mix('text'),
	};
}
