import {
	BackSide,
	BufferAttribute,
	BufferGeometry,
	Group,
	MathUtils,
	Mesh,
	Points,
	ShaderMaterial,
	SphereGeometry,
	Vector3,
} from 'three';
import { moment } from './timeline';

const { sin, cos, PI } = Math;

/** El cielo con su sol, su luna y sus estrellas. Sigue a la cámara. */
export function makeSky() {
	const sky = new Group();
	const uniforms = {
		top: { value: moment.top },
		low: { value: moment.low },
		light: { value: moment.light },
		sun: { value: new Vector3() },
		moon: { value: new Vector3() },
		night: { value: 0 },
	};
	const dome = new Mesh(
		new SphereGeometry(200, 32, 24),
		new ShaderMaterial({
			side: BackSide,
			depthWrite: false,
			uniforms,
			vertexShader: `
				varying vec3 way;
				void main() {
					way = position;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
				}`,
			fragmentShader: `
				uniform vec3 top, low, light, sun, moon;
				uniform float night;
				varying vec3 way;
				void main() {
					vec3 d = normalize(way);
					vec3 color = mix(low, top, smoothstep(0.02, 0.5, d.y));
					float near = max(dot(d, sun), 0.0);
					color += light * (pow(near, 24.0) * 0.22 + pow(near, 200.0) * 0.25) * (1.0 - night);
					color = mix(color, vec3(1.0, 0.9, 0.68), smoothstep(0.9986, 0.9988, near));
					float disc = dot(d, moon);
					color += vec3(0.35, 0.4, 0.7) * pow(max(disc, 0.0), 60.0) * 0.3 * night;
					// La luna, menguante: a un círculo le falta otro.
					float bite = dot(d, normalize(moon + vec3(0.035, 0.018, 0.0)));
					float crescent = smoothstep(0.9984, 0.9987, disc) * (1.0 - smoothstep(0.9982, 0.9985, bite));
					color = mix(color, vec3(1.0, 0.95, 0.82), crescent * night);
					gl_FragColor = vec4(color, 1.0);
					#include <colorspace_fragment>
				}`,
		}),
	);
	dome.renderOrder = -2;

	const spots = new Float32Array(420 * 3);
	const seeds = new Float32Array(420);
	for (let i = 0; i < 420; i++) {
		const turn = Math.random() * PI * 2;
		const y = 0.08 + Math.random() * 0.9;
		const flat = Math.sqrt(1 - y * y);
		spots.set([cos(turn) * flat * 190, y * 190, sin(turn) * flat * 190], i * 3);
		seeds[i] = Math.random();
	}
	const points = new BufferGeometry();
	points.setAttribute('position', new BufferAttribute(spots, 3));
	points.setAttribute('seed', new BufferAttribute(seeds, 1));
	const clock = { value: 0 };
	const ratio = { value: 1 };
	const stars = new Points(
		points,
		new ShaderMaterial({
			transparent: true,
			depthWrite: false,
			uniforms: { night: uniforms.night, clock, ratio },
			vertexShader: `
				attribute float seed;
				uniform float clock, ratio;
				varying float glow;
				void main() {
					glow = 0.55 + 0.45 * sin(clock * (0.6 + seed) + seed * 40.0);
					gl_PointSize = (2.0 + seed * seed * 3.4) * ratio;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
				}`,
			fragmentShader: `
				uniform float night;
				varying float glow;
				void main() {
					float edge = smoothstep(0.5, 0.25, length(gl_PointCoord - 0.5));
					gl_FragColor = vec4(1.0, 0.97, 0.9, edge * glow * night);
				}`,
		}),
	);
	stars.renderOrder = -1;
	sky.add(dome, stars);

	/** Salen por la derecha y se ponen por la izquierda, detrás de las montañas. */
	const place = (into: Vector3, from: number, hour: number, high: number) => {
		const turn = ((hour - from) / 12) * PI;
		return into.set(cos(turn) * 0.5, sin(turn) * high + 0.06, -0.85).normalize();
	};

	return {
		sky,
		ratio,
		sun: uniforms.sun.value,
		/** Devuelve qué tan de noche es, de 0 a 1. */
		update(hour: number, time: number) {
			const today = hour % 24;
			place(uniforms.sun.value, 4.4, today, 0.62);
			place(uniforms.moon.value, 18, today < 12 ? today + 24 : today, 0.24);
			const night =
				today > 12 ? MathUtils.smoothstep(today, 18.2, 20.5) : 1 - MathUtils.smoothstep(today, 3.5, 6);
			uniforms.night.value = night;
			stars.visible = night > 0.01;
			clock.value = time;
			return night;
		},
	};
}
