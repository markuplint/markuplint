//! chrono-node `locales/pt/`: Portuguese.

use super::super::calculation::weekdays::Modifier;
use super::super::calculation::years::find_most_likely_ad_year;
use super::super::calculation::{assign_similar_date, imply_similar_time};
use super::super::common::casual_references as references;
use super::super::common::month_name::MonthNameReader;
use super::super::common::refiners::{merge_date_range, merge_date_time};
use super::super::common::time_expression::TimeExpression;
use super::super::common::{include_common_configuration, slash_date_format};
use super::super::pattern::{Dictionary, js, look_up, match_any_pattern, parse_int};
use super::super::results::{AM, Component, PM};
use super::super::{Chrono, Parser};

const MONTH_DICTIONARY: Dictionary<f64> = &[
    ("janeiro", 1.0),
    ("jan", 1.0),
    ("jan.", 1.0),
    ("fevereiro", 2.0),
    ("fev", 2.0),
    ("fev.", 2.0),
    ("março", 3.0),
    ("mar", 3.0),
    ("mar.", 3.0),
    ("abril", 4.0),
    ("abr", 4.0),
    ("abr.", 4.0),
    ("maio", 5.0),
    ("mai", 5.0),
    ("mai.", 5.0),
    ("junho", 6.0),
    ("jun", 6.0),
    ("jun.", 6.0),
    ("julho", 7.0),
    ("jul", 7.0),
    ("jul.", 7.0),
    ("agosto", 8.0),
    ("ago", 8.0),
    ("ago.", 8.0),
    ("setembro", 9.0),
    ("set", 9.0),
    ("set.", 9.0),
    ("outubro", 10.0),
    ("out", 10.0),
    ("out.", 10.0),
    ("novembro", 11.0),
    ("nov", 11.0),
    ("nov.", 11.0),
    ("dezembro", 12.0),
    ("dez", 12.0),
    ("dez.", 12.0),
];

const WEEKDAY_DICTIONARY: Dictionary<f64> = &[
    ("domingo", 0.0),
    ("dom", 0.0),
    ("segunda", 1.0),
    ("segunda-feira", 1.0),
    ("seg", 1.0),
    ("terça", 2.0),
    ("terça-feira", 2.0),
    ("ter", 2.0),
    ("quarta", 3.0),
    ("quarta-feira", 3.0),
    ("qua", 3.0),
    ("quinta", 4.0),
    ("quinta-feira", 4.0),
    ("qui", 4.0),
    ("sexta", 5.0),
    ("sexta-feira", 5.0),
    ("sex", 5.0),
    ("sábado", 6.0),
    ("sabado", 6.0),
    ("sab", 6.0),
];

const YEAR_PATTERN: &str = r"[0-9]{1,4}(?![^\s]\d)(?:\s*[a|d]\.?\s*c\.?|\s*a\.?\s*d\.?)?";

fn parse_year(text: &str) -> f64 {
    let number = parse_int(text);
    if js!("^[0-9]{1,4}$").is_match(text) {
        find_most_likely_ad_year(number)
    } else if js!(r"a\.?\s*c\.?", "i").is_match(text) {
        -number
    } else {
        number
    }
}

/// `createCasualConfiguration()`
pub fn casual() -> Chrono {
    let mut chrono = include_common_configuration(
        vec![
            slash_date_format::parser(true),
            weekday(),
            time_expression(),
            month_name_little_endian(),
        ],
        vec![
            merge_date_time(|between| js!(r"^\s*(?:,|à)?\s*$").is_match(between)),
            merge_date_range(|between| js!(r"^\s*(?:-)\s*$", "i").is_match(between)),
        ],
    );
    chrono.parsers.extend([casual_date(), casual_time()]);
    chrono
}

/// `PTCasualDateParser`
fn casual_date() -> Parser {
    const PATTERN: &str = r"(agora|hoje|amanha|amanhã|ontem)(?=\W|$)";
    Parser::with_word_boundary(PATTERN, "i", |context, found| {
        let reference = &context.reference;
        let components = match found.text().to_lowercase().as_str() {
            "agora" => references::now(reference),
            "hoje" => references::today(reference),
            "ontem" => references::yesterday(reference),
            // amanha, amanhã
            _ => references::tomorrow(reference),
        };
        Some(context.result_of(found, components))
    })
}

/// `PTCasualTimeParser`
fn casual_time() -> Parser {
    const PATTERN: &str = r"(?:esta\s*)?(manha|manhã|tarde|meia-noite|meio-dia|noite)(?=\W|$)";
    Parser::with_word_boundary(PATTERN, "i", |context, found| {
        let mut components = context.components();
        let time = match found.group(1).to_lowercase().as_str() {
            "tarde" => Some((15.0, PM)),
            "noite" => Some((22.0, PM)),
            "manha" | "manhã" => Some((6.0, AM)),
            "meio-dia" => Some((12.0, AM)),
            // meia-noite
            _ => None,
        };
        if let Some((hour, meridiem)) = time {
            components.imply(Component::Hour, hour);
            components.imply(Component::Meridiem, meridiem);
        } else {
            let mut next_day = context.reference.date();
            next_day.add_days(1.0);
            assign_similar_date(&mut components, &next_day);
            imply_similar_time(&mut components, &next_day);
            components.imply(Component::Hour, 0.0);
            components.imply(Component::Minute, 0.0);
            components.imply(Component::Second, 0.0);
        }
        Some(context.result_of(found, components.into_casual_reference()))
    })
}

/// `PTMonthNameLittleEndianParser`
fn month_name_little_endian() -> Parser {
    const READER: MonthNameReader = MonthNameReader {
        months: MONTH_DICTIONARY,
        parse_day: parse_int,
        parse_year,
    };
    let month = match_any_pattern(MONTH_DICTIONARY);
    let pattern = format!(
        r"([0-9]{{1,2}})(?:º|ª|°)?(?:\s*(?:desde|de|\-|\–|ao?|\s)\s*([0-9]{{1,2}})(?:º|ª|°)?)?\s*(?:de)?\s*(?:-|/|\s*(?:de|,)?\s*)({month})(?:\s*(?:de|,)?\s*({YEAR_PATTERN}))?(?=\W|$)"
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        READER.read_little_endian(context, found)
    })
}

/// `PTTimeExpressionParser`
fn time_expression() -> Parser {
    TimeExpression {
        primary_prefix: r"(?:(?:ao?|às?|das|da|de|do)\s*)?",
        following_phase: r"\s*(?:\-|\–|\~|\〜|a(?:o)?|\?)\s*",
        ..TimeExpression::BASE
    }
    .parser()
}

/// `PTWeekdayParser`
fn weekday() -> Parser {
    const PREFIX_GROUP: usize = 1;
    const WEEKDAY_GROUP: usize = 2;
    const POSTFIX_GROUP: usize = 3;
    let pattern = format!(
        r"(?:(?:\,|\(|\（)\s*)?(?:(este|esta|passado|pr[oó]ximo)\s*)?({})(?:\s*(?:\,|\)|\）))?(?:\s*(este|esta|passado|pr[óo]ximo)\s*semana)?(?=\W|\d|$)",
        match_any_pattern(WEEKDAY_DICTIONARY)
    );
    Parser::with_word_boundary(&pattern, "i", |context, found| {
        let weekday = look_up(WEEKDAY_DICTIONARY, &found.group(WEEKDAY_GROUP).to_lowercase())?;
        let modifier = found.truthy(PREFIX_GROUP).or_else(|| found.truthy(POSTFIX_GROUP));
        let modifier = match modifier.unwrap_or_default().to_lowercase().as_str() {
            // chrono-node reads the last week as the present one
            "passado" | "este" => Some(Modifier::This),
            "próximo" | "proximo" => Some(Modifier::Next),
            _ => None,
        };
        Some(context.weekday_result(found, weekday, modifier))
    })
}
