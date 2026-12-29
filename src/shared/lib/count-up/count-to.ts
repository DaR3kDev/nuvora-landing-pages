import { formatMoney } from '../money';

const running = new WeakMap<Element, { frame: number; value: number }>();

/** Lleva una cifra hasta su nuevo valor, como el saldo de la app. */
export function countTo(element: Element, target: number, duration = 1100, from?: number) {
	const last = running.get(element);
	if (last) cancelAnimationFrame(last.frame);
	const start =
		from ?? last?.value ?? Number((element.textContent ?? '').replace(/[^\d-]/g, ''));
	if (!document.documentElement.classList.contains('motion') || start === target) {
		element.textContent = formatMoney(target);
		running.delete(element);
		return;
	}
	const state = { frame: 0, value: start };
	running.set(element, state);
	let began: number | undefined;
	const step = (now: number) => {
		began ??= now;
		const part = Math.min((now - began) / duration, 1);
		state.value = Math.round(start + (target - start) * (1 - (1 - part) ** 4));
		element.textContent = formatMoney(state.value);
		if (part < 1) state.frame = requestAnimationFrame(step);
		else running.delete(element);
	};
	state.frame = requestAnimationFrame(step);
}
