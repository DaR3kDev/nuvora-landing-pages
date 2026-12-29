/**
 * Prepara cada página al entrar, también cuando se llega sin recargar.
 * Lo que devuelva se llama al salir de ella.
 */
export function onPage(enter: () => (() => void) | void) {
	let leave = enter();
	document.addEventListener('astro:before-swap', () => {
		leave?.();
		leave = undefined;
	});
	document.addEventListener('astro:after-swap', () => {
		leave = enter();
	});
}
