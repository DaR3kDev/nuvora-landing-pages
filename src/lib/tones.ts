/** El color de la app, más suave en cada parte, como en sus cajitas. */
export const toneOf = (tone: number) =>
	`background: color-mix(in srgb, var(--color-primary) ${tone}%, var(--color-popover))`;
