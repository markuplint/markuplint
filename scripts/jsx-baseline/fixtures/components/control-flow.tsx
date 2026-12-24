// Statements around a return
export function TryAndLoop({ items }: any) {
	try {
		for (const item of items) {
			if (item.x) return <li>{item.x}</li>;
		}
	} catch (error) {
		return <p>{String(error)}</p>;
	}
	return null;
}

export function ConditionalHook({ a }: any) {
	if (a) {
		useState(0);
	}
	const ref = useRef();
	ref.current = 1;
	return <div>{ref.current}</div>;
}

export async function Async() {
	class Inner {}
	const data = await load(Inner);
	return <main>{data}</main>;
}

export function Typed<T extends object>({ a }: { a: T }) {
	const v = a as unknown as string;
	return <b title={v!}>{(a satisfies T).x}</b>;
}

export function Nested() {
	const Local = () => <small />;
	return (
		<ul>
			<Local />
		</ul>
	);
}

export function Mapped({ items }: any) {
	return items.map((item: any) => <li key={item}>{item}</li>);
}

export function Nothing() {
	return null;
}

export function Text() {
	return 'text';
}

export const Signal = component$(() => {
	const s = createSignal(0);
	return (
		<Show when={s()} fallback={<p />}>
			<div class="x">{s()}</div>
		</Show>
	);
});
