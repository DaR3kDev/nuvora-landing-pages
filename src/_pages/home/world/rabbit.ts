import { MathUtils, type Object3D, Vector3 } from 'three';

const { sin, cos, max, min, abs, sign, exp, sqrt, PI } = Math;
const { damp, clamp, smoothstep } = MathUtils;

/** Cuánto se abre hacia quien lee mientras salta, para que se le vea la cara. */
const OPEN = 0.5;

type Now = {
	/** A dónde va, y qué tan rápido cambia eso. */
	target: number;
	speed: number;
	/** Hacia dónde mira al sentarse. */
	sit: number;
	/** A dónde está quien lee, visto desde el conejo. */
	reader: number;
	lookX: number;
	lookY: number;
	/** Aparece en su lugar, sin recorrer el camino. */
	jump: boolean;
	still: boolean;
};

/**
 * Mueve las piezas del conejo de Blender. No se arrastra detrás del scroll: da saltos completos,
 * más largos si va lejos, y entre uno y otro toca el suelo sin resbalar.
 */
export function makeRabbit(root: Object3D, pathAt: (x: number, into: Vector3) => Vector3) {
	const part = (name: string) => {
		const found = root.getObjectByName(name);
		if (!found) throw new Error(`Al conejo le falta ${name}`);
		return found;
	};
	const [body, head, eyes] = ['Body', 'Head', 'Eyes'].map(part);
	const ears = ['EarL', 'EarR'].map(part);
	const back = ['LegBackL', 'LegBackR'].map(part);
	const front = ['LegFrontL', 'LegFrontR'].map(part);
	const floor = body.position.y;
	const rest = ears.map(({ rotation }) => rotation.z);
	const at = new Vector3();
	const before = new Vector3();
	const after = new Vector3();

	let x = 0;
	let hop: { from: number; length: number; time: number; lasts: number; high: number; crouch: number } | undefined;
	let idle = 0;
	let landed = 0;
	let yaw = 0;
	let slope = 0;
	let calm = 1;
	let squash = 0;
	let stretch = 0;
	let legs = { back: 0, front: 0 };
	let flap = 0;
	let flapSpeed = 0;
	let cheer = -9;

	return {
		root,
		/** Salta de alegría. */
		cheer(time: number) {
			if (time - cheer > 1.4) cheer = time;
		},
		update(dt: number, time: number, now: Now) {
			if (now.jump || now.still) {
				x = now.target;
				hop = undefined;
				idle = 1;
			}
			const gap = now.target - x;
			if (!hop && !now.still) {
				// Apunta a donde va a estar la página al caer, para no quedarse atrás.
				const lead = gap + now.speed * 0.42;
				if (abs(lead) > 0.7 && sign(lead) === sign(gap || lead)) {
					hop = {
						from: x,
						length: lead,
						time: 0,
						lasts: 0.36 + min(abs(lead), 7) * 0.016,
						high: min(0.24 + 0.32 * sqrt(abs(lead)), 1.05),
						// Con prisa casi no se recoge: despega apenas cae.
						crouch: 0.2 / (1 + abs(now.speed) * 0.25),
					};
				} else if (abs(now.speed) < 0.4) x = damp(x, now.target, 5, dt);
			}

			let up = 0;
			let rise = 0;
			let crouch = 0;
			let tilt = 0;
			let kick = 0;
			let reach = 0;
			if (hop) {
				hop.time += dt;
				const part = min(hop.time / hop.lasts, 1);
				const air = clamp((part - hop.crouch) / (1 - hop.crouch), 0, 1);
				crouch = sin(min(part / hop.crouch, 1) * PI) * 0.8;
				// Si la página acelera o frena, corrige en el aire.
				hop.length = now.target + now.speed * (hop.lasts - min(hop.time, hop.lasts)) - hop.from;
				x = hop.from + hop.length * air;
				up = 4 * air * (1 - air) * hop.high;
				rise = part > hop.crouch ? 1 - 2 * air : 0;
				tilt = rise * 0.42 * sin(air * PI);
				kick = sin(min(air * 1.5, 1) * PI);
				reach = sin(clamp(air * 1.4 - 0.4, 0, 1) * PI * 0.8);
				if (part === 1) {
					landed = min(hop.high, 1);
					hop = undefined;
				}
				idle = 0;
			} else idle += dt;
			landed *= exp(-dt * 11);
			calm = now.still ? 0 : damp(calm, idle > 0.15 ? 1 : 0, 6, dt);

			const party = clamp((time - cheer) / 0.62, 0, 2);
			const joy = party < 2 ? abs(sin(party * PI)) : 0;

			pathAt(x, at);
			pathAt(x - 0.5, before);
			pathAt(x + 0.5, after);
			slope = damp(slope, Math.atan2(after.y - before.y, 1) * 0.6, 8, dt);
			const way = -Math.atan2(after.z - before.z, 1);
			// Primero termina de llegar, y luego se vuelve hacia quien lee.
			const wanted = hop ? (hop.length > 0 ? way - OPEN : way - PI + OPEN) : idle > 0.25 ? now.sit : yaw;
			yaw = now.jump ? now.sit : damp(yaw, wanted, hop ? 11 : 4.5, dt);
			root.position.copy(at);
			root.rotation.set(0, yaw + (party < 2 ? sin(party * PI) * 0.25 : 0), 0);

			squash = damp(squash, crouch * 0.13 + landed * 0.2, 26, dt);
			stretch = damp(stretch, min(up, 1) * abs(rise) * 0.14, 20, dt);
			const breath = sin(time * 2.2) * 0.014 * calm;
			body.position.y = floor + up + joy * 0.6 - squash * 0.55;
			body.rotation.z = damp(body.rotation.z, tilt + slope * cos(yaw), 20, dt);
			body.scale.set(1 + squash * 0.5 + stretch, 1 - squash + breath - stretch * 0.5, 1 + squash * 0.4 - stretch * 0.4);
			legs = {
				back: damp(legs.back, -kick * 1.1 - joy * 0.5, 22, dt),
				front: damp(legs.front, reach * 0.95 + kick * 0.25 + joy, 22, dt),
			};
			back.forEach((leg, index) => {
				leg.rotation.z = legs.back * (1 - index * 0.08);
			});
			front.forEach((leg, index) => {
				leg.rotation.z = legs.front * (1 - index * 0.14);
			});

			// Saltando mira por dónde va. Sentado mira a quien lee, y a ratos lo que tiene delante.
			const ahead = hop ? (hop.length > 0 ? way : way - PI) + sign(hop.length) * -0.12 : 0;
			const away = smoothstep(sin(time * 0.55 - 0.6), 0.72, 0.92) * 0.55;
			const toReader = now.reader + away + now.lookX * 0.45;
			const turn = clamp((hop ? ahead : toReader) - yaw, -0.85, 0.85);
			head.rotation.y = now.still || now.jump ? clamp(now.reader - yaw, -0.85, 0.85) : damp(head.rotation.y, turn, hop ? 9 : 5, dt);
			head.rotation.z = damp(head.rotation.z, now.lookY * 0.22 * calm - body.rotation.z * 0.8, 12, dt);
			head.rotation.x = damp(head.rotation.x, sin(time * 0.37) * 0.07 * calm, 4, dt);

			// Las orejas van sueltas: se quedan atrás al subir y rebotan al caer.
			const step = min(dt, 0.033);
			flapSpeed += ((max(rise, 0) * 0.75 + min(rise, 0) * 0.35 + joy * 0.35 - flap) * 130 - flapSpeed * 13) * step;
			flap += flapSpeed * step;
			const beat = time % 3.7;
			ears.forEach((ear, index) => {
				const twitch = beat < 0.4 && index === Math.floor(time / 3.7) % 2 ? sin((beat / 0.4) * PI * 3) * 0.11 * calm : 0;
				ear.rotation.z = rest[index] + clamp(flap, -0.45, 0.95) * (1 - index * 0.12) + twitch;
			});
			const blink = (time + 1.3) % 4.3;
			eyes.scale.y = blink < 0.16 && !now.still ? max(abs(blink / 0.08 - 1), 0.08) : 1;
			return at;
		},
	};
}
