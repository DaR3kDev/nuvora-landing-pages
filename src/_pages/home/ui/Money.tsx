import { useLayoutEffect, useRef } from 'preact/hooks';
import { countTo } from '@/shared/lib/count-up';
import { formatMoney } from '@/shared/lib/money';

type Props = { value: number; class?: string };

/** Una cifra que cuenta hasta su nuevo valor. */
export default function Money({ value, class: className }: Props) {
	const ref = useRef<HTMLSpanElement>(null);
	// El texto lo cambia `countTo`: Preact solo escribe el primero.
	const first = useRef(formatMoney(value)).current;
	const shown = useRef(value);
	useLayoutEffect(() => {
		if (ref.current && shown.current !== value) countTo(ref.current, value, 350);
		shown.current = value;
	}, [value]);
	return (
		<span ref={ref} class={className}>
			{first}
		</span>
	);
}
