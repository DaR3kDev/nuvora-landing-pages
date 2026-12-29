/** "$ 2.324.150", como lo escribe la app. Con puntos a mano: no depende del idioma del navegador. */
export const formatMoney = (value: number) =>
	`${value < 0 ? '-' : ''}$ ${groupThousands(Math.abs(value))}`;

export const groupThousands = (value: number) =>
	String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
