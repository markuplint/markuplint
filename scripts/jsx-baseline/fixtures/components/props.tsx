// What a component does with its props
export function Forwarded(props: any) {
	const label = props.label;
	return <button aria-label={label}>{props.children}</button>;
}

export function Rest({ label, ...rest }: any) {
	const merged = { ...rest, 'aria-label': label };
	const node = <button {...merged}>{label}</button>;
	return node;
}

export function RestBefore({ label, ...rest }: any) {
	return <a {...rest} title={label} />;
}

export function RestAfter({ label, ...rest }: any) {
	return <a title={label} {...rest} />;
}

export function Polymorphic(props: any) {
	const { as: Tag = 'a', children, ...rest } = props;
	return <Tag {...rest}>{children}</Tag>;
}

export function PolymorphicParameter({ as: Tag = 'section', ...rest }: any) {
	return <Tag {...rest} />;
}

export function AliasedObject() {
	const a = { role: 'button' };
	const b = a;
	b.role = 'link';
	return <div {...a} />;
}

export function Getter({ k }: { k: string }) {
	const o = {
		get role() {
			return 'a';
		},
		[k]: 1,
	};
	return <div {...o} />;
}

export const Literal = () => (
	<input type="checkbox" checked disabled={true} hidden={false} tabIndex={-1} title={'a'} lang={`en`} alt={null} />
);

export const WithDefault = ({ type = 'button', name }: { type?: string; name: string }) => (
	<button type={type} name={name} />
);

export const Slots = ({ children, icon, title }: any) => (
	<figure>
		{icon}
		<figcaption>{title}</figcaption>
		<div>{children}</div>
	</figure>
);
