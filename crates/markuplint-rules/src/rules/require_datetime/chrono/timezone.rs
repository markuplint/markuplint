//! chrono-node `timezone.js`: the offsets of the abbreviations of time zones.

use jiff::tz::TimeZone;

use super::date::JsDate;

/// The offset from UTC that an abbreviation stands for, in minutes.
#[derive(Clone, Copy)]
enum Offset {
    Fixed(f64),
    /// An hour more than `standard` from 2:00 of the last Sunday of March to 3:00 of the last Sunday of October.
    Europe {
        standard: f64,
    },
    /// An hour more than `standard` from 2:00 of the second Sunday of March to 2:00 of the first Sunday of November.
    NorthAmerica {
        standard: f64,
    },
}

/// `TIMEZONE_ABBR_MAP`. The key `ChST` never matches, because the abbreviation is looked up in upper case.
#[rustfmt::skip]
const TIMEZONE_ABBR_MAP: &[(&str, Offset)] = &[
    ("ACDT", Offset::Fixed(630.0)),
    ("ACST", Offset::Fixed(570.0)),
    ("ADT", Offset::Fixed(-180.0)),
    ("AEDT", Offset::Fixed(660.0)),
    ("AEST", Offset::Fixed(600.0)),
    ("AFT", Offset::Fixed(270.0)),
    ("AKDT", Offset::Fixed(-480.0)),
    ("AKST", Offset::Fixed(-540.0)),
    ("ALMT", Offset::Fixed(360.0)),
    ("AMST", Offset::Fixed(-180.0)),
    ("AMT", Offset::Fixed(-240.0)),
    ("ANAST", Offset::Fixed(720.0)),
    ("ANAT", Offset::Fixed(720.0)),
    ("AQTT", Offset::Fixed(300.0)),
    ("ART", Offset::Fixed(-180.0)),
    ("AST", Offset::Fixed(-240.0)),
    ("AWDT", Offset::Fixed(540.0)),
    ("AWST", Offset::Fixed(480.0)),
    ("AZOST", Offset::Fixed(0.0)),
    ("AZOT", Offset::Fixed(-60.0)),
    ("AZST", Offset::Fixed(300.0)),
    ("AZT", Offset::Fixed(240.0)),
    ("BNT", Offset::Fixed(480.0)),
    ("BOT", Offset::Fixed(-240.0)),
    ("BRST", Offset::Fixed(-120.0)),
    ("BRT", Offset::Fixed(-180.0)),
    ("BST", Offset::Fixed(60.0)),
    ("BTT", Offset::Fixed(360.0)),
    ("CAST", Offset::Fixed(480.0)),
    ("CAT", Offset::Fixed(120.0)),
    ("CCT", Offset::Fixed(390.0)),
    ("CDT", Offset::Fixed(-300.0)),
    ("CEST", Offset::Fixed(120.0)),
    ("CET", Offset::Europe { standard: 60.0 }),
    ("CHADT", Offset::Fixed(825.0)),
    ("CHAST", Offset::Fixed(765.0)),
    ("CKT", Offset::Fixed(-600.0)),
    ("CLST", Offset::Fixed(-180.0)),
    ("CLT", Offset::Fixed(-240.0)),
    ("COT", Offset::Fixed(-300.0)),
    ("CST", Offset::Fixed(-360.0)),
    ("CT", Offset::NorthAmerica { standard: -360.0 }),
    ("CVT", Offset::Fixed(-60.0)),
    ("CXT", Offset::Fixed(420.0)),
    ("ChST", Offset::Fixed(600.0)),
    ("DAVT", Offset::Fixed(420.0)),
    ("EASST", Offset::Fixed(-300.0)),
    ("EAST", Offset::Fixed(-360.0)),
    ("EAT", Offset::Fixed(180.0)),
    ("ECT", Offset::Fixed(-300.0)),
    ("EDT", Offset::Fixed(-240.0)),
    ("EEST", Offset::Fixed(180.0)),
    ("EET", Offset::Fixed(120.0)),
    ("EGST", Offset::Fixed(0.0)),
    ("EGT", Offset::Fixed(-60.0)),
    ("EST", Offset::Fixed(-300.0)),
    ("ET", Offset::NorthAmerica { standard: -300.0 }),
    ("FJST", Offset::Fixed(780.0)),
    ("FJT", Offset::Fixed(720.0)),
    ("FKST", Offset::Fixed(-180.0)),
    ("FKT", Offset::Fixed(-240.0)),
    ("FNT", Offset::Fixed(-120.0)),
    ("GALT", Offset::Fixed(-360.0)),
    ("GAMT", Offset::Fixed(-540.0)),
    ("GET", Offset::Fixed(240.0)),
    ("GFT", Offset::Fixed(-180.0)),
    ("GILT", Offset::Fixed(720.0)),
    ("GMT", Offset::Fixed(0.0)),
    ("GST", Offset::Fixed(240.0)),
    ("GYT", Offset::Fixed(-240.0)),
    ("HAA", Offset::Fixed(-180.0)),
    ("HAC", Offset::Fixed(-300.0)),
    ("HADT", Offset::Fixed(-540.0)),
    ("HAE", Offset::Fixed(-240.0)),
    ("HAP", Offset::Fixed(-420.0)),
    ("HAR", Offset::Fixed(-360.0)),
    ("HAST", Offset::Fixed(-600.0)),
    ("HAT", Offset::Fixed(-90.0)),
    ("HAY", Offset::Fixed(-480.0)),
    ("HKT", Offset::Fixed(480.0)),
    ("HLV", Offset::Fixed(-210.0)),
    ("HNA", Offset::Fixed(-240.0)),
    ("HNC", Offset::Fixed(-360.0)),
    ("HNE", Offset::Fixed(-300.0)),
    ("HNP", Offset::Fixed(-480.0)),
    ("HNR", Offset::Fixed(-420.0)),
    ("HNT", Offset::Fixed(-150.0)),
    ("HNY", Offset::Fixed(-540.0)),
    ("HOVT", Offset::Fixed(420.0)),
    ("ICT", Offset::Fixed(420.0)),
    ("IDT", Offset::Fixed(180.0)),
    ("IOT", Offset::Fixed(360.0)),
    ("IRDT", Offset::Fixed(270.0)),
    ("IRKST", Offset::Fixed(540.0)),
    ("IRKT", Offset::Fixed(540.0)),
    ("IRST", Offset::Fixed(210.0)),
    ("IST", Offset::Fixed(330.0)),
    ("JST", Offset::Fixed(540.0)),
    ("KGT", Offset::Fixed(360.0)),
    ("KRAST", Offset::Fixed(480.0)),
    ("KRAT", Offset::Fixed(480.0)),
    ("KST", Offset::Fixed(540.0)),
    ("KUYT", Offset::Fixed(240.0)),
    ("LHDT", Offset::Fixed(660.0)),
    ("LHST", Offset::Fixed(630.0)),
    ("LINT", Offset::Fixed(840.0)),
    ("MAGST", Offset::Fixed(720.0)),
    ("MAGT", Offset::Fixed(720.0)),
    ("MART", Offset::Fixed(-510.0)),
    ("MAWT", Offset::Fixed(300.0)),
    ("MDT", Offset::Fixed(-360.0)),
    ("MESZ", Offset::Fixed(120.0)),
    ("MEZ", Offset::Fixed(60.0)),
    ("MHT", Offset::Fixed(720.0)),
    ("MMT", Offset::Fixed(390.0)),
    ("MSD", Offset::Fixed(240.0)),
    ("MSK", Offset::Fixed(180.0)),
    ("MST", Offset::Fixed(-420.0)),
    ("MT", Offset::NorthAmerica { standard: -420.0 }),
    ("MUT", Offset::Fixed(240.0)),
    ("MVT", Offset::Fixed(300.0)),
    ("MYT", Offset::Fixed(480.0)),
    ("NCT", Offset::Fixed(660.0)),
    ("NDT", Offset::Fixed(-90.0)),
    ("NFT", Offset::Fixed(690.0)),
    ("NOVST", Offset::Fixed(420.0)),
    ("NOVT", Offset::Fixed(360.0)),
    ("NPT", Offset::Fixed(345.0)),
    ("NST", Offset::Fixed(-150.0)),
    ("NUT", Offset::Fixed(-660.0)),
    ("NZDT", Offset::Fixed(780.0)),
    ("NZST", Offset::Fixed(720.0)),
    ("OMSST", Offset::Fixed(420.0)),
    ("OMST", Offset::Fixed(420.0)),
    ("PDT", Offset::Fixed(-420.0)),
    ("PET", Offset::Fixed(-300.0)),
    ("PETST", Offset::Fixed(720.0)),
    ("PETT", Offset::Fixed(720.0)),
    ("PGT", Offset::Fixed(600.0)),
    ("PHOT", Offset::Fixed(780.0)),
    ("PHT", Offset::Fixed(480.0)),
    ("PKT", Offset::Fixed(300.0)),
    ("PMDT", Offset::Fixed(-120.0)),
    ("PMST", Offset::Fixed(-180.0)),
    ("PONT", Offset::Fixed(660.0)),
    ("PST", Offset::Fixed(-480.0)),
    ("PT", Offset::NorthAmerica { standard: -480.0 }),
    ("PWT", Offset::Fixed(540.0)),
    ("PYST", Offset::Fixed(-180.0)),
    ("PYT", Offset::Fixed(-240.0)),
    ("RET", Offset::Fixed(240.0)),
    ("SAMT", Offset::Fixed(240.0)),
    ("SAST", Offset::Fixed(120.0)),
    ("SBT", Offset::Fixed(660.0)),
    ("SCT", Offset::Fixed(240.0)),
    ("SGT", Offset::Fixed(480.0)),
    ("SRT", Offset::Fixed(-180.0)),
    ("SST", Offset::Fixed(-660.0)),
    ("TAHT", Offset::Fixed(-600.0)),
    ("TFT", Offset::Fixed(300.0)),
    ("TJT", Offset::Fixed(300.0)),
    ("TKT", Offset::Fixed(780.0)),
    ("TLT", Offset::Fixed(540.0)),
    ("TMT", Offset::Fixed(300.0)),
    ("TVT", Offset::Fixed(720.0)),
    ("ULAT", Offset::Fixed(480.0)),
    ("UTC", Offset::Fixed(0.0)),
    ("UYST", Offset::Fixed(-120.0)),
    ("UYT", Offset::Fixed(-180.0)),
    ("UZT", Offset::Fixed(300.0)),
    ("VET", Offset::Fixed(-210.0)),
    ("VLAST", Offset::Fixed(660.0)),
    ("VLAT", Offset::Fixed(660.0)),
    ("VUT", Offset::Fixed(660.0)),
    ("WAST", Offset::Fixed(120.0)),
    ("WAT", Offset::Fixed(60.0)),
    ("WEST", Offset::Fixed(60.0)),
    ("WESZ", Offset::Fixed(60.0)),
    ("WET", Offset::Fixed(0.0)),
    ("WEZ", Offset::Fixed(0.0)),
    ("WFT", Offset::Fixed(720.0)),
    ("WGST", Offset::Fixed(-120.0)),
    ("WGT", Offset::Fixed(-180.0)),
    ("WIB", Offset::Fixed(420.0)),
    ("WIT", Offset::Fixed(540.0)),
    ("WITA", Offset::Fixed(480.0)),
    ("WST", Offset::Fixed(780.0)),
    ("WT", Offset::Fixed(0.0)),
    ("YAKST", Offset::Fixed(600.0)),
    ("YAKT", Offset::Fixed(600.0)),
    ("YAPT", Offset::Fixed(600.0)),
    ("YEKST", Offset::Fixed(360.0)),
    ("YEKT", Offset::Fixed(360.0)),
];

const SUNDAY: f64 = 0.0;
const MARCH: f64 = 3.0;
const OCTOBER: f64 = 10.0;
const NOVEMBER: f64 = 11.0;

/// `getNthWeekdayOfMonth()`
fn nth_weekday_of_month(year: f64, month: f64, weekday: f64, n: usize, hour: f64, zone: &TimeZone) -> JsDate {
    let mut day_of_month = 0.0;
    let mut found = 0;
    // A week has the day once; the bound stops a year that is not one
    while found < n && day_of_month < 31.0 {
        day_of_month += 1.0;
        if JsDate::local_day(year, month - 1.0, day_of_month, zone).day() == weekday {
            found += 1;
        }
    }
    JsDate::local([year, month - 1.0, day_of_month, hour, 0.0, 0.0, 0.0], zone)
}

/// `getLastWeekdayOfMonth()`
fn last_weekday_of_month(year: f64, month: f64, weekday: f64, hour: f64, zone: &TimeZone) -> JsDate {
    let one_indexed = |day: f64| if day == 0.0 { 7.0 } else { day };
    let weekday = one_indexed(weekday);
    let mut date = JsDate::local([year, month, 1.0, 12.0, 0.0, 0.0, 0.0], zone);
    let first_weekday_next_month = one_indexed(date.day());
    let day_diff = if first_weekday_next_month <= weekday {
        7.0 + first_weekday_next_month - weekday
    } else {
        first_weekday_next_month - weekday
    };
    date.add_days(-day_diff);
    JsDate::local([year, month - 1.0, date.date(), hour, 0.0, 0.0, 0.0], zone)
}

/// `toTimezoneOffset()` of an abbreviation, at `date` for one that has a daylight saving time.
pub fn to_timezone_offset(abbreviation: &str, date: &JsDate) -> Option<f64> {
    let (_, offset) = TIMEZONE_ABBR_MAP.iter().find(|(name, _)| *name == abbreviation)?;
    let zone = date.zone();
    let year = date.full_year();
    let (standard, start, end) = match *offset {
        Offset::Fixed(minutes) => return Some(minutes),
        Offset::Europe { standard } => (
            standard,
            last_weekday_of_month(year, MARCH, SUNDAY, 2.0, zone),
            last_weekday_of_month(year, OCTOBER, SUNDAY, 3.0, zone),
        ),
        Offset::NorthAmerica { standard } => (
            standard,
            nth_weekday_of_month(year, MARCH, SUNDAY, 2, 2.0, zone),
            nth_weekday_of_month(year, NOVEMBER, SUNDAY, 1, 2.0, zone),
        ),
    };
    let during_dst = date.time() > start.time() && date.time() <= end.time();
    Some(if during_dst { standard + 60.0 } else { standard })
}
