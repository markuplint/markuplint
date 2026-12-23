//! chrono-node `calculation/duration.js`.

use super::super::date::{JsDate, TimeUnit};

/// A unit of a [`Duration`], from the greatest to the smallest.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Unit {
    Year,
    Quarter,
    Month,
    Week,
    Day,
    Hour,
    Minute,
    Second,
    Millisecond,
}

/// An amount of each unit that a text names (`2 weeks 3 days`). Whether a unit is named matters, not only its amount.
#[derive(Clone, Debug, Default)]
pub struct Duration([Option<f64>; 9]);

impl Duration {
    pub fn of(unit: Unit, amount: f64) -> Self {
        let mut this = Self::default();
        this.set(unit, amount);
        this
    }

    pub fn get(&self, unit: Unit) -> Option<f64> {
        self.0[unit as usize]
    }

    pub fn set(&mut self, unit: Unit, amount: f64) {
        self.0[unit as usize] = Some(amount);
    }

    pub fn is_empty(&self) -> bool {
        self.0.iter().all(Option::is_none)
    }

    fn add(&mut self, unit: Unit, amount: f64) {
        self.set(unit, self.get(unit).unwrap_or(0.0) + amount);
    }

    /// `reverseDuration()`
    #[must_use]
    pub fn reverse(self) -> Self {
        Self(self.0.map(|amount| amount.map(|amount| -amount)))
    }

    /// The whole part of the amount of a unit, when the duration names it, and the fraction that is left, when it is
    /// more than nothing.
    fn split(&self, unit: Unit) -> Option<(f64, Option<f64>)> {
        let amount = self.get(unit)?;
        let whole = amount.floor();
        let fraction = amount - whole;
        Some((whole, (fraction > 0.0).then_some(fraction)))
    }
}

/// `addDuration()`. A fraction of a unit goes to the next smaller unit, and is written into `duration` as there.
pub fn add_duration(reference: &JsDate, duration: &mut Duration) -> JsDate {
    let mut date = reference.clone();
    if let Some((whole, fraction)) = duration.split(Unit::Year) {
        date.set_full_year(date.full_year() + whole);
        if let Some(fraction) = fraction {
            duration.add(Unit::Month, fraction * 12.0);
        }
    }
    if let Some((whole, fraction)) = duration.split(Unit::Quarter) {
        date.set_month(date.month() + whole * 3.0);
        if let Some(fraction) = fraction {
            duration.add(Unit::Month, fraction * 3.0);
        }
    }
    if let Some((whole, fraction)) = duration.split(Unit::Month) {
        date.set_month(date.month() + whole);
        if let Some(fraction) = fraction {
            duration.add(Unit::Week, fraction * 4.0);
        }
    }
    if let Some((whole, fraction)) = duration.split(Unit::Week) {
        date.add_days(whole * 7.0);
        if let Some(fraction) = fraction {
            duration.add(Unit::Day, (fraction * 7.0).round());
        }
    }
    if let Some((whole, fraction)) = duration.split(Unit::Day) {
        date.add_days(whole);
        if let Some(fraction) = fraction {
            duration.add(Unit::Hour, (fraction * 24.0).round());
        }
    }
    if let Some((whole, fraction)) = duration.split(Unit::Hour) {
        date.add_time(TimeUnit::Hour, whole);
        if let Some(fraction) = fraction {
            duration.add(Unit::Minute, (fraction * 60.0).round());
        }
    }
    if let Some((whole, fraction)) = duration.split(Unit::Minute) {
        date.add_time(TimeUnit::Minute, whole);
        if let Some(fraction) = fraction {
            duration.add(Unit::Second, (fraction * 60.0).round());
        }
    }
    if let Some((whole, fraction)) = duration.split(Unit::Second) {
        date.add_time(TimeUnit::Second, whole);
        if let Some(fraction) = fraction {
            duration.add(Unit::Millisecond, (fraction * 1000.0).round());
        }
    }
    if let Some((whole, _)) = duration.split(Unit::Millisecond) {
        date.add_time(TimeUnit::Millisecond, whole);
    }
    date
}
