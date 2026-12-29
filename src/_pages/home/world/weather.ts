import {
	Color,
	DoubleSide,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Mesh,
	PlaneGeometry,
	ShaderMaterial,
	Vector3,
} from 'three';
import { seasonAt } from './timeline';

// Lo que trae el aire en cada estación: pétalos, polen, hojas y nieve.
const kinds = [
	{ colors: ['#fbd3e2', '#ef9fc3'], size: 0.085, fall: 0.55, drift: 0.9, spin: 1.6, share: 0.5 },
	{ colors: ['#fff3bf', '#ffe07a'], size: 0.04, fall: -0.12, drift: 0.35, spin: 0.4, share: 0.35 },
	{ colors: ['#e98b4e', '#c4523b'], size: 0.1, fall: 0.8, drift: 1.2, spin: 2.2, share: 0.5 },
	{ colors: ['#ffffff', '#dfe6ff'], size: 0.06, fall: 1.15, drift: 0.5, spin: 0, share: 1 },
];

export function makeWeather(count: number) {
	const geometry = new InstancedBufferGeometry();
	const plane = new PlaneGeometry(1, 1);
	geometry.index = plane.index;
	geometry.attributes = plane.attributes;
	geometry.setAttribute(
		'seed',
		new InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, Math.random), 4),
	);
	geometry.instanceCount = count;
	const season = { value: 0 };
	const next = { value: 1 };
	const mix = { value: 0 };
	const clock = { value: 0 };
	const center = { value: new Vector3() };
	const shine = { value: new Color(1, 1, 1) };
	const mesh = new Mesh(
		geometry,
		new ShaderMaterial({
			transparent: true,
			depthWrite: false,
			side: DoubleSide,
			uniforms: {
				season,
				next,
				mix,
				clock,
				center,
				shine,
				first: { value: kinds.map(({ colors }) => new Color(colors[0])) },
				second: { value: kinds.map(({ colors }) => new Color(colors[1])) },
				shape: { value: kinds.flatMap(({ size, fall, drift, spin }) => [size, fall, drift, spin]) },
				share: { value: kinds.map(({ share }) => share) },
			},
			vertexShader: `
				attribute vec4 seed;
				uniform float season, next, mix, clock;
				uniform vec3 center, first[4], second[4];
				uniform float shape[16], share[4];
				varying vec3 tint;
				varying vec2 spot;
				varying float round;
				const vec3 box = vec3(30.0, 13.0, 22.0);
				void main() {
					// Cada copo cambia de estación en su momento.
					int kind = int((mix > 0.02 + seed.w * 0.96 ? next : season) + 0.5);
					float size = shape[kind * 4], fall = shape[kind * 4 + 1];
					float drift = shape[kind * 4 + 2], spin = shape[kind * 4 + 3];
					vec3 at = seed.xyz * box;
					at.y -= clock * fall * (0.7 + seed.w * 0.6);
					at.x -= clock * drift * (0.6 + seed.x * 0.8);
					at.x += sin(clock * 0.9 + seed.z * 40.0) * 0.5;
					at.z += cos(clock * 0.7 + seed.y * 40.0) * 0.4;
					at = mod(at - center, box) - box * 0.5 + center;
					vec3 view = (viewMatrix * vec4(at, 1.0)).xyz;
					float turn = seed.x * 6.28 + clock * spin * (seed.y - 0.3);
					vec2 corner = position.xy * vec2(1.0, spin > 1.0 ? 0.3 + 0.7 * abs(sin(clock * spin * 0.8 + seed.z * 9.0)) : 1.0);
					corner = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * corner;
					// Se encoge antes de cambiar, y crece siendo otro.
					float change = mix > 0.0 && mix < 1.0 ? smoothstep(0.0, 0.08, abs(mix - 0.02 - seed.w * 0.96)) : 1.0;
					float shown = change * step(fract(seed.w * 7.31), share[kind]) * smoothstep(2.5, 5.0, -view.z);
					view.xy += corner * size * (0.7 + seed.y * 0.7) * 2.0 * shown;
					tint = seed.z > 0.5 ? first[kind] : second[kind];
					spot = position.xy * 2.0;
					round = spin > 1.0 ? 0.0 : 1.0;
					gl_Position = projectionMatrix * vec4(view, 1.0);
				}`,
			fragmentShader: `
				uniform vec3 shine;
				varying vec3 tint;
				varying vec2 spot;
				varying float round;
				void main() {
					float far = length(spot);
					// Pétalos y hojas terminan en punta.
					float leaf = max(length(spot - vec2(0.0, 0.55)), length(spot + vec2(0.0, 0.55))) - 0.2;
					float alpha = mix(1.0 - step(1.0, leaf), smoothstep(1.0, 0.35, far), round);
					if (alpha < 0.02) discard;
					gl_FragColor = vec4(tint * shine, alpha);
					#include <colorspace_fragment>
				}`,
		}),
	);
	mesh.frustumCulled = false;
	return {
		mesh,
		update(x: number, at: Vector3, time: number, night: number) {
			const now = seasonAt(x);
			season.value = now.index;
			next.value = now.next;
			mix.value = now.mix;
			center.value.copy(at);
			clock.value = time;
			shine.value.setScalar(1 - night * 0.25);
		},
	};
}
