export default function Button({ children, ...rest }: any) {
	return (
		<button type="button" {...rest}>
			{children}
		</button>
	);
}

export type OnlyType = { a: string };
