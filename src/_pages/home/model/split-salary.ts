/** Pesos enteros. Lo que se pierde al redondear va a la última parte, para que la suma cuadre. */
export function splitSalary(salary: number, percents: readonly number[]) {
	const parts = percents.map((percent) => Math.floor((salary * percent) / 100));
	const rest = salary - parts.reduce((sum, part) => sum + part, 0);
	parts[parts.length - 1] += rest;
	return parts;
}
