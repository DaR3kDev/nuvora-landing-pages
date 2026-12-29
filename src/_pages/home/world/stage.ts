import {
	Color,
	DirectionalLight,
	Fog,
	HemisphereLight,
	MathUtils,
	type Object3D,
	PerspectiveCamera,
	Scene,
	Vector3,
	WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { makeRabbit } from './rabbit';
import { makeScenery } from './scenery';
import { makeSky } from './sky';
import { LAST, moment, read, seasonAt } from './timeline';
import { makeWeather } from './weather';

const { clamp, damp, lerp, smoothstep } = MathUtils;

/** La parte de cada capítulo en que todo espera, y en la que el conejo llega al siguiente. */
const HOLD = 0.3;
const ARRIVE = 0.97;
/** Lo que mide el conejo, con orejas, y la mitad de su ancho. */
const TALL = 3.1;
const HALF = 1.3;
const LENS = 38;
const SLOPE = Math.tan(MathUtils.degToRad(LENS / 2));

/** Sigue un valor como un resorte sin rebote: arranca y frena suave. */
function makeFollower(seconds: number) {
	let speed = 0;
	return {
		stop() {
			speed = 0;
		},
		step(from: number, to: number, dt: number) {
			const pull = 2 / seconds;
			const fade = Math.exp(-pull * dt);
			const gap = from - to;
			const push = (speed + pull * gap) * dt;
			speed = (speed - pull * push) * fade;
			return to + (gap + push) * fade;
		},
	};
}

type Page = {
	/** Donde se pone el lienzo. */
	box: HTMLElement;
	/** Las partes de la página que marcan el viaje, en orden. */
	chapters: HTMLElement[];
	/** Lo que tapa el paisaje por completo mientras se lee. */
	cover: HTMLElement;
	/** La hora y los pasos, que flotan sobre el paisaje. */
	clock: HTMLElement;
	onMoment: (now: { season: string; hour: number; t: number }) => void;
};

/** Deja respirar a la página entre un trabajo y otro. */
const rest = () => new Promise((resolve) => setTimeout(resolve));

/**
 * Prepara el paisaje una sola vez. `enter` lo pone en la portada, y al salir de ella queda guardado:
 * al volver aparece sin cargar nada. Con `still` cada capítulo es un cuadro quieto.
 */
export async function openStage(still: boolean) {
	const canvas = document.createElement('canvas');
	const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
	const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
	const [worldFile, rabbitFile] = await Promise.all([
		loader.loadAsync('/models/world.glb'),
		loader.loadAsync('/models/rabbit.glb'),
	]);

	const small = matchMedia('(max-width: 56.25rem)').matches;
	/** La misma regla que `side` en src/app/styles/global.css. */
	const side = matchMedia('(min-aspect-ratio: 17/20) and (min-width: 35rem)');
	const scene = new Scene();
	const fog = new Fog(moment.low, 26, 120);
	scene.fog = fog;
	const camera = new PerspectiveCamera(LENS, 1, 0.5, 400);
	await rest();
	const scenery = makeScenery(worldFile.scene);
	await rest();
	const rabbit = makeRabbit(rabbitFile.scene, scenery.pathAt);
	rabbit.root.traverse((part) => {
		part.castShadow = true;
	});
	const white = new Color('#ffffff');
	const { sky, ratio, update: updateSky } = makeSky();
	const weather = makeWeather(small ? 420 : 900);
	const air = new HemisphereLight('#ffffff', '#8d86b8', 1);
	const sun = new DirectionalLight('#ffffff', 1);
	renderer.shadowMap.enabled = true;
	sun.castShadow = true;
	sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
	sun.shadow.normalBias = 0.06;
	sun.shadow.bias = -0.0004;
	Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 18, bottom: -14, near: 1, far: 90 });
	scene.add(sky, scenery.world, rabbit.root, weather.mesh, air, sun, sun.target);

	let width = 0;
	let height = 0;
	let sharp = Math.min(devicePixelRatio, small ? 1.6 : 1.75);
	const resize = () => {
		const box = canvas.getBoundingClientRect();
		// La barra del navegador del teléfono entra y sale: no vale la pena por tan poco.
		if (box.width === width && Math.abs(box.height - height) < 2) return;
		width = box.width;
		height = box.height;
		renderer.setPixelRatio(sharp);
		renderer.setSize(width, height, false);
		ratio.value = sharp;
	};

	const pointer = { x: 0, y: 0 };
	const hand = { x: 0, y: 0 };
	const at = new Vector3();
	/** El punto del camino que sigue la cámara, sin sus baches. */
	const ground = new Vector3();
	const follow = makeFollower(0.3);
	let trail = 0;
	let page: Page | undefined;
	let chapters: HTMLElement[] = [];
	let parts: (HTMLElement | null)[] = [];
	const reading = Array.from({ length: LAST + 1 }, () => 0);
	const leaving = [...reading];
	/** El lugar que dejan libre la barra y el texto de cada capítulo, en píxeles. */
	const free = reading.map(() => ({ top: 0, bottom: 1, left: 0 }));
	const measure = () => {
		if (!page) return;
		const { clock } = page;
		const view = parts[1]!.offsetHeight;
		const under = clock.offsetTop + clock.offsetHeight + 8;
		chapters.forEach((chapter, index) => {
			const text = chapter.querySelector<HTMLElement>('[data-enter]')!;
			const box = text.getBoundingClientRect();
			const place = free[index];
			place.left = index ? box.left + text.offsetWidth : 0;
			if (!index)
				Object.assign(place, { top: parts[0]!.offsetTop + text.offsetHeight + 8, bottom: view - 12 });
			else Object.assign(place, { top: under, bottom: index === LAST ? view * 0.6 : view - text.offsetHeight - 28 });
		});
	};
	const sizes = new ResizeObserver(measure);
	const middle = new Vector3();
	let t = 0;
	let place = 0;
	let started = false;
	let time = 0;

	/** Quieto mientras se lee el capítulo, y luego viaja al siguiente. */
	const whereNow = () => {
		let now = 0;
		chapters.forEach((chapter, index) => {
			const box = chapter.getBoundingClientRect();
			const last = index >= LAST - 1;
			const part = -box.top / box.height;
			reading[index] = clamp(part / HOLD, 0, 1);
			// Se desvanece justo cuando se suelta y empieza a subir, para no tapar al conejo.
			const loose = 1 - innerHeight / box.height;
			leaving[index] = smoothstep(part, loose - 0.05, loose + 0.07);
			if (part < 0 && !(index === LAST && box.top < innerHeight)) return;
			now = last ? index : index + smoothstep(part, HOLD, ARRIVE);
		});
		return still ? Math.round(now) : now;
	};

	const paint = (dt: number) => {
		resize();
		time += still ? 0 : dt;
		pointer.x = damp(pointer.x, hand.x, 4, dt);
		pointer.y = damp(pointer.y, hand.y, 4, dt);
		const target = whereNow();
		// Con un salto largo, por un enlace, no recorre todo el camino.
		const jump = !started || still || Math.abs(target - t) > 1.6;
		if (jump) {
			t = target;
			follow.stop();
		} else t = follow.step(t, target, dt);
		const now = read(t);
		const speed = jump || dt <= 0 ? 0 : (now.x - place) / dt;
		place = now.x;
		started = true;

		scenery.pathAt(place, at);
		if (jump) ground.copy(at);
		ground.set(place, damp(ground.y, at.y, 3.5, dt), damp(ground.z, at.z, 3.5, dt));
		at.copy(
			rabbit.update(dt, time, {
				target: place,
				speed,
				// En el teléfono se sienta más de frente: hay menos ancho para verlo de lado.
				sit: side.matches ? now.yaw : lerp(now.yaw, -1.2, 0.55),
				reader: Math.atan2(camera.position.z - at.z, camera.position.x - at.x) * -1,
				lookX: pointer.x,
				lookY: pointer.y,
				jump,
				still,
			}),
		);
		// Si el conejo se atrasa o se adelanta, la cámara lo acompaña un poco.
		trail = jump ? 0 : damp(trail, clamp(at.x - place, -6, 6) * 0.7, 3, dt);
		// Cada texto se queda en su sitio, y se va o llega con el viaje.
		if (!still)
			parts.forEach((part, index) => {
				if (!part || index >= LAST - 1) {
					if (part) part.style.opacity = String(smoothstep(t, index - 0.2, index - 0.04));
					return;
				}
				const gone = leaving[index];
				part.style.opacity = String((index ? smoothstep(t, index - 0.2, index - 0.04) : 1) * (1 - gone));
				part.style.transform = gone ? `translateY(${-gone * 28}px)` : '';
				part.style.visibility = gone === 1 ? 'hidden' : '';
			});

		const tall = !side.matches;
		const [from, to] = [free[Math.floor(t)], free[Math.ceil(t)]];
		const between = (key: 'top' | 'bottom' | 'left') => lerp(from[key], to[key], t % 1);
		const [top, bottom] = [between('top'), between('bottom')];
		// Se acerca lo que pide la parada, sin que el conejo se salga del lugar libre.
		const far = tall
			? Math.max(
					(now.far + now.back) * 1.15,
					(TALL * height) / (2 * SLOPE * Math.max(bottom - top, 90) * 0.94),
					(HALF * 2 * height) / (2 * SLOPE * width * 0.66),
				)
			: (now.far + now.back) * clamp(1.62 / (width / height), 1, 1.45);
		/** Cuántos píxeles mide una unidad, a la distancia del conejo. */
		const scale = height / (2 * SLOPE * far);
		const ahead = tall
			? Math.min(now.ahead * 0.5, (width * 0.16) / scale)
			: Math.min(now.ahead, Math.max((width * 0.69 - between('left') - 16) / scale - HALF, 0));
		camera.position.set(place + trail + ahead + pointer.x * 0.3, ground.y + now.up + pointer.y * 0.12, ground.z + far);
		camera.lookAt(place + trail + ahead, ground.y + now.look, ground.z - 1);
		camera.aspect = width / height;
		// El texto va a un lado, o abajo en el teléfono, y el conejo ocupa el centro de lo que queda.
		if (tall) {
			camera.updateMatrixWorld();
			middle.set(place, ground.y + TALL / 2, ground.z).applyMatrix4(camera.matrixWorldInverse);
			const seen = (height / 2) * (1 + middle.y / (middle.z * SLOPE));
			camera.setViewOffset(width, height, 0, seen - (top + bottom) / 2, width, height);
		} else camera.setViewOffset(width, height, width * 0.19 * now.text, 0, width, height);
		camera.updateProjectionMatrix();
		sky.position.copy(camera.position);

		const night = updateSky(now.hour, time);
		sun.color.copy(moment.light);
		sun.intensity = now.power;
		const today = now.hour % 24;
		const turn = clamp((today - 6) / 12, 0.08, 0.92);
		const lean = lerp(Math.cos(turn * Math.PI) * 0.85, -0.45, night);
		sun.target.position.set(place + ahead, ground.y, ground.z - 4);
		sun.position.copy(sun.target.position);
		sun.position.x += lean * 26;
		sun.position.y += 16 + Math.sin(turn * Math.PI) * 14;
		sun.position.z += 20;
		air.color.lerpColors(moment.low, moment.light, 0.45).lerp(white, 0.4 * (1 - night));
		air.intensity = now.air;
		fog.color.copy(moment.low);
		weather.update(place, camera.position, time, night);
		scenery.update(time, t, reading, night);
		page?.onMoment({ season: seasonAt(place).name, hour: today, t });
		renderer.render(scene, camera);
	};

	// Solo pinta si se ve, y baja la nitidez si el equipo no alcanza.
	let frame = 0;
	let previous = 0;
	let slow = 0;
	let busy = 0;
	const cold: Object3D[] = [];
	const visible = () => {
		if (!page) return false;
		const box = page.cover.getBoundingClientRect();
		return !document.hidden && !(box.top < -40 && box.bottom > innerHeight);
	};
	const loop = (now: number) => {
		frame = 0;
		if (!visible()) return;
		const passed = now - previous;
		// Con la página quieta basta la mitad de los cuadros: gasta menos batería.
		const calm = now - busy > 1500;
		if (calm && passed < 30) {
			frame = requestAnimationFrame(loop);
			return;
		}
		previous = now;
		if (!still && !calm && passed < 200) {
			slow = damp(slow, passed, 1, passed / 1000);
			if (slow > 25 && sharp > 1) {
				sharp = Math.max(sharp - 0.25, 1);
				slow = 16;
				width = 0;
			}
		}
		// Lo que aún no se ha visto se prepara de a poco, antes de que haga falta.
		const next = cold.splice(0, 2);
		for (const thing of next) thing.frustumCulled = false;
		paint(Math.min(passed / 1000, 0.1));
		for (const thing of next) thing.frustumCulled = true;
		if (!still) frame = requestAnimationFrame(loop);
	};
	const wake = () => {
		if (!frame) frame = requestAnimationFrame(loop);
	};
	const stir = () => {
		busy = performance.now();
		wake();
	};
	addEventListener('scroll', stir, { passive: true });
	addEventListener('resize', wake);
	document.addEventListener('visibilitychange', wake);
	if (!still) {
		if (matchMedia('(hover: hover)').matches)
			addEventListener(
				'pointermove',
				({ clientX, clientY }) => {
					busy = performance.now();
					hand.x = (clientX / innerWidth) * 2 - 1;
					hand.y = 1 - (clientY / innerHeight) * 2;
				},
				{ passive: true },
			);
		// En el teléfono sigue el dedo, y al soltarlo vuelve a mirar a quien lee.
		const finger = ({ touches: [touch] }: TouchEvent) => {
			hand.x = touch ? (touch.clientX / innerWidth) * 2 - 1 : 0;
			hand.y = touch ? 1 - (touch.clientY / innerHeight) * 2 : 0;
		};
		for (const kind of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) addEventListener(kind, finger, { passive: true });
		// Si lo tocan, salta.
		addEventListener('click', ({ target, clientX, clientY }) => {
			if (!page || (target instanceof Element && target.closest('a, button, input, summary, label'))) return;
			const spot = at.clone().setY(at.y + 1).project(camera);
			const x = ((spot.x + 1) / 2) * width;
			const y = ((1 - spot.y) / 2) * height;
			if (Math.hypot(x - clientX, y - clientY) < height * 0.16) rabbit.cheer(time);
		});
	}
	scene.traverse((thing) => {
		if (thing.frustumCulled && 'geometry' in thing) cold.push(thing);
	});
	const enter = (next: Page) => {
		page = next;
		({ chapters } = next);
		parts = chapters.map((chapter) => chapter.querySelector<HTMLElement>('[data-part]'));
		next.box.append(canvas);
		for (const text of [next.clock, ...chapters.map((chapter) => chapter.querySelector('[data-enter]')!)]) sizes.observe(text);
		measure();
		started = false;
		width = 0;
		paint(0);
		stir();
		return () => {
			if (page !== next) return;
			page = undefined;
			sizes.disconnect();
			canvas.remove();
		};
	};
	read(0);
	await renderer.compileAsync(scene, camera);
	await rest();
	return { enter };
}
