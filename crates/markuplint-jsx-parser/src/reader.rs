//! A thread that reads one source after another.

use std::{
    panic::{self, AssertUnwindSafe},
    sync::mpsc::{Receiver, Sender, channel},
    thread::{self, JoinHandle},
};

use crate::{parse::stack_for, syntax_error::SyntaxError, tree::SourceTree};

/// What is enough for a source of 64 KB, which most are smaller than. It is only reserved.
const STACK: usize = 512 * 1024 * 1024;

type Answer = thread::Result<Result<SourceTree, SyntaxError>>;

/// Reads sources on a stack that is large enough for each, as [`SourceTree::read`] does. The thread is kept: to make one
/// takes longer than to read a source of 1 KB.
///
/// Whoever has it drops it before the code of this crate is unloaded, because the thread runs that code. Node.js unloads an
/// addon when the worker that loaded it ends.
pub struct Reader {
    /// `None` when the system did not give a thread of that size.
    thread: Option<ReaderThread>,
}

struct ReaderThread {
    /// It is dropped before the thread is waited for, which ends the thread.
    sources: Option<Sender<String>>,
    answers: Receiver<Answer>,
    handle: Option<JoinHandle<()>>,
}

impl Default for Reader {
    fn default() -> Self {
        Self::new()
    }
}

impl Reader {
    #[must_use]
    pub fn new() -> Self {
        Self::with(SourceTree::read_here)
    }

    fn with(read: impl Fn(&str) -> Result<SourceTree, SyntaxError> + Send + 'static) -> Self {
        let (sources, inbox) = channel::<String>();
        let (outbox, answers) = channel::<Answer>();
        let handle = thread::Builder::new()
            .name("markuplint-jsx-parser".to_owned())
            .stack_size(STACK)
            .spawn(move || {
                for source in inbox {
                    let answer = panic::catch_unwind(AssertUnwindSafe(|| read(&source)));
                    if outbox.send(answer).is_err() {
                        return;
                    }
                }
            });
        Self {
            thread: handle.ok().map(|handle| ReaderThread {
                sources: Some(sources),
                answers,
                handle: Some(handle),
            }),
        }
    }

    /// Reads a source.
    ///
    /// # Errors
    ///
    /// When the source has a syntax error, the first one.
    pub fn read(&self, source: &str) -> Result<SourceTree, SyntaxError> {
        if stack_for(source) > STACK {
            return SourceTree::read(source);
        }
        match self.thread.as_ref().and_then(|thread| thread.read(source)) {
            Some(Ok(result)) => result,
            Some(Err(payload)) => panic::resume_unwind(payload),
            None => SourceTree::read(source),
        }
    }
}

impl ReaderThread {
    fn read(&self, source: &str) -> Option<Answer> {
        self.sources.as_ref()?.send(source.to_owned()).ok()?;
        self.answers.recv().ok()
    }
}

impl Drop for ReaderThread {
    fn drop(&mut self) {
        drop(self.sources.take());
        if let Some(handle) = self.handle.take() {
            // It does not panic: what a source makes panic is caught, and passed on
            let _ = handle.join();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parse::STACK_FOR_A_BYTE;

    #[test]
    fn it_reads_one_source_after_another() {
        let reader = Reader::new();
        assert_eq!(reader.read("<a/>").unwrap().nodes.len(), 1);
        assert_eq!(reader.read("<a>").unwrap_err().offset, 1);
        assert_eq!(reader.read("[<a/>, <b/>]").unwrap().nodes.len(), 2);
    }

    #[test]
    fn a_source_that_is_nested_as_deep_as_the_stack_is_for_is_read() {
        let reader = Reader::new();
        for (open, close) in [("[", "]"), ("(", ")"), ("<a>", "</a>")] {
            let depth = (STACK / STACK_FOR_A_BYTE - 1) / (open.len() + close.len());
            let source = format!("{}a{}", open.repeat(depth), close.repeat(depth));
            assert!(stack_for(&source) <= STACK);
            assert!(reader.read(&source).is_ok(), "{open}");
        }
    }

    #[test]
    fn a_panic_is_passed_on_and_the_next_source_is_read() {
        let reader = Reader::with(|source| {
            assert!(source != "panic", "a test");
            SourceTree::read_here(source)
        });
        assert!(panic::catch_unwind(AssertUnwindSafe(|| reader.read("panic"))).is_err());
        assert_eq!(reader.read("<a/>").unwrap().nodes.len(), 1);
    }

    #[test]
    fn a_source_that_is_too_large_for_its_stack_is_read() {
        let source = format!("{}<a/>", " ".repeat(STACK / STACK_FOR_A_BYTE));
        assert!(stack_for(&source) > STACK);
        assert_eq!(Reader::new().read(&source).unwrap().nodes.len(), 1);
    }

    #[test]
    fn without_a_thread_a_source_is_read_too() {
        assert_eq!(Reader { thread: None }.read("<a/>").unwrap().nodes.len(), 1);
    }
}
