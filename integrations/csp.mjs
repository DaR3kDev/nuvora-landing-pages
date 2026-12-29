import { createHash } from 'node:crypto';
import { glob, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const INLINE = /<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g;

/**
 * Al compilar, cada página dice qué puede cargar. El código escrito dentro del HTML solo corre si su
 * huella está en la lista. Todas llevan la misma, porque se pasa de una a otra sin recargar.
 */
export function csp() {
	return {
		name: 'csp',
		hooks: {
			'astro:build:done': async ({ dir, logger }) => {
				const root = fileURLToPath(dir);
				const pages = new Map();
				for await (const file of glob('**/*.html', { cwd: root }))
					pages.set(`${root}${file}`, await readFile(`${root}${file}`, 'utf8'));

				const hashes = new Set();
				for (const html of pages.values())
					for (const [, code] of html.matchAll(INLINE))
						hashes.add(`'sha256-${createHash('sha256').update(code).digest('base64')}'`);

				const policy = [
					"default-src 'none'",
					// `wasm-unsafe-eval` es para descomprimir los modelos 3D. No permite eval.
					`script-src 'self' 'wasm-unsafe-eval' ${[...hashes].sort().join(' ')}`,
					// Astro y las animaciones ponen estilos en las etiquetas.
					"style-src 'self' 'unsafe-inline'",
					"img-src 'self' data:",
					"font-src 'self'",
					// GitHub da las versiones publicadas.
					"connect-src 'self' https://api.github.com",
					"manifest-src 'self'",
					"base-uri 'none'",
					"form-action 'none'",
				].join('; ');

				for (const [file, html] of pages) {
					const safe = html.replace(/<meta charset="utf-8"\s*\/?>/, (charset) => `${charset}<meta http-equiv="content-security-policy" content="${policy}">`);
					if (safe === html) throw new Error(`No se pudo proteger ${file}: falta <meta charset="utf-8">.`);
					await writeFile(file, safe);
				}
				logger.info(`${pages.size} páginas protegidas, ${hashes.size} huellas.`);
			},
		},
	};
}
