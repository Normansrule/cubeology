//! Permutations on their own: the idea under every cube move, and under shuffles, check digits, sliding puzzles,
//! ciphers, and schedules.
//!
//! A permutation of n things is a rearrangement. Here it is written as `p[i]`, the position the thing at `i` moves
//! to. A cube move is a permutation of the 54 stickers ([`crate::facelets::sticker_perm`]); this module is the same
//! mathematics with nothing cube-specific in it, so the lessons can show it at work elsewhere, and every number they
//! quote is computed here and checked in `tests/permutations.rs`.

/// A rearrangement of `0..n`: the thing at position `i` moves to position `self.0[i]`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Perm(Vec<usize>);

impl Perm {
    pub fn identity(n: usize) -> Perm {
        Perm((0..n).collect())
    }

    /// None unless every position from 0 to n − 1 appears exactly once.
    pub fn new(p: Vec<usize>) -> Option<Perm> {
        let mut seen = vec![false; p.len()];
        for &x in &p {
            if x >= p.len() || seen[x] {
                return None;
            }
            seen[x] = true;
        }
        Some(Perm(p))
    }

    pub fn len(&self) -> usize {
        self.0.len()
    }
    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }
    pub fn as_slice(&self) -> &[usize] {
        &self.0
    }

    /// First `self`, then `b`.
    pub fn then(&self, b: &Perm) -> Perm {
        Perm(self.0.iter().map(|&i| b.0[i]).collect())
    }

    /// The rearrangement that puts everything back.
    pub fn inverse(&self) -> Perm {
        let mut out = vec![0; self.0.len()];
        for (i, &j) in self.0.iter().enumerate() {
            out[j] = i;
        }
        Perm(out)
    }

    /// `self` done `k` times.
    pub fn power(&self, k: u64) -> Perm {
        let mut out = Perm::identity(self.len());
        for _ in 0..k {
            out = out.then(self);
        }
        out
    }

    /// The items after the rearrangement.
    pub fn apply<T: Clone>(&self, items: &[T]) -> Vec<T> {
        let mut out = items.to_vec();
        for (i, &j) in self.0.iter().enumerate() {
            out[j] = items[i].clone();
        }
        out
    }

    /// The cycles that move something, each starting at its smallest position: `[0, 2, 5]` means 0 goes to 2, 2 goes
    /// to 5, and 5 goes back to 0.
    pub fn cycles(&self) -> Vec<Vec<usize>> {
        let mut seen = vec![false; self.0.len()];
        let mut out = Vec::new();
        for start in 0..self.0.len() {
            if seen[start] || self.0[start] == start {
                seen[start] = true;
                continue;
            }
            let mut c = Vec::new();
            let mut i = start;
            while !seen[i] {
                seen[i] = true;
                c.push(i);
                i = self.0[i];
            }
            out.push(c);
        }
        out
    }

    /// How many times it must be repeated to put everything back: the least common multiple of its cycle lengths.
    pub fn order(&self) -> u64 {
        self.cycles()
            .iter()
            .fold(1u64, |acc, c| lcm(acc, c.len() as u64))
    }

    /// Even when it can be made from an even number of swaps. A cycle of length k takes k − 1 swaps.
    pub fn is_even(&self) -> bool {
        self.cycles().iter().map(|c| c.len() - 1).sum::<usize>() % 2 == 0
    }
}

fn gcd(a: u64, b: u64) -> u64 {
    if b == 0 {
        a
    } else {
        gcd(b, a % b)
    }
}

fn lcm(a: u64, b: u64) -> u64 {
    a / gcd(a, b) * b
}

/// n!, the number of ways to arrange n things; None once it no longer fits in 128 bits.
pub fn factorial(n: u32) -> Option<u128> {
    (1..=n as u128).try_fold(1u128, |acc, k| acc.checked_mul(k))
}

/// The arrangements of n things in which nothing stays where it was (a gift exchange where no one draws their own
/// name): D(n) = (n − 1)(D(n − 1) + D(n − 2)), with D(0) = 1 and D(1) = 0.
pub fn derangements(n: u32) -> Option<u128> {
    let (mut a, mut b) = (1u128, 0u128); // D(0), D(1)
    if n == 0 {
        return Some(1);
    }
    for k in 2..=n as u128 {
        let next = (k - 1).checked_mul(a.checked_add(b)?)?;
        a = b;
        b = next;
    }
    Some(b)
}

/// A perfect riffle shuffle of an even deck, positions counted from the top: the deck is cut exactly in half and the
/// halves interleave one card at a time. An out-shuffle keeps the top card on top; an in-shuffle puts the bottom
/// half's first card on top.
pub fn riffle(cards: usize, out: bool) -> Perm {
    assert!(cards % 2 == 0, "a perfect riffle needs an even deck");
    let n = cards / 2;
    let p = (0..cards)
        .map(|i| match (i < n, out) {
            (true, true) => 2 * i,
            (false, true) => 2 * (i - n) + 1,
            (true, false) => 2 * i + 1,
            (false, false) => 2 * (i - n),
        })
        .collect();
    Perm(p)
}

/// Whether a 4 × 4 sliding puzzle can be slid back to 1 to 15 in order with the blank last. `tiles` lists the 16
/// squares row by row, 0 for the blank.
///
/// Every slide swaps the blank with a neighbor, so it flips the parity of the arrangement and moves the blank one
/// square. The position is solvable exactly when the parity of the arrangement (blank included) matches the parity of
/// the blank's distance from its home square, the bottom right.
pub fn fifteen_solvable(tiles: &[u8]) -> Result<bool, String> {
    if tiles.len() != 16 {
        return Err(format!(
            "a 4 × 4 puzzle has 16 squares, not {}",
            tiles.len()
        ));
    }
    // 16 would pass for the blank below (both belong at index 15), so it is refused here
    if let Some(&t) = tiles.iter().find(|&&t| t > 15) {
        return Err(format!("each square holds a number from 0 to 15, not {t}"));
    }
    // where each square's content belongs: tile t at index t − 1, the blank at 15
    let target: Vec<usize> = tiles
        .iter()
        .map(|&t| if t == 0 { 15 } else { t as usize - 1 })
        .collect();
    let p = Perm::new(target).ok_or("each of 0 to 15 must appear once")?;
    let blank = tiles.iter().position(|&t| t == 0).expect("checked above");
    let distance = (3 - blank / 4) + (3 - blank % 4);
    Ok(p.is_even() == (distance % 2 == 0))
}

fn digits(s: &str) -> Vec<char> {
    s.chars().filter(|c| !matches!(c, '-' | ' ')).collect()
}

/// ISBN-10: the ten digits, weighted 10 down to 1, sum to a multiple of 11 (the last may be X, worth 10). Because
/// 11 is prime and neighboring weights differ by 1, swapping any two different neighboring digits always breaks it.
pub fn isbn10_valid(isbn: &str) -> bool {
    let d = digits(isbn);
    if d.len() != 10 {
        return false;
    }
    let mut sum = 0u32;
    for (i, &c) in d.iter().enumerate() {
        let v = match (c, i) {
            ('X' | 'x', 9) => 10,
            (c, _) => match c.to_digit(10) {
                Some(v) => v,
                None => return false,
            },
        };
        sum += (10 - i as u32) * v;
    }
    sum % 11 == 0
}

/// The tenth character that makes nine digits a valid ISBN-10.
pub fn isbn10_check(first9: &[u8; 9]) -> char {
    let s: u32 = first9
        .iter()
        .enumerate()
        .map(|(i, &d)| (10 - i as u32) * d as u32)
        .sum();
    match (11 - s % 11) % 11 {
        10 => 'X',
        v => char::from_digit(v, 10).expect("a digit"),
    }
}

/// ISBN-13: digits weighted 1, 3, 1, 3, ... sum to a multiple of 10. A swap of neighbors whose digits differ by 5
/// changes the sum by 10 and slips through.
pub fn isbn13_valid(isbn: &str) -> bool {
    let d: Vec<u32> = match digits(isbn)
        .iter()
        .map(|c| c.to_digit(10))
        .collect::<Option<Vec<_>>>()
    {
        Some(d) if d.len() == 13 => d,
        _ => return false,
    };
    d.iter()
        .enumerate()
        .map(|(i, v)| if i % 2 == 0 { *v } else { 3 * v })
        .sum::<u32>()
        % 10
        == 0
}
