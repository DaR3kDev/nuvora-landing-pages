import { useEffect, useState } from 'preact/hooks';
import { fetchReleases } from '../api/fetch-releases';
import { mergeReleases, type Release } from './release';

/** GitHub admite 60 consultas por hora desde una misma red. */
const EVERY = 10 * 60 * 1000;
const KEY = 'nuvora-releases';

type Saved = { at: number; releases: Release[] };

// Una sola consulta para todas las partes de la página que la usan.
let saved: Saved = { at: 0, releases: [] };
let asking = false;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<(releases: Release[]) => void>();

function restore() {
	try {
		const stored: Saved | null = JSON.parse(localStorage.getItem(KEY) ?? 'null');
		if (stored && stored.at > saved.at && Array.isArray(stored.releases)) saved = stored;
	} catch {
		// Sin almacenamiento se consulta otra vez, y ya.
	}
}

async function refresh() {
	if (asking || document.hidden) return;
	restore();
	if (Date.now() - saved.at >= EVERY) {
		asking = true;
		try {
			saved = { at: Date.now(), releases: await fetchReleases() };
			localStorage.setItem(KEY, JSON.stringify(saved));
		} catch {
			// Queda lo que ya se veía, y se intenta en la próxima vuelta.
			saved = { ...saved, at: Date.now() };
		} finally {
			asking = false;
		}
	}
	for (const listener of listeners) listener(saved.releases);
}

/** Las versiones que ya trae la página, y las que se publiquen después. */
export function useReleases(initial: Release[]) {
	const [releases, setReleases] = useState(initial);
	useEffect(() => {
		const listener = (published: Release[]) => {
			if (published.length) setReleases(mergeReleases(initial, published));
		};
		listeners.add(listener);
		if (listeners.size === 1) {
			timer = setInterval(refresh, EVERY);
			document.addEventListener('visibilitychange', refresh);
		}
		if (saved.releases.length) listener(saved.releases);
		refresh();
		return () => {
			listeners.delete(listener);
			if (listeners.size) return;
			clearInterval(timer);
			document.removeEventListener('visibilitychange', refresh);
		};
	}, []);
	return releases;
}
