// @ts-check
import preact from '@astrojs/preact';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import { csp } from './integrations/csp.mjs';

// https://astro.build/config
export default defineConfig({
	integrations: [preact(), csp()],
	// Las otras páginas ya están a la mano cuando se tocan.
	prefetch: { prefetchAll: true, defaultStrategy: 'viewport' },
	vite: { plugins: [tailwindcss()] },
});
