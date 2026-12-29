//! The elements: their tags, attributes and contents.

use super::{rendered, rendered_by};

/// Checks what `return <expression>` renders.
fn check<const N: usize>(expected: [(&str, &str); N]) {
    for (expression, tree) in expected {
        assert_eq!(rendered_by(&format!("return {expression};")), tree, "{expression}");
    }
}

fn check_bodies<const N: usize>(expected: [(&str, &str); N]) {
    for (body, tree) in expected {
        assert_eq!(rendered_by(body), tree, "{body}");
    }
}

#[test]
fn have_their_attributes_as_they_are_written() {
    check([
        ("<a b='c' />", "<a b='c'/>"),
        ("<a b=\"&#116;&amp;\" />", "<a b='t&'/>"),
        ("<a b />", "<a b/>"),
        ("<a b='' />", "<a b=''/>"),
        ("<a b={c + 1} />", "<a b={c + 1}/>"),
        ("<a b={(c)} />", "<a b={(c)}/>"),
        ("<a b={'c'} />", "<a b={'c'}/>"),
        (
            "<a b={`c`} d={2} e={true} f={null} g={undefined} />",
            "<a b={`c`} d={2} e={true} f={null} g={undefined}/>",
        ),
        ("<a b={p ? 'x' : 'y'} />", "<a b={p ? 'x' : 'y'}/>"),
        (
            "<a xlink:href='b' aria-label='c' />",
            "<a xlink:href='b' aria-label='c'/>",
        ),
        ("<a 日本='語' b={'😀' + c} />", "<a 日本='語' b={'😀' + c}/>"),
        ("<a b={{}} c={() => 1} />", "<a b={{}} c={() => 1}/>"),
        ("<a b=<i /> />", "<a b=?/>"),
        ("<a b='1' b='2' c />", "<a b='2' c/>"),
    ]);
}

#[test]
fn have_the_props_that_attributes_are_given() {
    check([
        ("<a b={props.c} />", "<a b=props.c/>"),
        ("<a b={(props.c as string)!} />", "<a b=props.c/>"),
        ("<a b={props['c-d']} />", "<a b=props.c-d/>"),
        ("<a b={props.c ?? 'x'} />", "<a b={props.c ?? 'x'}/>"),
        ("<a b={props.c.d} />", "<a b={props.c.d}/>"),
        ("<a b={props.children} />", "<a b={props.children}/>"),
        ("<a b={props} />", "<a b={props}/>"),
    ]);
    check_bodies([
        ("const c = props.d; return <a b={c} />;", "<a b=props.d/>"),
        ("const { d: c } = props; return <a b={c} />;", "<a b=props.d/>"),
        ("const { d: c = 'x' } = props; return <a b={c} />;", "<a b={c}/>"),
        (
            "const { e, ...rest } = props; return <a b={rest.c} />;",
            "<a b=props.c/>",
        ),
        (
            "const c = props.d; { const c = 1; f(c); } return <a b={c} />;",
            "<a b=props.d/>",
        ),
        (
            "const c = props.d; { const c = f(); return <a b={c} />; }",
            "<a b={c}/>",
        ),
        ("let c = props.d; c = f(c); return <a b={c} />;", "<a b={c}/>"),
    ]);
    for (source, tree) in [
        ("const A = ({ c }) => <a b={c} />;", "<a b=props.c/>"),
        (
            "const A = forwardRef(({ c }, ref) => <a b={c} ref={ref} />);",
            "<a b=props.c ref={ref}/>",
        ),
        ("function A(this: X, { c }) { return <a b={c} />; }", "<a b=props.c/>"),
        ("function A(p, q) { return <a b={q.c} />; }", "<a b={q.c}/>"),
        (
            "class A extends Component { render() { return <a b={this.props.c} d={this.c} />; } }",
            "<a b=props.c d={this.c}/>",
        ),
        (
            "class A extends Component { render() { const { c } = this.props; return <a b={c} />; } }",
            "<a b=props.c/>",
        ),
        (
            "class A extends Component { render = (p) => <a b={p.c} d={this.props.e} />; }",
            "<a b={p.c} d=props.e/>",
        ),
        (
            "function A() { return <a b={this.props.c} />; }",
            "<a b={this.props.c}/>",
        ),
    ] {
        assert_eq!(rendered(source), tree, "{source}");
    }
}

#[test]
fn have_the_values_that_the_code_comes_to() {
    check_bodies([
        ("const c = 'x'; return <a b={c} />;", "<a b='x'/>"),
        ("const c = 2; return <a b={c} />;", "<a b=={2}/>"),
        (
            "const c = 1e21, d = 0.5, e = 1 / 3; return <a b={c} d={d} />;",
            "<a b=={1e+21} d=={0.5}/>",
        ),
        (
            "const c = true, d = null; let e; return <a b={c} d={d} e={e} />;",
            "<a b=={true} d=={null} e=={undefined}/>",
        ),
        ("return <a b={'x' + 'y'} />;", "<a b='xy'/>"),
        (
            "const c = 'x'; return <a b={`${c}-${props.d}`} />;",
            "<a b={`${c}-${props.d}`}/>",
        ),
    ]);
}

#[test]
fn have_the_attributes_of_an_object_that_is_spread() {
    check_bodies([
        (
            "const a = { role: 'button' }; return <div {...a} />;",
            "<div role='button'/>",
        ),
        (
            "return <div {...{ role: 'button', hidden: true }} />;",
            "<div role='button' hidden=={true}/>",
        ),
        (
            "const a = { b: 'x', c: props.d, e: f(), g: 1 }; return <i {...a} />;",
            "<i b='x' c=props.d e=? g=={1}/>",
        ),
        ("return <i b='1' {...{ b: '2', c: '3' }} c='4' />;", "<i b='2' c='4'/>"),
        (
            "const a = { b: '1' }, c = { ...a, d: '2' }; return <i {...c} />;",
            "<i b='1' d='2'/>",
        ),
        (
            "const a = { ...props, role: 'button' }; return <i {...a} />;",
            "<i ...props role='button'>children</>",
        ),
        ("return <i {...{ children: 'x', b: '1' }} />;", "<i b='1'>'x'</>"),
        (
            "const a = { ...props }; a.b = '1'; return <i {...a} />;",
            "<i ...?>?(?(?, children))</>",
        ),
        ("const a = { c: '1' }; a.b = '1'; return <i {...a} />;", "<i ...?>?</>"),
        ("return <i {...null} {...undefined} {...false} />;", "<i/>"),
    ]);
}

#[test]
fn have_a_spread_of_the_props() {
    check_bodies([
        ("return <i {...props} />;", "<i ...props>children</>"),
        (
            "const { a, ...rest } = props; return <i {...rest} />;",
            "<i ...props-a>children</>",
        ),
        (
            "const { a, children, ...rest } = props; return <i {...rest} />;",
            "<i ...props-a/>",
        ),
        (
            "const { a, ...x } = props; const { b, ...y } = x; return <i {...y} />;",
            "<i ...props-a-b>children</>",
        ),
        ("const p = props; return <i {...p} />;", "<i ...props>children</>"),
        (
            "const { a, b, ...x } = props; const { b: c, ...y } = props; return <i {...(d ? x : y)} />;",
            "<i ...props-b>children</>",
        ),
    ]);
    assert_eq!(
        rendered("class A extends React.Component { render() { return <i {...this.props} />; } }"),
        "<i ...props>children</>"
    );
}

#[test]
fn have_a_spread_of_something_that_is_not_known() {
    check_bodies([
        ("return <i {...f()} />;", "<i ...?>?</>"),
        ("return <i {...f(props)} />;", "<i ...?>?(?(?, children))</>"),
        ("return <i {...(props.a ? props : {})} />;", "<i ...?>?(?, children)</>"),
        ("return <i {...(props.a && { b: '1' })} />;", "<i ...?/>"),
        ("return <i {...(props.a ? { b: '1' } : { b: '2' })} />;", "<i ...?/>"),
        (
            "return <i {...(props.a ? { children: 'x' } : { b: '2' })} />;",
            "<i ...?>?</>",
        ),
        ("return <i {...props.a} />;", "<i ...?>?</>"),
        ("const a = { b: '1' }; f(a); return <i {...a} />;", "<i ...?>?</>"),
        (
            "const { [props.k]: a, ...rest } = props; return <i {...rest} />;",
            "<i ...?>?(?(?, children))</>",
        ),
    ]);
}

#[test]
fn have_what_is_written_in_them() {
    check([
        ("<a>b</a>", "<a>'b'</>"),
        ("<a> b &amp; c\n d </a>", "<a>' b & c d '</>"),
        ("<a>\n</a>", "<a/>"),
        ("<a>{/* b */}</a>", "<a/>"),
        ("<a>b{1}{'c'}{`d`}</a>", "<a>'b1cd'</>"),
        ("<a>{null}{undefined}{true}{false}</a>", "<a/>"),
        ("<a>{b}</a>", "<a>?</>"),
        ("<a>{props.b}</a>", "<a>?</>"),
        ("<a>{props.b ? <b /> : 'c'}</a>", "<a>(<b/>|'c')</>"),
        ("<a>{props.b && <b />}</a>", "<a>(-|<b/>)</>"),
        ("<a>{props.b || <b />}</a>", "<a>(?|<b/>)</>"),
        ("<a>{[<b />, 'c']}</a>", "<a>[<b/>, 'c']</>"),
        ("<a>{props.b.map(c => <b key={c} />)}</a>", "<a><b key={c}/>*</>"),
        ("<a>{props.b.map(c => null)}</a>", "<a/>"),
        ("<a><>b<c /></></a>", "<a>['b', <c/>]</>"),
        ("<a>{(() => <b />)()}</a>", "<a><b/></>"),
    ]);
}

#[test]
fn have_the_text_that_the_code_puts_together() {
    check([
        (
            "<a>{`b${1}${null}${true}${undefined}`}</a>",
            "<a>'b1nulltrueundefined'</>",
        ),
        ("<a>{`b${props.c}d`}</a>", "<a>['b', ?, 'd']</>"),
        ("<a>{'b' + props.c}</a>", "<a>['b', ?]</>"),
        ("<a>{`b${props.children}`}</a>", "<a>['b', children]</>"),
        ("<a>{`${<b />}`}</a>", "<a>?</>"),
        ("<a>{props.a + 1}</a>", "<a>?</>"),
    ]);
}

#[test]
fn have_the_place_of_the_children() {
    check([
        ("<a>{props.children}</a>", "<a>children</>"),
        ("<a children={props.children} />", "<a>children</>"),
        ("<a>{props.children ?? 'b'}</a>", "<a>(children|'b')</>"),
        (
            "<a>{props.children && <b>{props.children}</b>}</a>",
            "<a>(-|<b>children</>)</>",
        ),
        (
            "<a>{Children.map(props.children, c => <li>{c}</li>)}</a>",
            "<a>?(<li>?(children)</>)</>",
        ),
        (
            "<a>{props.children.map(c => <li>{c}</li>)}</a>",
            "<a><li>?(children)</>*</>",
        ),
        ("<a>{props.children.filter(c => c.key)}</a>", "<a>?(children)</>"),
        ("<a>{f(props.children)}</a>", "<a>?(children)</>"),
        ("<a>{f(<b>{props.children}</b>)}</a>", "<a>?(<b>children</>)</>"),
        ("<a>{f(() => <b>{props.children}</b>)}</a>", "<a>?(<b>children</>)</>"),
        ("<a>{cloneElement(props.children, { b: 1 })}</a>", "<a>?(children)</>"),
        ("<a>{props.children[0]}</a>", "<a>?(children)</>"),
        ("<a>{props.children.length}</a>", "<a>?</>"),
        ("<a>{props?.children}</a>", "<a>(children|-)</>"),
        ("<a>{f(props.children, () => <b />)}</a>", "<a>?(<b/>)</>"),
        ("<a>{f(props.children, b => b.props.children)}</a>", "<a>?</>"),
        (
            "<a>{f(<b>{props.children}</b>, () => c)}</a>",
            "<a>?(<b>children</>)</>",
        ),
        (
            "<a>{Children.map(props.children, c => <B {...c.props} />)}</a>",
            "<a>?(<B ...?>?</>)</>",
        ),
        ("<a>{props.f(props)}</a>", "<a>?</>"),
        ("<a {...f(props)} />", "<a ...?>?(?(?, children))</>"),
        ("<a>{props.b.children}</a>", "<a>?</>"),
        ("<a><b>{props.children}</b></a>", "<a><b>children</></>"),
        ("<B>{props.children}</B>", "<B>children</>"),
        ("<B>{() => <b>{props.children}</b>}</B>", "<B>?(<b>children</>)</>"),
    ]);
    assert_eq!(
        rendered(
            "import { Children } from 'react'; const A = p => <a>{Children.map(p.children, c => <li>{c}</li>)}</a>;"
        ),
        "<a>(<li>?(children)</>*|-)</>"
    );
    check_bodies([
        ("const c = props.children; return <a>{c}</a>;", "<a>children</>"),
        (
            "const { children } = props; const b = <b>{children}</b>; return <a>{b}</a>;",
            "<a><b>children</></>",
        ),
        (
            "function b(c) { return <b>{c}</b>; } return <a>{b(props.children)}</a>;",
            "<a><b>children</></>",
        ),
        (
            "const { children, ...rest } = props; return <a>{rest.children}</a>;",
            "<a/>",
        ),
    ]);
}

#[test]
fn have_the_children_that_their_attributes_give() {
    check([
        ("<a children='b' />", "<a>'b'</>"),
        ("<a children='b'>c</a>", "<a>'c'</>"),
        ("<a children={<b />} />", "<a><b/></>"),
        (
            "<a dangerouslySetInnerHTML={{ __html: b }} />",
            "<a dangerouslySetInnerHTML={{ __html: b }}>?</>",
        ),
        ("<a {...props} children='b' />", "<a ...props>'b'</>"),
        ("<a children='b' {...props} />", "<a ...props>(children|'b')</>"),
        ("<a {...props}>b</a>", "<a ...props>'b'</>"),
    ]);
}

#[test]
fn have_the_tag_that_a_prop_says() {
    for (source, tree) in [
        ("const A = ({ as: Tag }) => <Tag />;", "<Tag:props.as/>"),
        ("const A = ({ as: Tag = 'p' }) => <Tag />;", "<Tag:props.as=p/>"),
        ("const A = ({ as: Tag = `p` }) => <Tag />;", "<Tag:props.as=p/>"),
        ("const A = ({ as: Tag = P }) => <Tag />;", "<Tag/>"),
        (
            "function A(props) { const Tag = props.as || 'p'; return <Tag />; }",
            "<Tag:props.as=p/>",
        ),
        (
            "function A(props) { const Tag = props.as ? props.as : 'p'; return <Tag />; }",
            "<Tag:props.as=p/>",
        ),
        (
            "function A({ as = 'p' }) { const Tag = as; return <Tag />; }",
            "<Tag:props.as=p/>",
        ),
        // The string is not what is left without the prop
        (
            "function A({ as, b }) { const Tag = b ? 'p' : as; return <Tag />; }",
            "<Tag/>",
        ),
        (
            "function A({ as: Tag, b }) { if (b) Tag = 'p'; return <Tag />; }",
            "<Tag/>",
        ),
        (
            "function A({ as, b }) { const f = Tag => <Tag />; return f(b ? 'p' : as); }",
            "<Tag/>",
        ),
        ("function A(props) { return <props.as />; }", "<props.as:props.as/>"),
        ("function A({ label }) { return <label />; }", "<label/>"),
        (
            "function A({ big }) { const Tag = big ? 'h1' : 'h2'; return <Tag />; }",
            "<Tag/>",
        ),
    ] {
        assert_eq!(rendered(source), tree, "{source}");
    }
}

#[test]
fn have_the_name_that_a_component_has_in_the_file() {
    for (source, tree) in [
        ("const A = () => <B />;", "<B/>"),
        ("const A = () => <B.C.D />;", "<B.C.D/>"),
        ("const A = () => <svg:path />;", "<svg:path/>"),
        ("function A() { const B = 'b'; return <B />; }", "<b/>"),
        (
            "import { C } from 'c'; const B = memo(C); const A = () => <B />;",
            "<C/>",
        ),
        (
            "import { C } from 'c'; const B = connect(a)(C); const A = () => <B />;",
            "<C/>",
        ),
        (
            "import * as C from 'c'; const B = C.D; const A = () => <B />;",
            "<C.D/>",
        ),
        (
            "import * as C from 'c'; const B = memo(C.D); const A = () => <B />;",
            "<C.D/>",
        ),
        (
            "import * as C from 'c'; const { D: B } = C; const A = () => <B />;",
            "<C.D/>",
        ),
        ("const C = { D }; const B = C.D; const A = () => <B />;", "<B/>"),
        ("const B = make(kind); const A = () => <B />;", "<B/>"),
        ("const B = 'b'; const A = () => <B />;", "<b/>"),
        ("const B = C; const D = B; const A = () => <D />;", "<C/>"),
        ("const B = C; const C = B; const A = () => <B />;", "<B/>"),
        ("let B = C; const A = () => <B />;", "<B/>"),
        ("const B = memo(C); const A = () => <B />;", "<B/>"),
        ("import B from 'b'; const A = () => <B />;", "<B/>"),
        (
            "import B from 'b'; const A = () => { const C = B; return <C />; };",
            "<B/>",
        ),
        (
            "import { B as C } from 'b'; const D = C; const A = () => <D />;",
            "<C/>",
        ),
        ("import { B, B as C } from 'b'; const A = () => <C />;", "<C/>"),
        (
            "import * as B from 'b'; const A = () => { const { C } = B; return <C />; };",
            "<B.C/>",
        ),
        ("import B from 'b'; const A = () => <B.C />;", "<B.C/>"),
        ("const B = { C: 'c' }; const A = () => <B.C />;", "<B.C/>"),
        (
            "class A extends Component { render() { return <this.B />; } }",
            "<this.B/>",
        ),
        ("function A({ c }) { const B = c ? X : Y; return <B />; }", "<B/>"),
    ] {
        assert_eq!(rendered(source), tree, "{source}");
    }
}

#[test]
fn are_those_of_a_constant_of_the_module() {
    for (source, tree) in [
        ("const b = <b>c</b>; const A = () => <a>{b}</a>;", "<a><b>'c'</></>"),
        ("const b = 'c'; const A = () => <a>{b}</a>;", "<a>'c'</>"),
        ("let b = <b />; const A = () => <a>{b}</a>;", "<a>?</>"),
        ("const b = { c: 'd' }; const A = () => <a {...b} />;", "<a c='d'/>"),
        (
            "const b = { ...c }, c = { ...b }; const A = () => <a {...b} />;",
            "<a ...?>?</>",
        ),
        ("const b = c; const c = b; const A = () => <a>{b}</a>;", "<a>?</>"),
    ] {
        assert_eq!(rendered(source), tree, "{source}");
    }
}

#[test]
fn have_the_values_of_constants_of_the_module() {
    for (constant, attribute) in [
        ("const c = 'd';", "b='d'"),
        ("const c = `d-${1}`;", "b='d-1'"),
        ("const c = 2;", "b=={2}"),
        ("const c = undefined;", "b=={undefined}"),
        ("export const c = 'd' as const;", "b='d'"),
        ("const c = d ? 'd' : 'e';", "b={c}"),
        ("const c = f();", "b={c}"),
        ("let c = 'd'; c = 'e';", "b={c}"),
        ("const d = 'e'; const c = d;", "b={c}"),
        ("const c = { d: 'e' };", "b={c}"),
        ("import c from 'd';", "b={c}"),
    ] {
        assert_eq!(
            rendered(&format!("{constant} const A = () => <a b={{c}} />;")),
            format!("<a {attribute}/>"),
            "{constant}"
        );
    }
}

#[test]
fn have_a_sum_as_a_text_only_when_a_part_of_it_is_one() {
    for (code, tree) in [
        ("props.b + props.b + 1", "<p>?</>"),
        ("props.b + 'c' + props.b", "<p>[?, 'c', ?]</>"),
        ("(props.b + 'c') + (props.b + 'c')", "<p>[?, 'c', ?, 'c']</>"),
    ] {
        assert_eq!(rendered_by(&format!("return <p>{{{code}}}</p>;")), tree, "{code}");
    }
}

/// With one of the places left out, the others would be taken to have what is in it.
#[test]
fn have_the_children_in_each_place_that_has_some_of_them() {
    let in_two = "return <a><h2>{first}</h2><div>{rest}</div></a>;";
    for (body, tree) in [
        (
            format!("const [first, ...rest] = props.children; {in_two}"),
            "<a>[<h2>?(children)</>, <div>?(children)</>]</>",
        ),
        (
            format!("const [first, ...rest] = Children.toArray(props.children); {in_two}"),
            "<a>[<h2>?(children)</>, <div>?(children)</>]</>",
        ),
        (
            "const [first, ...rest] = props.children; return <a><b>{first}</b>{rest.map(c => <li>{c}</li>)}</a>;"
                .to_owned(),
            "<a>[<b>?(children)</>, <li>?(children)</>*]</>",
        ),
        (
            "return <a><p>{props.children[0]}</p><ul>{props.children.slice(1)}</ul></a>;".to_owned(),
            "<a>[<p>?(children)</>, <ul>?(children)</>]</>",
        ),
        (
            "const { b, ...rest } = props; return <a>{rest}</a>;".to_owned(),
            "<a>?</>",
        ),
    ] {
        assert_eq!(rendered_by(&body), tree, "{body}");
    }
}

#[test]
fn have_no_attribute_as_that_of_a_prop_with_a_default_elsewhere() {
    let class = |member: &str, body: &str| {
        format!("class A extends Component {{ static {member}; render() {{ return {body}; }} }}")
    };
    for (source, tree) in [
        (
            class("defaultProps = { b: 1 }", "<a c={this.props.b} />"),
            "<a c={this.props.b}/>",
        ),
        (
            class("propTypes = { b: 1 }", "<a c={this.props.b} />"),
            "<a c=props.b/>",
        ),
        (
            class("defaultProps = { b: 1 }", "<a {...this.props} />"),
            "<a ...? ...props>children</>",
        ),
        (
            "const A = p => <a c={p.b} />; A.defaultProps = { b: 1 };".to_owned(),
            "<a c={p.b}/>",
        ),
        (
            "function A({ b }) { return <a c={b} />; } A.defaultProps = { b: 1 };".to_owned(),
            "<a c={b}/>",
        ),
        (
            "const A = p => <a c={p.b} />; B.defaultProps = { b: 1 };".to_owned(),
            "<a c=props.b/>",
        ),
    ] {
        assert_eq!(rendered(&source), tree, "{source}");
    }
}
