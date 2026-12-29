import {
	Box3,
	type BufferGeometry,
	Color,
	DoubleSide,
	Group,
	InstancedMesh,
	MathUtils,
	Mesh,
	MeshBasicMaterial,
	MeshLambertMaterial,
	type Object3D,
	PointLight,
	Vector3,
} from 'three';

const { sin, max, PI } = Math;
const { clamp, smoothstep } = MathUtils;

const grows = /^(Tree|Flower|Grass|Bush)/;
const repeated = /^(Tree|Flower|Grass|Bush|Rock|Mushroom|Pumpkin|Peak)/;

/** Prepara el mundo de Blender para pintarlo rápido, y mueve lo que está vivo. */
export function makeScenery(source: Object3D) {
	const world = new Group();
	const clock = { value: 0 };
	const solid = new MeshLambertMaterial({ vertexColors: true });
	const thin = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
	const plant = new MeshLambertMaterial({ vertexColors: true });
	plant.onBeforeCompile = (shader) => {
		shader.uniforms.clock = clock;
		shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float clock;').replace(
			'#include <begin_vertex>',
			`#include <begin_vertex>
			#ifdef USE_INSTANCING
				// El viento: mueve más lo que está más alto.
				float wind = clock * 1.4 - instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.2;
				float tall = max(transformed.y, 0.0);
				transformed.x += (sin(wind) + sin(wind * 2.3) * 0.35) * 0.018 * tall * sqrt(tall + 0.4);
				transformed.z += cos(wind * 0.8) * 0.01 * tall;
			#endif`,
		);
	};

	// Lo repetido se pinta junto, por tramos, para no pintar lo que no se ve.
	source.updateMatrixWorld(true);
	type Batch = { geometry: BufferGeometry; name: string; things: Object3D[] };
	const groups = new Map<string, Batch>();
	const alone: Mesh[] = [];
	source.traverse((thing) => {
		if (!(thing instanceof Mesh)) return;
		if (!repeated.test(thing.name)) {
			alone.push(thing);
			return;
		}
		const key = `${thing.geometry.uuid} ${Math.floor(thing.position.x / 26)}`;
		const group: Batch = groups.get(key) ?? { geometry: thing.geometry, name: thing.name, things: [] };
		group.things.push(thing);
		groups.set(key, group);
	});
	for (const { geometry, name, things } of groups.values()) {
		const mesh = new InstancedMesh(geometry, grows.test(name) ? plant : solid, things.length);
		things.forEach((thing, index) => {
			mesh.setMatrixAt(index, thing.matrixWorld);
			thing.removeFromParent();
		});
		mesh.castShadow = !name.startsWith('Peak');
		mesh.receiveShadow = mesh.castShadow;
		world.add(mesh);
	}
	const glow = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
	for (const mesh of alone) {
		mesh.material = /Light/.test(mesh.name) ? glow : /^(Tent|FlagCloth)/.test(mesh.name) ? thin : solid;
		mesh.castShadow = !/^(Ground|Cloud|Balloon)|Light/.test(mesh.name);
		mesh.receiveShadow = !/^Cloud|Light/.test(mesh.name);
	}
	world.add(source);

	const find = (name: string) => {
		const found = source.getObjectByName(name);
		if (!found) throw new Error(`Al mundo le falta ${name}`);
		return found;
	};

	const spots = find('Ground').userData.path as number[];
	/** El camino en `x`: de Blender, donde Z es arriba y Y va al fondo. */
	const pathAt = (x: number, into: Vector3) => {
		const at = clamp((x + 6) * 2, 0, spots.length / 3 - 1.001);
		const index = Math.floor(at);
		const read = (axis: number) =>
			MathUtils.lerp(spots[index * 3 + axis], spots[index * 3 + 3 + axis], at - index);
		return into.set(x, read(2), -read(1));
	};

	const clouds = alone.filter(({ name }) => name.startsWith('Cloud'));
	const cloudMaterial = new MeshLambertMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0.25 });
	const sky = clouds.map((cloud, index) => {
		cloud.material = cloudMaterial;
		return { cloud, home: cloud.position.x, pace: 0.35 + (index % 5) * 0.09 };
	});
	const balloon = find('Balloon');
	const float = balloon.position.clone();

	const crates = [1, 2, 3].map((index) => {
		const lid = find(`Crate${index}Lid`);
		const fill = find(`Crate${index}Fill`);
		const coin = find(`Coin${index}`);
		return { lid, fill, coin, top: coin.position.y, full: fill.userData.full as number, closes: !!lid.userData.closed };
	});
	const signs = alone.filter(({ name }) => name.startsWith('Sign'));
	const sizes = signs.map(({ scale }) => scale.x);

	const cloth = find('FlagCloth') as Mesh;
	const flag = find('FlagPole');
	const weave = cloth.geometry.getAttribute('position');
	const rest = Float32Array.from({ length: weave.count }, (_, index) => weave.getX(index));
	const edge = new Box3().setFromObject(cloth);
	const wide = edge.max.x - edge.min.x;

	const lamp = new PointLight('#ffbe6b', 0, 16, 1.6);
	find('LanternLight').getWorldPosition(lamp.position);
	lamp.position.y += 0.5;
	lamp.position.z += 0.35;
	const inside = new PointLight('#ff9c4a', 0, 9, 1.6);
	find('TentLight').getWorldPosition(inside.position);
	inside.position.y += 0.9;
	inside.position.z += 0.6;
	world.add(lamp, inside);

	let story = 0;
	let last = 0;
	const lit = new Color('#ffffff');
	const dim = new Color('#5a5168');

	return {
		world,
		pathAt,
		/** `t` es el capítulo, y `inChapter` cuánto se ha leído de cada uno. */
		update(time: number, t: number, inChapter: number[], night: number) {
			clock.value = time;
			for (const { cloud, home, pace } of sky) {
				cloud.position.x = ((((home - time * pace + 40) % 190) + 190) % 190) - 40;
			}
			cloudMaterial.emissiveIntensity = 0.28 * (1 - night * 0.8);
			balloon.position.set(float.x + sin(time * 0.12) * 5, float.y + sin(time * 0.5) * 0.7, float.z);
			balloon.rotation.y = time * 0.1;

			// Verano: los letreros se clavan al pasar.
			signs.forEach((sign, index) => {
				const part = clamp((t - 1.62 - index * 0.11) * 5, 0, 1);
				const over = part < 1 ? 1 + sin(part * PI) * 0.25 : 1;
				sign.scale.setScalar(max(sizes[index] * smoothstep(part, 0, 1) * over, 0.001));
			});

			// Otoño: cae una moneda en cada cajita, sube lo guardado y se cierra la que está completa.
			const told = smoothstep(t, 2.75, 3) * 0.2 + inChapter[3] * 0.8;
			story = time > last ? MathUtils.damp(story, told, 4, time - last) : told;
			last = time;
			crates.forEach(({ lid, fill, coin, top, full, closes }, index) => {
				const drop = clamp((story - index * 0.14) / 0.34, 0, 1);
				const filled = smoothstep(story, 0.2 + index * 0.14, 0.62 + index * 0.14);
				coin.position.y = top - drop * drop * 2.3 + sin(time * 2 + index) * 0.08 * (1 - drop);
				coin.rotation.set(PI / 2, 0, time * 1.6 + index);
				coin.visible = drop < 1;
				fill.scale.y = max(filled * full, 0.02);
				const shut = closes ? smoothstep(story, 0.86, 1) : 0;
				lid.rotation.z = (1 - shut) * (1.25 + sin(time * 1.1 + index) * 0.03);
			});

			// Invierno: el farol tiembla.
			const flicker = 0.88 + sin(time * 9) * 0.05 + sin(time * 23) * 0.04;
			lamp.intensity = night * 26 * flicker;
			inside.intensity = night * 16 * flicker;
			glow.color.lerpColors(dim, lit, night * flicker);

			// La cima: la bandera se clava y ondea.
			const planted = smoothstep(t, 4.72, 4.95);
			flag.scale.setScalar(max(planted, 0.001));
			flag.rotation.z = sin(clamp((t - 4.8) * 5, 0, 1) * PI * 3) * 0.12 * (1 - clamp((t - 4.8) * 5, 0, 1));
			for (let index = 0; index < rest.length; index++) {
				const along = rest[index] / wide;
				weave.setZ(index, sin(time * 5 - along * 7) * 0.2 * along);
			}
			weave.needsUpdate = true;
		},
	};
}
