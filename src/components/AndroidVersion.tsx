import { formatDay, formatSize, type Release } from '../lib/releases';
import { useReleases } from '../lib/use-releases';

/** La última versión que ya se puede descargar. */
export default function AndroidVersion({ initial }: { initial: Release[] }) {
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
