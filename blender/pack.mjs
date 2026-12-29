// Aligera los modelos que exporta Blender: `bun run models`.
// Las posiciones no cambian de escala, porque la página mueve las piezas por su nombre.
import { stat } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, quantize, reorder, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

for (const name of ['rabbit', 'world']) {
	const file = `public/models/${name}.glb`;
	const before = (await stat(file)).size;
	const model = await io.read(file);
	if (model.getRoot().listExtensionsUsed().some((used) => used instanceof EXTMeshoptCompression)) continue;
	// Un milímetro de más no se ve, y así se comprime mucho mejor.
	for (const mesh of model.getRoot().listMeshes())
		for (const part of mesh.listPrimitives()) {
			const spots = part.getAttribute('POSITION');
			spots.setArray(spots.getArray().map((value) => Math.round(value * 1024) / 1024));
		}
	await model.transform(
		quantize({ pattern: /^(NORMAL|COLOR)/, quantizeNormal: 8, quantizeColor: 10 }),
		weld(),
		dedup(),
		reorder({ encoder: MeshoptEncoder, target: 'size' }),
	);
	model.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
	await io.write(file, model);
	console.log(`${name}: ${Math.round(before / 1024)} KB → ${Math.round((await stat(file)).size / 1024)} KB`);
}
