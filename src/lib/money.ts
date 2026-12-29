/** "$ 2.324.150", como lo escribe la app. Con puntos a mano: no depende del idioma del navegador. */
export const formatMoney = (value: number) =>
	`${value < 0 ? '-' : ''}$ ${groupThousands(Math.abs(value))}`;

export const groupThousands = (value: number) =>
	String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Pesos enteros. Lo que se pierde al redondear va a la última parte, para que la suma cuadre. */
export function splitSalary(salary: number, percents: readonly number[]) {
	const parts = percents.map((percent) => Math.floor((salary * percent) / 100));
	const rest = salary - parts.reduce((sum, part) => sum + part, 0);
	parts[parts.length - 1] += rest;
	return parts;
}
