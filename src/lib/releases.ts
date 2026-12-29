export type Release = {
	version: string;
	/** Sin fecha ni tamaño, las que solo están en la lista de cambios. */
	date?: string;
	size?: number;
	notes: string[];
};

const API = 'https://api.github.com/repos/DaR3kDev/nuvora/releases?per_page=100';

/** Los puntos de una lista de Markdown, en texto y cada uno en una línea. */
export function notesIn(markdown: string) {
	const notes: string[] = [];
	for (const line of markdown.split(/\r?\n/)) {
		if (/^[-*] /.test(line)) notes.push(line.slice(2).trim());
		else if (/^\s+\S/.test(line) && notes.length) notes[notes.length - 1] += ` ${line.trim()}`;
	}
	return notes
		.map((note) =>
			note
				.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
				.replace(/\*\*|`/g, '')
				.replace(' Ya no hay que entrar a GitHub.', ''),
		)
		.filter(Boolean);
}

/** Lo que responde GitHub viene de fuera: solo se toma lo que tiene la forma esperada. */
function parseReleases(data: unknown): Release[] {
	if (!Array.isArray(data)) throw new Error('GitHub no respondió con una lista de versiones.');
	return data.flatMap((item): Release[] => {
		const version = /^v?(\d+\.\d+\.\d+)$/.exec(item?.tag_name)?.[1];
		if (!version || item.draft || item.prerelease) return [];
		const news = String(item.body ?? '').split(/^## Novedades\s*$/m)[1] ?? '';
		const apk = item.assets?.find?.((asset: { name?: string }) => asset?.name === 'Nuvora.apk');
		return [
			{
				version,
				date: typeof item.published_at === 'string' ? item.published_at : undefined,
				size: typeof apk?.size === 'number' ? apk.size : undefined,
				notes: notesIn(news.split(/^(?:---|## )/m)[0]),
			},
		];
	});
}

const byVersion = (a: Release, b: Release) =>
	b.version.localeCompare(a.version, 'en', { numeric: true });

/** Lo publicado manda, y lo demás se queda como estaba. */
export function mergeReleases(known: Release[], published: Release[]) {
	const all = new Map(known.map((release) => [release.version, release]));
	for (const release of published) {
		const notes = release.notes.length ? release.notes : (all.get(release.version)?.notes ?? []);
		all.set(release.version, { ...release, notes });
	}
	return [...all.values()].sort(byVersion);
}

export async function fetchReleases(signal = AbortSignal.timeout(10_000)) {
	const response = await fetch(API, { signal, headers: { Accept: 'application/vnd.github+json' } });
	if (!response.ok) throw new Error(`GitHub respondió ${response.status}.`);
	return parseReleases(await response.json());
}

const day = new Intl.DateTimeFormat('es-CO', {
	day: 'numeric',
	month: 'long',
	year: 'numeric',
	timeZone: 'America/Bogota',
});
export const formatDay = (date: string) => day.format(new Date(date));

export const formatSize = (bytes: number) => `${Math.round(bytes / 1_000_000)} MB`;
