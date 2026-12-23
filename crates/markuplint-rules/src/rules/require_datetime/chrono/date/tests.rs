//! The expected values are those of `Date` in Node.js with `TZ=America/New_York`.

use jiff::tz::TimeZone;

use super::{JsDate, TimeUnit, utc};

fn new_york() -> TimeZone {
    TimeZone::get("America/New_York").unwrap()
}

/// `new Date(year, month, date, hours, minutes)`
fn local(year: f64, month: f64, date: f64, hours: f64, minutes: f64) -> JsDate {
    JsDate::local([year, month, date, hours, minutes, 0.0, 0.0], &new_york())
}

/// The year, the month, the date, the day of the week, the hour, the minute and the offset
fn fields(date: &JsDate) -> [f64; 7] {
    [
        date.full_year(),
        date.month(),
        date.date(),
        date.day(),
        date.hours(),
        date.minutes(),
        date.utc_offset(),
    ]
}

#[test]
fn v6_chrono_date_001_a_time_that_the_zone_skips_is_read_with_the_offset_before() {
    let date = local(2023.0, 2.0, 12.0, 2.0, 30.0);
    assert_eq!(date.time(), 1_678_606_200_000.0);
    assert_eq!(fields(&date), [2023.0, 2.0, 12.0, 0.0, 3.0, 30.0, -240.0]);
}

#[test]
fn v6_chrono_date_002_a_time_that_the_zone_repeats_is_the_first_of_the_two() {
    let date = local(2023.0, 10.0, 5.0, 1.0, 30.0);
    assert_eq!(date.time(), 1_699_162_200_000.0);
    assert_eq!(fields(&date), [2023.0, 10.0, 5.0, 0.0, 1.0, 30.0, -240.0]);
}

#[test]
fn v6_chrono_date_003_a_day_more_keeps_the_hour_when_the_offset_changes() {
    let mut date = local(2023.0, 2.0, 11.0, 12.0, 0.0);
    date.add_days(1.0);
    assert_eq!(fields(&date), [2023.0, 2.0, 12.0, 0.0, 12.0, 0.0, -240.0]);
}

#[test]
fn v6_chrono_date_004_hours_are_added_to_the_local_time() {
    let mut date = local(2023.0, 2.0, 11.0, 2.0, 30.0);
    date.add_time(TimeUnit::Hour, 24.0);
    assert_eq!(date.time(), 1_678_606_200_000.0);
}

#[test]
fn v6_chrono_date_005_an_overflow_is_carried_over() {
    let mut date = local(2023.0, 0.0, 31.0, 0.0, 0.0);
    date.set_month(1.0);
    assert_eq!(fields(&date), [2023.0, 2.0, 3.0, 5.0, 0.0, 0.0, -300.0]);
    let date = JsDate::local_day(2024.0, 2.0, 0.0, &new_york());
    assert_eq!(fields(&date), [2024.0, 1.0, 29.0, 4.0, 0.0, 0.0, -300.0]);
}

#[test]
fn v6_chrono_date_006_only_the_constructor_reads_two_digits_as_a_year_of_the_20th_century() {
    let date = local(88.0, 0.0, 1.0, 0.0, 0.0);
    assert_eq!(fields(&date), [1988.0, 0.0, 1.0, 5.0, 0.0, 0.0, -300.0]);
    let mut date = local(2024.0, 1.0, 29.0, 0.0, 0.0);
    date.set_full_year(88.0);
    assert_eq!(fields(&date), [88.0, 1.0, 29.0, 0.0, 0.0, 0.0, -296.0]);
    assert_eq!(utc([88.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0]), -59_390_150_400_000.0);
}

#[test]
fn v6_chrono_date_007_a_leap_day_becomes_the_first_of_march_in_another_year() {
    let mut date = local(2024.0, 1.0, 29.0, 0.0, 0.0);
    date.set_full_year(2023.0);
    assert_eq!(fields(&date), [2023.0, 2.0, 1.0, 3.0, 0.0, 0.0, -300.0]);
}

#[test]
fn v6_chrono_date_008_a_date_that_is_not_one() {
    let mut date = local(f64::NAN, 0.0, 1.0, 0.0, 0.0);
    assert!(fields(&date).iter().all(|value| value.is_nan()));
    date.set_month(3.0);
    assert!(date.time().is_nan());
    // `setFullYear()` alone starts again from the epoch
    date.set_full_year(2023.0);
    assert_eq!(fields(&date), [2023.0, 0.0, 1.0, 0.0, 0.0, 0.0, -300.0]);
    assert!(local(275_761.0, 0.0, 1.0, 0.0, 0.0).time().is_nan());
}

#[test]
fn v6_chrono_date_009_years_out_of_the_range_of_jiff() {
    // The daylight saving time goes on
    let date = local(200_000.0, 6.0, 1.0, 12.0, 0.0);
    assert_eq!(date.time(), 6_249_238_963_200_000.0);
    assert_eq!(fields(&date), [200_000.0, 6.0, 1.0, 6.0, 12.0, 0.0, -240.0]);
    let date = local(200_000.0, 0.0, 1.0, 12.0, 0.0);
    assert_eq!(fields(&date), [200_000.0, 0.0, 1.0, 6.0, 12.0, 0.0, -300.0]);
}

#[test]
fn v6_chrono_date_010_an_offset_with_seconds() {
    let date = local(1800.0, 0.0, 1.0, 0.0, 0.0);
    assert_eq!(date.time(), -5_364_644_638_000.0);
    assert_eq!(fields(&date), [1800.0, 0.0, 1.0, 3.0, 0.0, 0.0, -296.0]);
    let date = local(-233.0, 7.0, 10.0, 12.0, 0.0);
    assert_eq!(date.time(), -69_500_790_238_000.0);
    assert_eq!(fields(&date), [-233.0, 7.0, 10.0, 1.0, 12.0, 0.0, -296.0]);
}
