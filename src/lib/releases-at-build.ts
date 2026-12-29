// Solo para compilar: así la lista de cambios no viaja entera al navegador.
import changelog from '../docs/cambios.md?raw';
import { fetchReleases, mergeReleases, notesIn, type Release } from './releases';

const fromChangelog = (): Release[] =>
	changelog
		.split(/^## /m)
		.slice(1)
		.map((part) => ({ version: part.split(/\s/, 1)[0], notes: notesIn(part) }));

let built: Promise<Release[]> | undefined;

/** Las que se conocen al compilar. Sin conexión quedan las de la lista de cambios. */
export function releasesAtBuild() {
	built ??= fetchReleases()
		.catch((error) => {
			console.warn(`No se pudieron leer las versiones publicadas. ${error}`);
			return [];
		})
		.then((published) => mergeReleases(fromChangelog(), published));
	return built;
}
