export type Release = {
	version: string;
	/** Sin fecha ni tamaño, las que solo están en la lista de cambios. */
	date?: string;
	size?: number;
	notes: string[];
};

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
