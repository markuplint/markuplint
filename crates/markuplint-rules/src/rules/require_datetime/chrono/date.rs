//! The JavaScript `Date` that chrono-node calculates with: a time value, read and written in the local time of a zone.
//!
//! The setters carry an overflow over (`setDate(0)` is the last day of the month before) and go through the local time,
//! so that a day added across a change of the offset keeps the hour, as
//! [ECMAScript](https://tc39.es/ecma262/multipage/numbers-and-dates.html#sec-date-objects) defines them. A date that
//! cannot be calculated is `NaN`, and every value read from it is `NaN`.

use jiff::Timestamp;
use jiff::civil;
use jiff::tz::{AmbiguousOffset, TimeZone};

const MS_PER_SECOND: i64 = 1000;
const MS_PER_MINUTE: i64 = 60 * MS_PER_SECOND;
const MS_PER_HOUR: i64 = 60 * MS_PER_MINUTE;
const MS_PER_DAY: i64 = 24 * MS_PER_HOUR;

/// The time after which the Gregorian calendar repeats itself, days of the week included: 400 years.
const MS_PER_CYCLE: i64 = 146_097 * MS_PER_DAY;

/// The greatest time value of a `Date` (ECMAScript `TimeClip`).
const MAX_TIME: f64 = 8.64e15;

/// A JavaScript `Date` in a time zone.
#[derive(Clone, Debug)]
pub struct JsDate {
    /// The milliseconds since the epoch, an integer or `NaN`.
    time: f64,
    zone: TimeZone,
}

/// The fields of a date in local time.
struct Fields {
    year: i64,
    /// 0 is January.
    month: i64,
    date: i64,
    /// 0 is Sunday.
    day: i64,
    ms_of_day: i64,
}

/// The days from the epoch to the first day of the month (0 is January) of the proleptic Gregorian calendar.
fn days_from_civil(year: i64, month: i64) -> i64 {
    // The year starts in March, so that the leap day is its last day
    let year = if month < 2 { year - 1 } else { year };
    let era = year.div_euclid(400);
    let year_of_era = year.rem_euclid(400);
    let day_of_year = (153 * ((month + 10) % 12) + 2) / 5;
    let day_of_era = year_of_era * 365 + year_of_era / 4 - year_of_era / 100 + day_of_year;
    era * 146_097 + day_of_era - 719_468
}

/// The year, the month (0 is January) and the day of the month of a number of days from the epoch.
fn civil_from_days(days: i64) -> (i64, i64, i64) {
    let days = days + 719_468;
    let era = days.div_euclid(146_097);
    let day_of_era = days.rem_euclid(146_097);
    let year_of_era = (day_of_era - day_of_era / 1460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let shifted_month = (5 * day_of_year + 2) / 153;
    let date = day_of_year - (153 * shifted_month + 2) / 5 + 1;
    let month = (shifted_month + 2) % 12;
    let year = year_of_era + era * 400 + i64::from(month < 2);
    (year, month, date)
}

impl Fields {
    fn of(local: i64) -> Self {
        let days = local.div_euclid(MS_PER_DAY);
        let (year, month, date) = civil_from_days(days);
        Self {
            year,
            month,
            date,
            // The epoch is a Thursday
            day: (days + 4).rem_euclid(7),
            ms_of_day: local.rem_euclid(MS_PER_DAY),
        }
    }
}

/// ECMAScript `MakeDay`, as milliseconds. The limits are those of V8.
fn make_day(year: f64, month: f64, date: f64) -> Option<f64> {
    if !(year.abs() <= 1e6 && month.abs() <= 1e7 && date.is_finite()) {
        return None;
    }
    let (year, month) = (year.trunc() as i64, month.trunc() as i64);
    let days = days_from_civil(year + month.div_euclid(12), month.rem_euclid(12));
    Some((days as f64 + date.trunc() - 1.0) * MS_PER_DAY as f64)
}

/// ECMAScript `MakeTime`.
fn make_time(hours: f64, minutes: f64, seconds: f64, milliseconds: f64) -> f64 {
    hours.trunc() * MS_PER_HOUR as f64
        + minutes.trunc() * MS_PER_MINUTE as f64
        + seconds.trunc() * MS_PER_SECOND as f64
        + milliseconds.trunc()
}

/// ECMAScript `TimeClip`.
fn time_clip(time: f64) -> f64 {
    if time.abs() <= MAX_TIME { time.trunc() } else { f64::NAN }
}

/// ECMAScript `MakeFullYear`: a year of one or two digits is one of the 20th century.
fn make_full_year(year: f64) -> f64 {
    let truncated = year.trunc();
    if (0.0..=99.0).contains(&truncated) {
        1900.0 + truncated
    } else {
        truncated
    }
}

/// `Date.UTC()`, with a year of fewer than three digits read as it is (chrono-node writes the year again with
/// `setUTCFullYear()` for that).
pub fn utc(fields: [f64; 7]) -> f64 {
    let [year, month, date, hours, minutes, seconds, milliseconds] = fields;
    let time = make_day(make_full_year(year), month, date).map_or(f64::NAN, |day| {
        time_clip(day + make_time(hours, minutes, seconds, milliseconds))
    });
    set_year(time, year)
}

/// `setFullYear()` in the time of `time`. That of a date that is not one starts from the epoch.
fn set_year(time: f64, year: f64) -> f64 {
    let fields = Fields::of(if time.is_nan() { 0 } else { time as i64 });
    make_day(year, fields.month as f64, fields.date as f64)
        .map_or(f64::NAN, |day| time_clip(day + fields.ms_of_day as f64))
}

/// The time that has the offset of `time` and is within the range of `jiff`: the rules of a zone after its last change
/// repeat with the calendar, and before its first change the offset is constant.
fn in_range(time: i64) -> i64 {
    // 8000 years around 1970: `jiff` reads the years -9999 to 9999
    const LIMIT: i64 = 20 * MS_PER_CYCLE;
    if time > LIMIT {
        time - (time - LIMIT).div_euclid(MS_PER_CYCLE) * MS_PER_CYCLE - MS_PER_CYCLE
    } else if time < -LIMIT {
        time + (-LIMIT - time).div_euclid(MS_PER_CYCLE) * MS_PER_CYCLE + MS_PER_CYCLE
    } else {
        time
    }
}

impl JsDate {
    /// `new Date(time)`
    pub fn new(time: f64, zone: &TimeZone) -> Self {
        Self {
            time: time_clip(time),
            zone: zone.clone(),
        }
    }

    /// `new Date(year, month, date, hours, minutes, seconds, milliseconds)`; `month` 0 is January.
    pub fn local(fields: [f64; 7], zone: &TimeZone) -> Self {
        let [year, month, date, hours, minutes, seconds, milliseconds] = fields;
        let mut this = Self {
            time: f64::NAN,
            zone: zone.clone(),
        };
        if let Some(day) = make_day(make_full_year(year), month, date) {
            this.set_local(day + make_time(hours, minutes, seconds, milliseconds));
        }
        this
    }

    /// `new Date(year, month, date)`
    pub fn local_day(year: f64, month: f64, date: f64, zone: &TimeZone) -> Self {
        Self::local([year, month, date, 0.0, 0.0, 0.0, 0.0], zone)
    }

    pub fn zone(&self) -> &TimeZone {
        &self.zone
    }

    /// `getTime()`
    pub fn time(&self) -> f64 {
        self.time
    }

    /// `new Date(date.getTime() + milliseconds)`
    #[must_use]
    pub fn plus(&self, milliseconds: f64) -> Self {
        Self::new(self.time + milliseconds, &self.zone)
    }

    /// The offset of the zone at the time `utc`, in milliseconds.
    fn offset_at(&self, utc: i64) -> i64 {
        Timestamp::from_millisecond(in_range(utc)).map_or(0, |timestamp| {
            i64::from(self.zone.to_offset(timestamp).seconds()) * MS_PER_SECOND
        })
    }

    /// The time in the zone as if it were one in UTC (ECMAScript `LocalTime`).
    fn local_time(&self) -> Option<i64> {
        (!self.time.is_nan()).then(|| {
            let time = self.time as i64;
            time + self.offset_at(time)
        })
    }

    /// Writes a time in the zone (ECMAScript `UTC`). One that the zone skips or repeats is read with the offset before
    /// the change.
    fn set_local(&mut self, local: f64) {
        // A local time that is a day off the range of time values is not one in any zone
        if local.is_nan() || local.abs() > MAX_TIME + MS_PER_DAY as f64 {
            self.time = f64::NAN;
            return;
        }
        let local = local as i64;
        let fields = Fields::of(in_range(local));
        let offset = civil_date_time(&fields).map_or(0, |date_time| {
            let offset = match self.zone.to_ambiguous_timestamp(date_time).offset() {
                AmbiguousOffset::Unambiguous { offset } => offset,
                AmbiguousOffset::Gap { before, .. } | AmbiguousOffset::Fold { before, .. } => before,
            };
            i64::from(offset.seconds()) * MS_PER_SECOND
        });
        self.time = time_clip((local - offset) as f64);
    }

    fn field(&self, read: impl FnOnce(&Fields) -> i64) -> f64 {
        self.local_time()
            .map_or(f64::NAN, |local| read(&Fields::of(local)) as f64)
    }

    /// `getFullYear()`
    pub fn full_year(&self) -> f64 {
        self.field(|fields| fields.year)
    }

    /// `getMonth()`; 0 is January.
    pub fn month(&self) -> f64 {
        self.field(|fields| fields.month)
    }

    /// `getDate()`
    pub fn date(&self) -> f64 {
        self.field(|fields| fields.date)
    }

    /// `getDay()`; 0 is Sunday.
    pub fn day(&self) -> f64 {
        self.field(|fields| fields.day)
    }

    /// `getHours()`
    pub fn hours(&self) -> f64 {
        self.field(|fields| fields.ms_of_day / MS_PER_HOUR)
    }

    /// `getMinutes()`
    pub fn minutes(&self) -> f64 {
        self.field(|fields| fields.ms_of_day / MS_PER_MINUTE % 60)
    }

    /// `getSeconds()`
    pub fn seconds(&self) -> f64 {
        self.field(|fields| fields.ms_of_day / MS_PER_SECOND % 60)
    }

    /// `getMilliseconds()`
    pub fn milliseconds(&self) -> f64 {
        self.field(|fields| fields.ms_of_day % MS_PER_SECOND)
    }

    /// `-getTimezoneOffset()`: the minutes that the local time is ahead of UTC. V8 drops the seconds of an offset.
    pub fn utc_offset(&self) -> f64 {
        if self.time.is_nan() {
            return f64::NAN;
        }
        (self.offset_at(self.time as i64) / MS_PER_MINUTE) as f64
    }

    /// Writes the local time that `edit` makes of the fields, unless the date is not one.
    fn edit(&mut self, edit: impl FnOnce(&Fields) -> Option<f64>) {
        if let Some(local) = self.local_time() {
            self.set_local(edit(&Fields::of(local)).unwrap_or(f64::NAN));
        }
    }

    /// `setFullYear()`
    pub fn set_full_year(&mut self, year: f64) {
        self.set_local(set_year(self.local_time().map_or(f64::NAN, |local| local as f64), year));
    }

    /// `setMonth()`
    pub fn set_month(&mut self, month: f64) {
        self.edit(|f| Some(make_day(f.year as f64, month, f.date as f64)? + f.ms_of_day as f64));
    }

    /// `setDate()`
    pub fn set_date(&mut self, date: f64) {
        self.edit(|f| Some(make_day(f.year as f64, f.month as f64, date)? + f.ms_of_day as f64));
    }

    /// `setDate(getDate() + days)`
    pub fn add_days(&mut self, days: f64) {
        self.set_date(self.date() + days);
    }

    /// `setHours()`, `setMinutes()`, `setSeconds()` or `setMilliseconds()` with the present value of the field and
    /// `amount` more.
    pub fn add_time(&mut self, unit: TimeUnit, amount: f64) {
        let ms = match unit {
            TimeUnit::Hour => MS_PER_HOUR,
            TimeUnit::Minute => MS_PER_MINUTE,
            TimeUnit::Second => MS_PER_SECOND,
            TimeUnit::Millisecond => 1,
        };
        if let Some(local) = self.local_time() {
            self.set_local(local as f64 + amount.trunc() * ms as f64);
        }
    }
}

/// The unit of [`JsDate::add_time`].
#[derive(Clone, Copy, Debug)]
pub enum TimeUnit {
    Hour,
    Minute,
    Second,
    Millisecond,
}

fn civil_date_time(fields: &Fields) -> Option<civil::DateTime> {
    let part = |value: i64| i8::try_from(value).ok();
    civil::DateTime::new(
        i16::try_from(fields.year).ok()?,
        part(fields.month + 1)?,
        part(fields.date)?,
        part(fields.ms_of_day / MS_PER_HOUR)?,
        part(fields.ms_of_day / MS_PER_MINUTE % 60)?,
        part(fields.ms_of_day / MS_PER_SECOND % 60)?,
        0,
    )
    .ok()
}

#[cfg(test)]
mod tests;
