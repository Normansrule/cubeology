//! Reading and writing move sequences.
//!
//! Faces `U R F D L B`, slices `M E S`, rotations `x y z`, wide turns `u r f d l b` (or `Uw Rw ...`), each with an
//! optional count and prime: `R`, `R'`, `R2`, `R2'`, `R3`. Groups repeat: `(R U R' U')3`. A commutator `[A, B]`
//! means `A B A' B'`, and a conjugate `[A: B]` means `A B A'`. Spaces are optional; `’` counts as a prime.

use std::fmt;

use serde::{Deserialize, Serialize};

use crate::geometry::BASES;

pub type Base = char;

/// The most single turns a reading may come to. Repeats multiply, so a few characters could otherwise ask for more
/// turns than a computer can hold (`(((R U)999)999)999` is about two billion); the limit is checked as groups expand,
/// before anything that large is built.
pub const MAX_TURNS: usize = 10_000;
/// How deeply groups and brackets may nest, so that reading never runs out of stack.
pub const MAX_DEPTH: usize = 64;

/// One turn: a base and how many quarter turns clockwise (1, 2, or 3; 3 is written with a prime).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Move {
    pub base: Base,
    pub turns: u8,
}

impl Move {
    pub fn new(base: Base, turns: u8) -> Move {
        Move {
            base,
            turns: turns % 4,
        }
    }
    pub fn inverse(self) -> Move {
        Move::new(self.base, 4 - self.turns)
    }
    /// True for the six outer face turns, the moves a solver uses.
    pub fn is_face_turn(self) -> bool {
        "URFDLB".contains(self.base)
    }
}

impl fmt::Display for Move {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let suffix = match self.turns {
            2 => "2",
            3 => "'",
            _ => "",
        };
        write!(f, "{}{}", self.base, suffix)
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ParseError {
    /// Character position where reading stopped.
    pub at: usize,
    pub message: String,
}

impl fmt::Display for ParseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "at character {}: {}", self.at + 1, self.message)
    }
}

impl std::error::Error for ParseError {}

struct P {
    c: Vec<char>,
    i: usize,
    depth: usize,
}

impl P {
    fn err<T>(&self, m: &str) -> Result<T, ParseError> {
        Err(ParseError {
            at: self.i,
            message: m.to_string(),
        })
    }
    fn too_long<T>(&self) -> Result<T, ParseError> {
        self.err(&format!("that comes to more than {MAX_TURNS} turns"))
    }
    fn skip(&mut self) {
        while self.i < self.c.len() && self.c[self.i].is_whitespace() {
            self.i += 1;
        }
    }
    fn peek(&mut self) -> Option<char> {
        self.skip();
        self.c.get(self.i).copied()
    }
    /// An optional count, then an optional prime, for what came before.
    fn suffix(&mut self) -> Result<(u32, bool), ParseError> {
        let mut n: u32 = 0;
        let mut any = false;
        while let Some(d) = self.c.get(self.i).and_then(|c| c.to_digit(10)) {
            n = n.saturating_mul(10).saturating_add(d);
            any = true;
            self.i += 1;
            if n > 1000 {
                return self.err("that count is too large");
            }
        }
        let n = if any { n } else { 1 };
        let prime = matches!(self.c.get(self.i), Some('\'') | Some('’'));
        if prime {
            self.i += 1;
        }
        Ok((n, prime))
    }
    fn seq(&mut self, stop: &[char]) -> Result<Vec<Move>, ParseError> {
        let mut out = Vec::new();
        while let Some(ch) = self.peek() {
            if stop.contains(&ch) {
                break;
            }
            out.extend(self.item()?);
            if out.len() > MAX_TURNS {
                return self.too_long();
            }
        }
        Ok(out)
    }
    fn item(&mut self) -> Result<Vec<Move>, ParseError> {
        let ch = self.peek().expect("peeked");
        if matches!(ch, '(' | '[') && self.depth >= MAX_DEPTH {
            return self.err("groups and brackets are nested too deeply");
        }
        let group: Vec<Move> = match ch {
            '(' => {
                self.i += 1;
                self.depth += 1;
                let g = self.seq(&[')'])?;
                self.depth -= 1;
                if self.peek() != Some(')') {
                    return self.err("a group opened with ( is never closed");
                }
                self.i += 1;
                g
            }
            '[' => {
                self.i += 1;
                self.depth += 1;
                let a = self.seq(&[',', ':', ']'])?;
                let kind = self.peek();
                if kind != Some(',') && kind != Some(':') {
                    return self.err("a bracket needs a comma (commutator) or a colon (conjugate)");
                }
                self.i += 1;
                let b = self.seq(&[']'])?;
                self.depth -= 1;
                if self.peek() != Some(']') {
                    return self.err("a bracket opened with [ is never closed");
                }
                self.i += 1;
                let mut g = a.clone();
                g.extend(b.iter().copied());
                g.extend(inverse(&a));
                if kind == Some(',') {
                    g.extend(inverse(&b));
                }
                g
            }
            c if BASES.contains(c) => {
                self.i += 1;
                let mut base = c;
                if "URFDLB".contains(c) && self.c.get(self.i) == Some(&'w') {
                    self.i += 1;
                    base = c.to_ascii_lowercase();
                }
                let (n, prime) = self.suffix()?;
                let mult = if prime { 3 } else { 1 };
                let t = ((n % 4) * mult % 4) as u8;
                return Ok(if t == 0 {
                    Vec::new()
                } else {
                    vec![Move::new(base, t)]
                });
            }
            _ => return self.err(&format!("{ch:?} is not a move")),
        };
        let (times, prime) = self.suffix()?;
        let unit = if prime { inverse(&group) } else { group };
        if unit.len().saturating_mul(times as usize) > MAX_TURNS {
            return self.too_long();
        }
        let mut out = Vec::with_capacity(unit.len() * times as usize);
        for _ in 0..times {
            out.extend(unit.iter().copied());
        }
        Ok(out)
    }
}

/// Reads a sequence into single turns, groups and brackets expanded.
pub fn parse(s: &str) -> Result<Vec<Move>, ParseError> {
    let mut p = P {
        c: s.chars().collect(),
        i: 0,
        depth: 0,
    };
    let out = p.seq(&[])?;
    Ok(out)
}

pub fn inverse(moves: &[Move]) -> Vec<Move> {
    moves.iter().rev().map(|m| m.inverse()).collect()
}

/// Writes moves with single spaces: `R U R' U'`.
pub fn format(moves: &[Move]) -> String {
    moves
        .iter()
        .map(|m| m.to_string())
        .collect::<Vec<_>>()
        .join(" ")
}

/// Merges neighbors on the same base (`R R` is `R2`, `R R'` is nothing) until nothing more merges.
pub fn simplify(moves: &[Move]) -> Vec<Move> {
    let mut out: Vec<Move> = Vec::new();
    for &m in moves {
        match out.last_mut() {
            Some(last) if last.base == m.base => {
                let t = (last.turns + m.turns) % 4;
                if t == 0 {
                    out.pop();
                } else {
                    last.turns = t;
                }
            }
            _ => out.push(m),
        }
    }
    out
}

/// Counts turns the way cubers do: each face, slice, or wide turn counts once, whole-cube rotations not at all
/// (the half-turn metric, HTM, when every turn is a face turn).
pub fn length(moves: &[Move]) -> usize {
    moves.iter().filter(|m| !"xyz".contains(m.base)).count()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn f(s: &str) -> String {
        format(&parse(s).unwrap())
    }

    #[test]
    fn reads_the_common_forms() {
        assert_eq!(f("R U R' U'"), "R U R' U'");
        assert_eq!(f("RUR'U'"), "R U R' U'");
        assert_eq!(f("R2' U3 F4 L’"), "R2 U' L'");
        assert_eq!(f("Rw r' M2 x y' z2"), "r r' M2 x y' z2");
        assert_eq!(f("(R U)2"), "R U R U");
        assert_eq!(f("(R U)'"), "U' R'");
        assert_eq!(f("(R U)2'"), "U' R' U' R'");
        assert_eq!(f("[R, U]"), "R U R' U'");
        assert_eq!(f("[F: [R, U]]"), "F R U R' U' F'");
        assert_eq!(f("[R U R', D]"), "R U R' D R U' R' D'");
    }

    #[test]
    fn says_where_it_stopped() {
        assert_eq!(parse("R U Q").unwrap_err().at, 4);
        assert!(parse("(R U").is_err());
        assert!(parse("[R U]").is_err());
        assert!(parse("R99999").is_err());
    }

    #[test]
    fn refuses_more_turns_or_nesting_than_it_can_hold() {
        // a few characters that would otherwise expand to about two billion turns, or nest past any stack
        assert!(parse("(((R U)999)999)999").is_err());
        assert!(parse(&"(".repeat(100_000)).is_err());
        assert!(parse(&"[R, ".repeat(100_000)).is_err());
        assert_eq!(parse(&"R ".repeat(MAX_TURNS)).unwrap().len(), MAX_TURNS);
        assert!(parse(&"R ".repeat(MAX_TURNS + 1)).is_err());
        assert_eq!(parse("(R U)1000").unwrap().len(), 2000);
        assert_eq!(
            parse(&format!(
                "{}R{}",
                "(".repeat(MAX_DEPTH),
                ")".repeat(MAX_DEPTH)
            ))
            .unwrap()
            .len(),
            1
        );
        assert!(parse(&format!(
            "{}R{}",
            "(".repeat(MAX_DEPTH + 1),
            ")".repeat(MAX_DEPTH + 1)
        ))
        .is_err());
    }

    #[test]
    fn simplifies_neighbors() {
        // R R is R2; U U' cancels; then R2 R2 cancels too
        assert_eq!(format(&simplify(&parse("R R U U' R2 F").unwrap())), "F");
        assert_eq!(format(&simplify(&parse("R U U' R").unwrap())), "R2");
        assert_eq!(format(&simplify(&parse("R' R' R'").unwrap())), "R");
        assert_eq!(format(&simplify(&parse("R R'").unwrap())), "");
    }
}
