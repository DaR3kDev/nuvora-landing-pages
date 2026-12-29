import { useEffect, useRef } from 'preact/hooks';
import { links } from '../lib/links';
import { formatDay, formatSize, type Release } from '../lib/releases';
import { useReleases } from '../lib/use-releases';

/** Una noticia por cada versión, de la más nueva a la primera. */
export default function NewsFeed({ initial }: { initial: Release[] }) {
	const releases = useReleases(initial);
	const known = new Set(initial.map(({ version }) => version));
	const newest = releases.find(({ size }) => size)?.version;

	// Un enlace a una versión que salió después de compilar la página.
	const looking = useRef(true);
	useEffect(() => {
		const version = location.hash.slice(2);
		if (!looking.current || known.has(version)) return;
		const place = document.getElementById(`v${version}`);
		if (!place) return;
		looking.current = false;
		place.scrollIntoView();
	}, [releases]);

	return (
		<div class="grid items-start gap-8 md:grid-cols-[200px_minmax(0,1fr)] md:gap-16">
			<nav
				class="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 md:sticky md:top-22 md:mx-0 md:grid md:gap-0 md:px-0"
				aria-label="Versiones"
			>
				{releases.map(({ version }) => (
					<a
						key={version}
						class="rounded-xl bg-popover px-4 py-2 whitespace-nowrap text-muted-foreground tabular-nums transition-colors duration-150 hover:bg-secondary hover:text-foreground md:-ml-3 md:bg-transparent md:px-3"
						href={`#v${version}`}
					>
						{version}
					</a>
				))}
			</nav>
			<div class="grid max-w-[720px] gap-12">
				{releases.map(({ version, date, size, notes }) => (
					<article key={version} id={`v${version}`} class={known.has(version) ? '' : 'fresh'}>
						<h2 class="text-2xl">Nuvora {version}</h2>
						{date && (
							<p class="text-muted-foreground">
								<time dateTime={date}>{formatDay(date)}</time>
							</p>
						)}
						<ul class="mt-4 grid list-disc gap-3 rounded-2xl bg-popover py-5 pr-5 pl-10 marker:text-primary">
							{notes.map((note) => (
								<li key={note}>{note}</li>
							))}
						</ul>
						{version === newest && size && (
							<a class="button mt-4 bg-foreground text-background" href={links.apk}>
								Descargar para Android, {formatSize(size)}
							</a>
						)}
					</article>
				))}
			</div>
		</div>
	);
}
