//! Ports `packages/@markuplint/ml-spec/src/algorithm/aria/implicit-value.ts` and
//! `.../native-state.ts`.

use markuplint_core::mlast::NamespaceURI;
use markuplint_dom::node::ElementData;
use markuplint_types::spec::aria::ARIAVersion;
use markuplint_types::spec::types::ARIAProperty;

use crate::aria_check::element_local_name;

/// The Implicit Value for Role of a role, per edition: the value that a role gives a state or property in
/// place of its default, which the element has when the author does not set the attribute. A row that names
/// no value (the minimum of `spinbutton`, the `aria-valuenow` of `slider` half way between its minimum and
/// maximum) is left out.
///
/// > Roles that require a state or property to have a non-standard default value indicate this in the "Implicit Value for Role".
///
/// > Elements with the role alert have an implicit aria-live value of assertive, and an implicit aria-atomic value of true.
///
/// > Elements with the role combobox have an implicit aria-haspopup value of listbox.
///
/// > Elements with the role listbox have an implicit aria-orientation value of vertical.
///
/// > Elements with the role log have an implicit aria-live value of polite.
///
/// > Elements with the role menu have an implicit aria-orientation value of vertical.
///
/// > Elements with the role menubar have an implicit aria-orientation value of horizontal.
///
/// > Default for aria-valuemin is 0.
///
/// > Default for aria-valuemax is 100.
///
/// > Elements with the role scrollbar have an implicit aria-orientation value of vertical.
///
/// > Elements with the role separator have an implicit aria-orientation value of horizontal.
///
/// > Elements with the role slider have an implicit aria-orientation value of horizontal.
///
/// > Elements with the role status have an implicit aria-live value of polite and an implicit aria-atomic value of true.
///
/// > Default for aria-selected is false.
///
/// > Elements with the role tablist have an implicit aria-orientation value of horizontal.
///
/// > Elements with the role toolbar have an implicit aria-orientation value of horizontal.
///
/// > Elements with the role tree have an implicit aria-orientation value of vertical.
///
/// The rows of ARIA 1.1 and 1.2 are those of their Recommendations (1.1 also gives `aria-checked` of the
/// checkable roles, `aria-expanded` of `combobox`, `aria-level` of `heading`, and `aria-valuenow` of
/// `separator` and `spinbutton`; 1.2 `aria-selected` of `option` and `aria-valuenow` of `spinbutton`).
///
/// - <https://w3c.github.io/aria/#implictValueForRole>
/// - <https://w3c.github.io/aria/#alert>
/// - <https://w3c.github.io/aria/#separator>
/// - <https://w3c.github.io/aria/#status>
fn implicit_value_row(role: &str, property: &str, version: ARIAVersion) -> Option<&'static str> {
    let edition = match (version, role, property) {
        (ARIAVersion::V1_1, "checkbox" | "menuitemcheckbox" | "menuitemradio" | "radio" | "switch", "aria-checked")
        | (ARIAVersion::V1_1, "combobox", "aria-expanded")
        | (ARIAVersion::V1_1 | ARIAVersion::V1_2, "option", "aria-selected") => Some("false"),
        (ARIAVersion::V1_1, "heading", "aria-level") => Some("2"),
        (ARIAVersion::V1_1, "separator", "aria-valuenow") => Some("50"),
        (ARIAVersion::V1_1 | ARIAVersion::V1_2, "spinbutton", "aria-valuenow")
        | (ARIAVersion::V1_2 | ARIAVersion::V1_3, "meter" | "progressbar", "aria-valuemin") => Some("0"),
        (ARIAVersion::V1_2 | ARIAVersion::V1_3, "meter" | "progressbar", "aria-valuemax") => Some("100"),
        _ => None,
    };
    if edition.is_some() {
        return edition;
    }
    match (role, property) {
        ("alert", "aria-live") => Some("assertive"),
        ("alert" | "status", "aria-atomic") => Some("true"),
        ("combobox", "aria-haspopup") => Some("listbox"),
        ("listbox" | "menu" | "scrollbar" | "tree", "aria-orientation") => Some("vertical"),
        ("log" | "status", "aria-live") => Some("polite"),
        ("menubar" | "separator" | "slider" | "tablist" | "toolbar", "aria-orientation") => Some("horizontal"),
        ("scrollbar" | "separator" | "slider", "aria-valuemin") => Some("0"),
        ("scrollbar" | "separator" | "slider", "aria-valuemax") => Some("100"),
        ("tab", "aria-selected") => Some("false"),
        _ => None,
    }
}

/// The roles that have a row in some edition, for [`has_implicit_value_of_some_role`].
const ROLES_WITH_ROWS: &[&str] = &[
    "alert",
    "checkbox",
    "combobox",
    "heading",
    "listbox",
    "log",
    "menu",
    "menubar",
    "menuitemcheckbox",
    "menuitemradio",
    "meter",
    "option",
    "progressbar",
    "radio",
    "scrollbar",
    "separator",
    "slider",
    "spinbutton",
    "status",
    "switch",
    "tab",
    "tablist",
    "toolbar",
    "tree",
];

/// The value that an element of a role has for a state or property when the author does not set it: the
/// implicit value of its role, if the role gives one, for a native `progress` or `meter` the range of the
/// element, and for a heading element its rank. The value of a native attribute that the element has
/// (`min`, `max`, `checked`) comes before it, which this does not read (TS `getImplicitValueOfRole`).
///
/// A native `progress` or `meter` gives the range in place of the implicit value of its role: the default of
/// its `max` is 1.0 and the minimum is 0, which its value range maps to.
///
/// - <https://w3c.github.io/html-aam/#el-progress>
/// - <https://html.spec.whatwg.org/multipage/form-elements.html#attr-progress-max>
/// - <https://www.w3.org/TR/html-aria/#el-h1-h6>
#[must_use]
pub fn get_implicit_value_of_role(
    el: Option<&ElementData>,
    role: &str,
    property: &str,
    version: ARIAVersion,
) -> Option<String> {
    if let Some(el) = el {
        if is_value_of_native_state(el, property) {
            return None;
        }
        if el.namespace == NamespaceURI::XHTML {
            let local_name = element_local_name(el);
            if local_name == "progress" || local_name == "meter" {
                match property {
                    "aria-valuemin" => return Some("0".to_owned()),
                    "aria-valuemax" => return Some("1".to_owned()),
                    _ => {}
                }
            }
            // The level of a heading element is its rank, which its implicit role `heading` takes
            if role == "heading"
                && property == "aria-level"
                && let [b'h', rank @ b'1'..=b'6'] = local_name.as_bytes()
            {
                return Some(char::from(*rank).to_string());
            }
        }
    }
    implicit_value_row(role, property, version).map(str::to_owned)
}

/// Whether the value of the state or property of a native element is its own state, which the markup does
/// not tell in full: the value of an `input` (its `aria-valuenow`, which the `value` attribute only starts)
/// and the selectedness of an `option` (its `aria-selected`, which the `select` gives the first option when
/// none has `selected`). No implicit value of its role stands for it.
///
/// - <https://w3c.github.io/html-aam/#el-input-number>
/// - <https://w3c.github.io/html-aam/#el-option>
#[must_use]
pub fn is_value_of_native_state(el: &ElementData, property: &str) -> bool {
    if el.namespace != NamespaceURI::XHTML {
        return false;
    }
    let local_name = element_local_name(el);
    (local_name == "input" && property == "aria-valuenow") || (local_name == "option" && property == "aria-selected")
}

/// Whether some role gives the property an implicit value, so that what an element has without it depends
/// on the role.
#[must_use]
pub fn has_implicit_value_of_some_role(property: &str, version: ARIAVersion) -> bool {
    ROLES_WITH_ROWS
        .iter()
        .any(|role| implicit_value_row(role, property, version).is_some())
}

/// The value that a native state of the element gives a state or property in place of an attribute: the
/// `defaultindeterminate` attribute of a checkbox, a proposal of the HTML Standard (#5008), makes its
/// indeterminateness initially true, which HTML-AAM exposes as `aria-checked="mixed"` whether the element is
/// checked or not, and over an `aria-checked` attribute. Indeterminateness has no effect on a switch, and a
/// role that takes no `mixed` (`role="switch"`, `role="option"`) is given nothing (TS
/// `getNativeStateValue`).
///
/// > checkbox role, with the aria-checked state set to "mixed" if the element's indeterminate IDL attribute
/// > is true, or "true" if the element's checkedness is true, or "false" otherwise
///
/// > If the element has the indeterminate [IDL] set and the aria-checked attribute set, User Agents MUST
/// > expose only the indeterminate [IDL] state.
///
/// The condition is the one of the attribute in `@markuplint/html-spec` (`spec.input.jsonc`); change them
/// together.
///
/// - <https://w3c.github.io/html-aam/#el-input-checkbox>
/// - <https://w3c.github.io/html-aam/#att-indeterminate>
/// - <https://github.com/whatwg/html/pull/13224>
#[must_use]
pub fn get_native_state_value(el: &ElementData, spec: &ARIAProperty, role: Option<&str>) -> Option<&'static str> {
    if spec.name != "aria-checked" || el.namespace != NamespaceURI::XHTML || element_local_name(el) != "input" {
        return None;
    }
    let is_checkbox = markuplint_dom::helpers::get_attr_value_from_el(el, "type")
        .is_some_and(|value| value.eq_ignore_ascii_case("checkbox"));
    let indeterminate = markuplint_dom::helpers::get_html_attr_from_el(el, "defaultindeterminate").is_some();
    let switch = markuplint_dom::helpers::get_html_attr_from_el(el, "switch").is_some();
    (is_checkbox && indeterminate && !switch && super::value::is_valid_aria_value(spec, "mixed", role, false, false))
        .then_some("mixed")
}
