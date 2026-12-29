import { countTo } from './count';
import { type Actor, actorsOf } from './scenery-motion';

// Lo que se ve se mueve, y lo que sale de la pantalla se detiene.
if (document.documentElement.classList.contains('motion')) {
	const live = new Map<Element, { actors: Actor[]; since: number }>();
	const counts = new Map<Element, { element: Element; value: number }[]>();
	const clocks = new Map<Element, number>();
	let frame = 0;

	const draw = (now: number) => {
		for (const { actors, since } of live.values()) {
			for (const actor of actors) actor((now - since) / 1000);
		}
		frame = live.size ? requestAnimationFrame(draw) : 0;
	};

	const observer = new IntersectionObserver(
		(entries) => {
			for (const { target, isIntersecting } of entries) {
				if (isIntersecting && !target.classList.contains('seen')) {
					target.classList.add('seen');
					for (const { element, value } of counts.get(target) ?? []) countTo(element, value, 1100, 0);
				}
				if (!target.hasAttribute('data-watch')) {
					if (isIntersecting) observer.unobserve(target);
					continue;
				}
				target.classList.toggle('live', isIntersecting);
				const now = performance.now();
				const state = live.get(target);
				if (isIntersecting && !state) {
					// Sigue donde iba.
					live.set(target, { actors: actorsOf(target), since: now - (clocks.get(target) ?? 0) });
					if (!frame) frame = requestAnimationFrame(draw);
				} else if (!isIntersecting && state) {
					clocks.set(target, now - state.since);
					live.delete(target);
				}
			}
		},
		{ threshold: 0.12 },
	);

	for (const target of document.querySelectorAll('[data-watch], [data-enter]')) {
		const found = [...target.querySelectorAll('[data-count]')].map((element) => ({
			element,
			value: Number((element.textContent ?? '').replace(/[^\d-]/g, '')),
		}));
		for (const { element } of found) element.textContent = '$ 0';
		counts.set(target, found);
		// Desde el principio en su punto de partida, para que nada salte al aparecer.
		if (target.hasAttribute('data-watch')) for (const actor of actorsOf(target)) actor(0);
		observer.observe(target);
	}
}
