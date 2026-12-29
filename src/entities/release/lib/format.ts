const day = new Intl.DateTimeFormat('es-CO', {
	day: 'numeric',
	month: 'long',
	year: 'numeric',
	timeZone: 'America/Bogota',
});
export const formatDay = (date: string) => day.format(new Date(date));

export const formatSize = (bytes: number) => `${Math.round(bytes / 1_000_000)} MB`;
