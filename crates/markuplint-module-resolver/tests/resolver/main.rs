//! The resolver, asked as its callers ask it. Most of the tests have a file system in the memory: one of Windows can be tested
//! on each system then, and what is asked of it can be counted.

mod config;
mod disk;
mod memory;
mod module;
mod package;
mod specs;
mod vite;
mod windows;
