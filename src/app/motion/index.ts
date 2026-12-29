import { countTo } from '@/shared/lib/count-up';
import { onPage } from '@/shared/lib/on-page';

// Cada parte de la página entra cuando se ve, y sus cifras cuentan desde cero.
onPage(() => {
	if (!document.documentElement.classList.contains('motion')) return;
	const counts = new Map<Element, { element: Element; value: number }[]>();
	const show: IntersectionObserverCallback = (entries, observer) => {
		for (const { target, isIntersecting } of entries) {
			if (!isIntersecting) continue;
			target.classList.add('seen');
			for (const { element, value } of counts.get(target) ?? []) countTo(element, value, 1100, 0);
			observer.unobserve(target);
		}
	};
	const soon = new IntersectionObserver(show, { threshold: 0.12 });
	// Los pasos del viaje cuentan sus cifras cuando casi llegaron.
	const late = new IntersectionObserver(show, { threshold: 0.7 });

	for (const target of document.querySelectorAll('[data-enter]')) {
		const found = [...target.querySelectorAll('[data-count]')].map((element) => ({
			element,
			value: Number((element.textContent ?? '').replace(/[^\d-]/g, '')),
		}));
		for (const { element } of found) element.textContent = '$ 0';
		counts.set(target, found);
		(target.classList.contains('step') ? late : soon).observe(target);
	}
	return () => {
		soon.disconnect();
		late.disconnect();
	};
});
