export const TakesAlign = ({ align, ...rest }: any) => <p {...rest} />;

export const TakesChildrenAndTitle = ({ children, title, ...rest }: any) => <section {...rest}>{children}</section>;

export const SpreadsAll = (props: any) => <p {...props} />;

export const LateRest = (props: any) => {
	const { align, ...rest } = props;
	return <p {...rest} />;
};

export const Shadowed = ({ align, ...rest }: any) => {
	const rest2 = 1;
	const rest = rest2;
	return <p {...rest} />;
};

export const Mixed = ({ align, ...rest }: any) => <p {...rest} {...other} />;

export const TwoRests = ({ align, ...rest }: any) => <p {...rest} {...rest} />;

export const ForwardsProp = ({ label, ...rest }: any) => <button aria-label={label} {...rest} />;

export const Polymorphic = ({ as: Tag = 'p', align, ...rest }: any) => <Tag {...rest} />;

export const PolymorphicAlias = ({ component: Root = 'section', ...rest }: any) => <Root {...rest} />;

export const NoDefault = ({ as: Tag, ...rest }: any) => <Tag {...rest} />;

export const ComputedDefault = ({ as: Tag = getTag(), ...rest }: any) => <Tag {...rest} />;

export const Redeclared = ({ as: Tag = 'p', ...rest }: any) => {
	const Tag = 'span';
	return <Tag {...rest} />;
};

export const Branches = ({ as: Tag = 'p', align, ...rest }: any) => (cond ? <Tag {...rest} /> : <p {...rest} />);

export const ClassTakesAlign = class extends React.Component<any> {
	render() {
		const { align, ...rest } = this.props;
		return <p {...rest} />;
	}
};

export const RedeclaredInBlock = ({ as: Tag = 'p', ...rest }: any) => {
	if (cond) {
		const Tag = 'span';
		return <Tag {...rest} />;
	}
	return <p {...rest} />;
};

export const IntrinsicTagBesideProp = ({ label, ...rest }: any) => <label {...rest} />;

export const StringKey = ({ as: Tag = 'p', ...rest }: any) => <Tag {...rest} />;

export const TemplateDefault = ({ as: Tag = `p`, ...rest }: any) => <Tag {...rest} />;

export const ComputedKey = ({ [key]: x, align, ...rest }: any) => <p {...rest} />;

export const NestedPattern = ({ style: { color }, ...rest }: any) => <p {...rest} />;

export const LateTag = (props: any) => {
	const { as: Tag = 'p', ...rest } = props;
	return <Tag {...rest} />;
};

export const Wrapped = React.forwardRef(({ align, ...rest }: any, ref) => <p ref={ref} {...rest} />);

export const Memoized = React.memo(({ align, ...rest }: any) => <p {...rest} />);

export const PropsDotAs = (props: any) => {
	const Tag = props.as;
	return <Tag {...props} />;
};

export const ChildrenAndTag = ({ as: Tag = 'div', children, ...rest }: any) => <Tag {...rest}>{children}</Tag>;

export function ThisParameter(this: unknown, { align, ...rest }: any) {
	return <p {...rest} />;
}
