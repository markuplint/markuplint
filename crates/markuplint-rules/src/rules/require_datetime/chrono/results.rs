//! chrono-node `results.js`: what a parser finds, and the date that it is relative to.

use jiff::Timestamp;
use jiff::tz::TimeZone;

use super::calculation::duration::{Duration, Unit, add_duration};
use super::calculation::{assign_similar_date, assign_similar_time, imply_similar_time};
use super::date::{JsDate, utc};

/// `Meridiem.AM`
pub const AM: f64 = 0.0;
/// `Meridiem.PM`
pub const PM: f64 = 1.0;

/// A component of a date. The values are those of chrono-node: a month is 1 to 12, a weekday 0 (Sunday) to 6, a
/// meridiem 0 or 1, and an offset is in minutes.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Component {
    Year,
    Month,
    Day,
    Weekday,
    Hour,
    Minute,
    Second,
    Millisecond,
    Meridiem,
    TimezoneOffset,
}

impl Component {
    pub const ALL: [Self; 10] = [
        Self::Year,
        Self::Month,
        Self::Day,
        Self::Weekday,
        Self::Hour,
        Self::Minute,
        Self::Second,
        Self::Millisecond,
        Self::Meridiem,
        Self::TimezoneOffset,
    ];
}

/// chrono-node `ReferenceWithTimezone`, without a time zone of its own: the time that a relative date (`tomorrow`)
/// starts from, in the local time zone.
#[derive(Clone, Debug)]
pub struct Reference {
    pub instant: JsDate,
}

impl Reference {
    /// The present time in the time zone of the system, which chrono-node has when the caller gives none.
    pub fn now() -> Self {
        let now = Timestamp::now().as_millisecond();
        Self::at(now as f64, &TimeZone::system())
    }

    /// The time in milliseconds of the epoch, in a time zone.
    pub fn at(time: f64, zone: &TimeZone) -> Self {
        Self {
            instant: JsDate::new(time, zone),
        }
    }

    /// `getDateWithAdjustedTimezone()`
    pub fn date(&self) -> JsDate {
        self.instant.clone()
    }

    /// `getTimezoneOffset()`
    fn timezone_offset(&self) -> f64 {
        self.instant.utc_offset()
    }
}

/// The tags of chrono-node that a refiner reads. The other ones only name the parser that found a result.
#[derive(Clone, Copy, Debug, Default)]
struct Tags {
    /// A tag that starts with `casualReference/`
    casual_reference: bool,
    /// `result/relativeDate`
    relative_date: bool,
}

#[derive(Clone, Copy, Debug)]
enum Value {
    /// `knownValues`: the text says it.
    Known(f64),
    /// `impliedValues`: a guess.
    Implied(f64),
}

/// chrono-node `ParsingComponents`: the components of a date, each known from the text or implied.
///
/// It has no `Clone`: chrono-node's `clone()` drops the tags, see [`Self::clone_values`].
#[derive(Debug)]
pub struct ParsingComponents {
    values: [Option<Value>; Component::ALL.len()],
    reference: Reference,
    tags: Tags,
}

impl ParsingComponents {
    /// `new ParsingComponents(reference)`: noon of the day of the reference, all of it implied.
    pub fn new(reference: &Reference) -> Self {
        let mut this = Self {
            values: [None; Component::ALL.len()],
            reference: reference.clone(),
            tags: Tags::default(),
        };
        let date = reference.date();
        this.imply(Component::Day, date.date());
        this.imply(Component::Month, date.month() + 1.0);
        this.imply(Component::Year, date.full_year());
        this.imply(Component::Hour, 12.0);
        this.imply(Component::Minute, 0.0);
        this.imply(Component::Second, 0.0);
        this.imply(Component::Millisecond, 0.0);
        this
    }

    /// `ParsingComponents.createRelativeFromReference()`. The units that the duration has decide which components are
    /// known, and [`add_duration`] adds the smaller units that a fraction needs.
    pub fn relative(reference: &Reference, mut duration: Duration) -> Self {
        let date = add_duration(&reference.date(), &mut duration);
        let mut this = Self::new(reference);
        this.tags.relative_date = true;
        let has = |unit| duration.get(unit).is_some();
        if has(Unit::Hour) || has(Unit::Minute) || has(Unit::Second) || has(Unit::Millisecond) {
            assign_similar_time(&mut this, &date);
            assign_similar_date(&mut this, &date);
            this.assign(Component::TimezoneOffset, reference.timezone_offset());
            return this;
        }
        imply_similar_time(&mut this, &date);
        this.imply(Component::TimezoneOffset, reference.timezone_offset());
        if has(Unit::Day) || has(Unit::Week) {
            assign_similar_date(&mut this, &date);
            if has(Unit::Day) {
                this.assign(Component::Weekday, date.day());
            } else {
                this.imply(Component::Weekday, date.day());
            }
            return this;
        }
        this.imply(Component::Day, date.date());
        if has(Unit::Month) {
            this.assign(Component::Month, date.month() + 1.0);
            this.assign(Component::Year, date.full_year());
        } else {
            this.imply(Component::Month, date.month() + 1.0);
            if has(Unit::Year) {
                this.assign(Component::Year, date.full_year());
            } else {
                this.imply(Component::Year, date.full_year());
            }
        }
        this
    }

    fn slot(&mut self, component: Component) -> &mut Option<Value> {
        &mut self.values[component as usize]
    }

    pub fn get(&self, component: Component) -> Option<f64> {
        self.values[component as usize].map(|value| match value {
            Value::Known(value) | Value::Implied(value) => value,
        })
    }

    /// The value of a component as JS calculates with it: one that is missing is 0.
    pub fn number(&self, component: Component) -> f64 {
        self.get(component).unwrap_or(0.0)
    }

    pub fn is_certain(&self, component: Component) -> bool {
        matches!(self.values[component as usize], Some(Value::Known(_)))
    }

    pub fn imply(&mut self, component: Component, value: f64) {
        if !self.is_certain(component) {
            *self.slot(component) = Some(Value::Implied(value));
        }
    }

    pub fn assign(&mut self, component: Component, value: f64) {
        *self.slot(component) = Some(Value::Known(value));
    }

    pub fn delete(&mut self, component: Component) {
        *self.slot(component) = None;
    }

    /// `assign()` on components that are returned as they are made.
    #[must_use]
    pub fn with(mut self, component: Component, value: f64) -> Self {
        self.assign(component, value);
        self
    }

    /// `addDurationAsImplied()`, with a number of days, which is the only duration that it is called with.
    pub fn add_days_as_implied(&mut self, days: f64) {
        let date = add_duration(&self.local_date(), &mut Duration::of(Unit::Day, days));
        for component in [Component::Day, Component::Weekday, Component::Month, Component::Year] {
            self.delete(component);
        }
        self.imply(Component::Day, date.date());
        self.imply(Component::Weekday, date.day());
        self.imply(Component::Month, date.month() + 1.0);
        self.imply(Component::Year, date.full_year());
    }

    /// `clone()`, which does not copy the tags.
    #[must_use]
    pub fn clone_values(&self) -> Self {
        Self {
            values: self.values,
            reference: self.reference.clone(),
            tags: Tags::default(),
        }
    }

    pub fn is_only_date(&self) -> bool {
        !self.is_certain(Component::Hour) && !self.is_certain(Component::Minute) && !self.is_certain(Component::Second)
    }

    pub fn is_only_time(&self) -> bool {
        !self.is_certain(Component::Weekday)
            && !self.is_certain(Component::Day)
            && !self.is_certain(Component::Month)
            && !self.is_certain(Component::Year)
    }

    pub fn is_only_weekday(&self) -> bool {
        self.is_certain(Component::Weekday) && !self.is_certain(Component::Day) && !self.is_certain(Component::Month)
    }

    pub fn is_date_with_unknown_year(&self) -> bool {
        self.is_certain(Component::Month) && !self.is_certain(Component::Year)
    }

    /// The arguments of `Date.UTC()` and `new Date()`.
    fn date_fields(&self) -> [f64; 7] {
        [
            self.number(Component::Year),
            self.number(Component::Month) - 1.0,
            self.number(Component::Day),
            self.number(Component::Hour),
            self.number(Component::Minute),
            self.number(Component::Second),
            self.number(Component::Millisecond),
        ]
    }

    /// `isValidDate()`: no component is carried over into the next one.
    pub fn is_valid_date(&self) -> bool {
        let date = JsDate::new(utc(self.date_fields()), &jiff::tz::TimeZone::UTC);
        let has = |component, value: f64| self.get(component) == Some(value);
        has(Component::Year, date.full_year())
            && has(Component::Month, date.month() + 1.0)
            && has(Component::Day, date.date())
            && has(Component::Hour, date.hours())
            && has(Component::Minute, date.minutes())
    }

    /// `date()`
    pub fn date(&self) -> JsDate {
        match self.get(Component::TimezoneOffset) {
            None => self.local_date(),
            Some(offset) => JsDate::new(
                utc(self.date_fields()) - offset * 60_000.0,
                self.reference.instant.zone(),
            ),
        }
    }

    /// `dateWithoutTimezoneAdjustment()`
    fn local_date(&self) -> JsDate {
        let mut date = JsDate::local(self.date_fields(), self.reference.instant.zone());
        date.set_full_year(self.number(Component::Year));
        date
    }

    /// `addTag()` of a tag that starts with `casualReference/`.
    #[must_use]
    pub fn into_casual_reference(mut self) -> Self {
        self.tags.casual_reference = true;
        self
    }

    pub fn is_casual_reference(&self) -> bool {
        self.tags.casual_reference
    }

    /// Whether the components have the tag `result/relativeDate`.
    pub fn is_relative_date(&self) -> bool {
        self.tags.relative_date
    }

    /// `addTags(other.tags())`
    pub fn add_tags_of(&mut self, other: &Self) {
        self.tags.casual_reference |= other.tags.casual_reference;
        self.tags.relative_date |= other.tags.relative_date;
    }
}

/// chrono-node `ParsingResult`: a date, or a range of dates, and the text that it was read from.
#[derive(Debug)]
pub struct ParsingResult {
    /// The byte offset of the text.
    pub index: usize,
    pub text: String,
    pub start: ParsingComponents,
    /// The end of a range
    pub end: Option<ParsingComponents>,
}

impl ParsingResult {
    /// The byte offset after the text (`index + text.length`).
    pub fn text_end(&self) -> usize {
        self.index + self.text.len()
    }

    /// `clone()`, which does not copy the tags.
    #[must_use]
    pub fn clone_values(&self) -> Self {
        Self {
            index: self.index,
            text: self.text.clone(),
            start: self.start.clone_values(),
            end: self.end.as_ref().map(ParsingComponents::clone_values),
        }
    }
}
