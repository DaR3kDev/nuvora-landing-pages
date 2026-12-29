import { notesIn, type Release } from '../model/release';

const API = 'https://api.github.com/repos/DaR3kDev/nuvora/releases?per_page=100';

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

export async function fetchReleases(signal = AbortSignal.timeout(10_000)) {
	const response = await fetch(API, { signal, headers: { Accept: 'application/vnd.github+json' } });
	if (!response.ok) throw new Error(`GitHub respondió ${response.status}.`);
	return parseReleases(await response.json());
}
