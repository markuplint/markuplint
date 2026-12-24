// What a component returns, by way of a variable
export function FromVariable() {
	const node = <button />;
	return node;
}

export function SameTagInBranches({ x }: { x: boolean }) {
	let node;
	if (x) node = <button type="submit" />;
	else node = <button />;
	return node;
}

export function OtherTagInBranches({ link, children }: any) {
	let result;
	if (link) result = <a href={link}>{children}</a>;
	else result = <button type="button">{children}</button>;
	return result;
}

export function UnreachableBranch() {
	if (false) return <a />;
	return <button />;
}

export function UnknownBranch({ flag }: { flag: boolean }) {
	return flag ? <button /> : unknown();
}

export function WrittenByClosure() {
	let x = <i />;
	const write = () => {
		x = <b />;
	};
	write();
	return x;
}

export function Switch({ v }: { v: string }) {
	switch (v) {
		case 'a':
			return <h1 />;
		case 'b':
			return <h2 />;
		default:
			return <h3 />;
	}
}

export const Conditional = ({ on }: { on: boolean }) => (on ? <strong>on</strong> : <em>off</em>);

export const Short = ({ on }: { on: boolean }) => on && <mark>on</mark>;
