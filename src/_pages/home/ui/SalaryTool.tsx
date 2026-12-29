import type { TargetedInputEvent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { groupThousands } from '@/shared/lib/money';
import { toneOf } from '../lib/tones';
import { splitSalary } from '../model/split-salary';
import Money from './Money';

const rules = ['50/30/20', '60/20/20', '70/20/10'];
const parts = [
	{ name: 'Necesidades', detail: 'Mercado, transporte, vivienda, servicios y salud', tone: 100 },
	{ name: 'Deseos', detail: 'Restaurantes y otros gastos', tone: 56 },
	{ name: 'Ahorro y deudas', detail: 'Lo que apartas para después', tone: 24 },
];
const START = 2_500_000;

/** Los puntos se ponen solos, y el cursor sigue después de la misma cifra. */
function withDots(input: HTMLInputElement) {
	const after = input.value.slice(input.selectionStart ?? 0).replace(/\D/g, '').length;
	const digits = input.value.replace(/\D/g, '').slice(0, 11);
	input.value = digits && groupThousands(Number(digits));
	let place = input.value.length;
	for (let left = after; left > 0 && place > 0; place--) {
		if (/\d/.test(input.value[place - 1])) left--;
	}
	if (document.activeElement === input) input.setSelectionRange(place, place);
	return Number(digits);
}

export default function SalaryTool() {
	const [salary, setSalary] = useState(START);
	const [rule, setRule] = useState(rules[0]);
	const field = useRef<HTMLInputElement>(null);
	const options = useRef<HTMLDivElement>(null);
	// Lo que alguien escribió o eligió antes de que esto cargara.
	useEffect(() => {
		if (field.current) setSalary(withDots(field.current));
		const chosen = options.current?.querySelector<HTMLInputElement>(':checked');
		if (chosen) setRule(chosen.value);
	}, []);
	const percents = rule.split('/').map(Number);
	const amounts = splitSalary(salary, percents);

	return (
		<div>
			<label for="salary" class="text-note text-muted-foreground">
				Tu salario al mes
			</label>
			<div class="mb-6 flex gap-3 border-b border-border font-display text-[clamp(2rem,1.5rem+2.4vw,2.75rem)]/14 font-semibold focus-within:border-primary">
				<span aria-hidden="true">$</span>
				<input
					ref={field}
					id="salary"
					class="w-full min-w-0 bg-transparent tabular-nums outline-none"
					type="text"
					inputMode="numeric"
					autoComplete="off"
					defaultValue={groupThousands(START)}
					onInput={(event: TargetedInputEvent<HTMLInputElement>) =>
						setSalary(withDots(event.currentTarget))
					}
				/>
			</div>
			<fieldset class="mb-4 min-w-0">
				<legend class="mb-2 text-note text-muted-foreground">Regla</legend>
				<div ref={options} class="relative grid grid-cols-3 rounded-xl bg-secondary p-1">
					{/* La marca se desliza de una regla a otra. */}
					<span
						aria-hidden="true"
						class="absolute inset-y-1 left-1 w-[calc((100%-8px)/3)] rounded-lg bg-selected transition-transform duration-300 ease-soft motion-reduce:transition-none"
						style={`transform: translateX(${rules.indexOf(rule) * 100}%)`}
					/>
					{rules.map((option) => (
						<label
							key={option}
							class="relative grid min-h-11 cursor-pointer place-items-center rounded-lg text-muted-foreground transition-colors duration-150 has-checked:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-primary"
						>
							<input
								class="absolute inset-0 cursor-pointer opacity-0"
								type="radio"
								name="rule"
								value={option}
								checked={option === rule}
								onChange={() => setRule(option)}
							/>
							{option}
						</label>
					))}
				</div>
			</fieldset>
			<div class="card">
				<div class="mb-2 flex h-8 gap-1" aria-hidden="true">
					{parts.map(({ name, tone }, index) => (
						<span
							key={name}
							class="basis-0 rounded-lg transition-[flex-grow] duration-350 ease-soft motion-reduce:transition-none"
							style={`flex-grow: ${percents[index]}; ${toneOf(tone)}`}
						/>
					))}
				</div>
				<dl>
					{parts.map(({ name, detail, tone }, index) => (
						<div key={name} class="flex justify-between gap-4 py-2">
							<dt class="flex gap-3">
								<i class="mt-2 size-3 shrink-0 rounded-sm" style={toneOf(tone)} />
								<span>
									{name}, {percents[index]} %
									<span class="block text-note text-muted-foreground">{detail}</span>
								</span>
							</dt>
							<dd>
								<Money value={amounts[index]} class="amount" />
							</dd>
						</div>
					))}
				</dl>
			</div>
		</div>
	);
}
