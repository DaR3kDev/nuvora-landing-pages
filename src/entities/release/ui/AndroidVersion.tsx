import { formatDay, formatSize } from '../lib/format';
import type { Release } from '../model/release';
import { useReleases } from '../model/use-releases';

/** La última versión que ya se puede descargar. */
export function AndroidVersion({ initial }: { initial: Release[] }) {
	const latest = useReleases(initial).find(({ size }) => size);
	if (!latest?.size) return <span>Siempre descargas la última versión</span>;
	const isNew = latest.version !== initial[0]?.version;
	return (
		<span key={latest.version} class={`inline-block ${isNew ? 'fresh' : ''}`}>
			Versión {latest.version}, {formatSize(latest.size)}
			{latest.date && `, del ${formatDay(latest.date)}`}.{' '}
			<a class="underline underline-offset-4" href={`/noticias#v${latest.version}`}>
				Qué trae
			</a>
		</span>
	);
}
