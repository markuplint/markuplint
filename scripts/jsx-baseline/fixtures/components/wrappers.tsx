// A component behind a call, a class or another component
import React, { forwardRef, memo } from 'react';
import styled from 'styled-components';

import { Forwarded } from './props';

export class Rendered extends React.Component<any> {
	render() {
		const { a } = this.props;
		return <div title={a}>{this.props.children}</div>;
	}
}

export const Forward = memo(forwardRef<HTMLInputElement, any>((props, ref) => <input ref={ref} {...props} />));

export const Immediate = memo(
	forwardRef<HTMLInputElement, any>((props, ref) => {
		return (() => <input ref={ref} {...props} />)();
	}),
);

function helper(p: any) {
	return <em>{p.x}</em>;
}

export function ByHelper(props: any) {
	return helper(props);
}

export const Styled = styled.button`
	color: red;
`;

export const StyledAgain = styled(Styled)`
	color: blue;
`;

export const CssTagged = css.nav`
	color: blue;
`;

export const Wrapped = wrap(Forwarded);

export const Connected = connect(state, Forwarded);

export const Named = memo(function Inner() {
	return <aside />;
});

export function Wrapper({ children }: any) {
	return <>{children}</>;
}

export const InWrapper = () => (
	<Wrapper>
		<article />
	</Wrapper>
);

export const InProvider = ({ children }: any) => (
	<Theme.Provider value="a">
		<main>{children}</main>
	</Theme.Provider>
);

export const OfComponent = (props: any) => <Forwarded {...props} />;

export const ToItself = () => <ToItself />;
