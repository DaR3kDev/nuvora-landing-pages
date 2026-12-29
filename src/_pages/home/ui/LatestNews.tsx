import { formatDay, type Release, useReleases } from '@/entities/release';

const NOTES = 4;
const OTHERS = 4;

/** Lo último, y las versiones de antes en una línea cada una. */
export default function LatestNews({ initial }: { initial: Release[] }) {
	const [latest, ...others] = useReleases(initial);
	if (!latest) return null;
	return (
		<div class="grid items-start gap-5 tab:grid-cols-[1.5fr_1fr]">
			<article key={latest.version} class={`card p-5 sm:p-6 ${latest.version === initial[0]?.version ? '' : 'fresh'}`}>
				<h3 class="text-heading">Nuvora {latest.version}</h3>
				{latest.date && <p class="mt-1 text-muted-foreground">{formatDay(latest.date)}</p>}
				<ul class="mt-4 grid list-disc gap-3 pl-5 marker:text-primary">
					{latest.notes.slice(0, NOTES).map((note) => (
						<li key={note}>{note}</li>
					))}
				</ul>
				<a class="button mt-6 bg-secondary" href={`/noticias#v${latest.version}`}>
					{latest.notes.length > NOTES ? `Ver las ${latest.notes.length} novedades` : 'Ver la noticia'}
				</a>
			</article>
			<ul class="card divide-y divide-border p-0">
				{others.slice(0, OTHERS).map(({ version, date, notes }) => (
					<li key={version}>
						<a class="group block px-5 py-4 sm:px-6" href={`/noticias#v${version}`}>
							<span class="flex justify-between gap-4">
								<span class="font-semibold underline-offset-4 group-hover:underline">Nuvora {version}</span>
								{date && <span class="shrink-0 text-note leading-[inherit] text-muted-foreground">{formatDay(date)}</span>}
							</span>
							<span class="line-clamp-2 text-muted-foreground">{notes[0]}</span>
						</a>
					</li>
				))}
			</ul>
		</div>
	);
}
