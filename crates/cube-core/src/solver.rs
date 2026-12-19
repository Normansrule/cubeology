//! Kociemba's two-phase algorithm: a short solution to any position, usually 20 face turns or fewer.
//!
//! Phase 1 brings the cube into the subgroup G1 = <U, D, R2, L2, F2, B2>, where every corner and edge is oriented
//! and the four middle-layer edges are in the middle layer. Phase 2 solves the cube using only the moves of G1.
//! Each phase is an iterative-deepening search guided by tables of exact distances in smaller coordinates, built
//! once (about a second) and kept. After the first solution, the search keeps trying longer phase-1 paths for a
//! shorter total, up to a limit, and returns the shortest it found.

use std::collections::VecDeque;
use std::sync::OnceLock;

use crate::cubie::CubieCube;
use crate::notation::Move;
use crate::solvable::{analyze, Verdict};

const FACES: [char; 6] = ['U', 'R', 'F', 'D', 'L', 'B'];
/// The ten moves of phase 2, as indices into the 18 face turns (U U2 U' D D2 D' R2 F2 L2 B2).
const P2: [usize; 10] = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];
const SLICE_SOLVED: usize = 494;

fn move_of(m: usize) -> Move {
    Move::new(FACES[m / 3], (m % 3 + 1) as u8)
}
fn opposite(f: usize) -> usize {
    (f + 3) % 6
}
/// Two faces in a row: never the same face twice, and opposite faces only in one order.
fn allowed(face: usize, last: Option<usize>) -> bool {
    match last {
        None => true,
        Some(l) => face != l && !(face == opposite(l) && face < l),
    }
}

fn binom(n: usize, k: usize) -> usize {
    if k > n {
        return 0;
    }
    let mut r = 1usize;
    for i in 0..k {
        r = r * (n - i) / (i + 1);
    }
    r
}

pub fn twist(c: &CubieCube) -> usize {
    (0..7).fold(0, |a, i| a * 3 + c.co[i] as usize)
}
pub fn flip(c: &CubieCube) -> usize {
    (0..11).fold(0, |a, i| a * 2 + c.eo[i] as usize)
}
/// Which four positions hold the middle-layer edges, as a combination rank (494 when they are home).
pub fn slice(c: &CubieCube) -> usize {
    let mut k = 0;
    let mut r = 0;
    for (i, &e) in c.ep.iter().enumerate() {
        if e >= 8 {
            k += 1;
            r += binom(i, k);
        }
    }
    r
}
fn perm_rank(a: &[u8]) -> usize {
    let n = a.len();
    let mut r = 0;
    for i in 0..n {
        let smaller = a[i + 1..].iter().filter(|&&x| x < a[i]).count();
        r = r * (n - i) + smaller;
    }
    r
}
fn perm_unrank(mut r: usize, n: usize) -> Vec<u8> {
    let mut digits = vec![0usize; n];
    for i in (0..n).rev() {
        digits[i] = r % (n - i);
        r /= n - i;
    }
    let mut pool: Vec<u8> = (0..n as u8).collect();
    digits.iter().map(|&d| pool.remove(d)).collect()
}
pub fn corner_perm(c: &CubieCube) -> usize {
    perm_rank(&c.cp)
}
pub fn edge8_perm(c: &CubieCube) -> usize {
    perm_rank(&c.ep[..8])
}
pub fn slice_perm(c: &CubieCube) -> usize {
    let s: Vec<u8> = c.ep[8..].iter().map(|&e| e.wrapping_sub(8)).collect();
    perm_rank(&s)
}

pub fn with_twist(t: usize) -> CubieCube {
    let mut c = CubieCube::SOLVED;
    let (mut t, mut s) = (t, 0u32);
    for i in (0..7).rev() {
        c.co[i] = (t % 3) as u8;
        s += c.co[i] as u32;
        t /= 3;
    }
    c.co[7] = ((3 - s % 3) % 3) as u8;
    c
}
pub fn with_flip(f: usize) -> CubieCube {
    let mut c = CubieCube::SOLVED;
    let (mut f, mut s) = (f, 0u32);
    for i in (0..11).rev() {
        c.eo[i] = (f % 2) as u8;
        s += c.eo[i] as u32;
        f /= 2;
    }
    c.eo[11] = (s % 2) as u8;
    c
}
pub fn with_slice(mut r: usize) -> CubieCube {
    let mut pos = [0usize; 4];
    for k in (1..=4).rev() {
        let mut p = k - 1;
        while binom(p + 1, k) <= r {
            p += 1;
        }
        pos[k - 1] = p;
        r -= binom(p, k);
    }
    let mut c = CubieCube::SOLVED;
    let (mut next_slice, mut next_other) = (8u8, 0u8);
    for (i, e) in c.ep.iter_mut().enumerate() {
        if pos.contains(&i) {
            *e = next_slice;
            next_slice += 1;
        } else {
            *e = next_other;
            next_other += 1;
        }
    }
    c
}
pub fn with_corner_perm(r: usize) -> CubieCube {
    let mut c = CubieCube::SOLVED;
    c.cp.copy_from_slice(&perm_unrank(r, 8));
    c
}
pub fn with_edge8_perm(r: usize) -> CubieCube {
    let mut c = CubieCube::SOLVED;
    c.ep[..8].copy_from_slice(&perm_unrank(r, 8));
    c
}
pub fn with_slice_perm(r: usize) -> CubieCube {
    let mut c = CubieCube::SOLVED;
    for (i, v) in perm_unrank(r, 4).into_iter().enumerate() {
        c.ep[8 + i] = v + 8;
    }
    c
}

struct Tables {
    twist_m: Vec<[u16; 18]>,
    flip_m: Vec<[u16; 18]>,
    slice_m: Vec<[u16; 18]>,
    cperm_m: Vec<[u16; 10]>,
    eperm_m: Vec<[u16; 10]>,
    sperm_m: Vec<[u8; 10]>,
    /// Exact phase-1 distances in (twist, slice) and (flip, slice); phase-2 in (corners, slice) and (edges, slice).
    p1_twist: Vec<u8>,
    p1_flip: Vec<u8>,
    p2_corner: Vec<u8>,
    p2_edge: Vec<u8>,
}

fn table<const K: usize>(
    n: usize,
    set: fn(usize) -> CubieCube,
    get: fn(&CubieCube) -> usize,
    moves: &[CubieCube],
) -> Vec<[u16; K]> {
    (0..n)
        .map(|x| {
            let c = set(x);
            std::array::from_fn(|k| get(&c.then(&moves[k])) as u16)
        })
        .collect()
}

/// Breadth-first distances on a product of two coordinates from (a0, b0).
fn bfs(
    na: usize,
    nb: usize,
    a0: usize,
    b0: usize,
    nm: usize,
    step: &dyn Fn(usize, usize, usize) -> (usize, usize),
) -> Vec<u8> {
    let mut d = vec![u8::MAX; na * nb];
    let mut q = VecDeque::new();
    d[a0 * nb + b0] = 0;
    q.push_back((a0, b0));
    while let Some((a, b)) = q.pop_front() {
        let here = d[a * nb + b];
        for m in 0..nm {
            let (x, y) = step(a, b, m);
            if d[x * nb + y] == u8::MAX {
                d[x * nb + y] = here + 1;
                q.push_back((x, y));
            }
        }
    }
    d
}

fn tables() -> &'static Tables {
    static T: OnceLock<Tables> = OnceLock::new();
    T.get_or_init(|| {
        let all: Vec<CubieCube> = (0..18)
            .map(|m| CubieCube::of_move(move_of(m)).expect("a face turn"))
            .collect();
        let p2: Vec<CubieCube> = P2.iter().map(|&m| all[m]).collect();
        let twist_m = table::<18>(2187, with_twist, twist, &all);
        let flip_m = table::<18>(2048, with_flip, flip, &all);
        let slice_m = table::<18>(495, with_slice, slice, &all);
        let cperm_m = table::<10>(40320, with_corner_perm, corner_perm, &p2);
        let eperm_m = table::<10>(40320, with_edge8_perm, edge8_perm, &p2);
        let sperm_m: Vec<[u8; 10]> = table::<10>(24, with_slice_perm, slice_perm, &p2)
            .into_iter()
            .map(|r| r.map(|x| x as u8))
            .collect();
        let p1_twist = bfs(2187, 495, 0, SLICE_SOLVED, 18, &|a, b, m| {
            (twist_m[a][m] as usize, slice_m[b][m] as usize)
        });
        let p1_flip = bfs(2048, 495, 0, SLICE_SOLVED, 18, &|a, b, m| {
            (flip_m[a][m] as usize, slice_m[b][m] as usize)
        });
        let p2_corner = bfs(40320, 24, 0, 0, 10, &|a, b, m| {
            (cperm_m[a][m] as usize, sperm_m[b][m] as usize)
        });
        let p2_edge = bfs(40320, 24, 0, 0, 10, &|a, b, m| {
            (eperm_m[a][m] as usize, sperm_m[b][m] as usize)
        });
        Tables {
            twist_m,
            flip_m,
            slice_m,
            cperm_m,
            eperm_m,
            sperm_m,
            p1_twist,
            p1_flip,
            p2_corner,
            p2_edge,
        }
    })
}

/// Builds the tables now (they are otherwise built on the first solve).
pub fn warm_up() {
    tables();
}

#[derive(Clone, Copy, Debug)]
pub struct Options {
    /// Stop as soon as a solution this short is found.
    pub target: usize,
    /// How many phase-1 paths to try after the first solution before settling for the shortest so far.
    pub tries: usize,
}

impl Default for Options {
    fn default() -> Self {
        Options {
            target: 20,
            tries: 400,
        }
    }
}

struct Search<'a> {
    t: &'a Tables,
    start: CubieCube,
    opts: Options,
    best: Option<Vec<usize>>,
    best_len: usize,
    tried: usize,
    p1: Vec<usize>,
    p2: Vec<usize>,
}

impl Search<'_> {
    fn done(&self) -> bool {
        self.best_len <= self.opts.target || (self.best.is_some() && self.tried >= self.opts.tries)
    }

    fn phase1(&mut self, tw: usize, fl: usize, sl: usize, depth: usize) {
        if self.done() {
            return;
        }
        if depth == 0 {
            let last_in_g1 = self.p1.last().is_some_and(|m| P2.contains(m));
            if tw == 0 && fl == 0 && sl == SLICE_SOLVED && !last_in_g1 {
                self.end_of_phase1();
            }
            return;
        }
        let t = self.t;
        let h = t.p1_twist[tw * 495 + sl].max(t.p1_flip[fl * 495 + sl]) as usize;
        if h > depth {
            return;
        }
        let last = self.p1.last().map(|m| m / 3);
        for m in 0..18 {
            if !allowed(m / 3, last) {
                continue;
            }
            self.p1.push(m);
            self.phase1(
                t.twist_m[tw][m] as usize,
                t.flip_m[fl][m] as usize,
                t.slice_m[sl][m] as usize,
                depth - 1,
            );
            self.p1.pop();
            if self.done() {
                return;
            }
        }
    }

    fn end_of_phase1(&mut self) {
        self.tried += 1;
        let mut c = self.start;
        for &m in &self.p1 {
            c = c.then(&CubieCube::of_move(move_of(m)).expect("a face turn"));
        }
        let (cp, ep, sp) = (corner_perm(&c), edge8_perm(&c), slice_perm(&c));
        let room = self.best_len.saturating_sub(self.p1.len() + 1).min(18);
        let t = self.t;
        let h = t.p2_corner[cp * 24 + sp].max(t.p2_edge[ep * 24 + sp]) as usize;
        for d in h..=room {
            self.p2.clear();
            if self.phase2(cp, ep, sp, d) {
                let mut sol = self.p1.clone();
                sol.extend(self.p2.iter().map(|&k| P2[k]));
                self.best_len = sol.len();
                self.best = Some(sol);
                return;
            }
        }
    }

    fn phase2(&mut self, cp: usize, ep: usize, sp: usize, depth: usize) -> bool {
        if depth == 0 {
            return cp == 0 && ep == 0 && sp == 0;
        }
        let t = self.t;
        let h = t.p2_corner[cp * 24 + sp].max(t.p2_edge[ep * 24 + sp]) as usize;
        if h > depth {
            return false;
        }
        let last = self
            .p2
            .last()
            .map(|&k| P2[k] / 3)
            .or_else(|| self.p1.last().map(|m| m / 3));
        for k in 0..10 {
            if !allowed(P2[k] / 3, last) {
                continue;
            }
            self.p2.push(k);
            if self.phase2(
                t.cperm_m[cp][k] as usize,
                t.eperm_m[ep][k] as usize,
                t.sperm_m[sp][k] as usize,
                depth - 1,
            ) {
                return true;
            }
            self.p2.pop();
        }
        false
    }
}

/// A solution in face turns: applied to the cube, it solves it.
pub fn solve_cubie(c: &CubieCube, opts: Options) -> Vec<Move> {
    let t = tables();
    let mut s = Search {
        t,
        start: *c,
        opts,
        best: None,
        best_len: 31,
        tried: 0,
        p1: Vec::new(),
        p2: Vec::new(),
    };
    let (tw, fl, sl) = (twist(c), flip(c), slice(c));
    for d1 in 0..=20 {
        if d1 >= s.best_len || s.done() {
            break;
        }
        s.phase1(tw, fl, sl, d1);
    }
    s.best
        .expect("every solvable cube has a two-phase solution within 30 moves")
        .into_iter()
        .map(move_of)
        .collect()
}

/// Solves a sticker pattern, or says which rule makes it unsolvable.
pub fn solve(facelets: &str, opts: Options) -> Result<Vec<Move>, Verdict> {
    let c = analyze(facelets)?;
    Ok(solve_cubie(&c, opts))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn coordinates_round_trip() {
        for t in [0, 1, 2186, 1234] {
            assert_eq!(twist(&with_twist(t)), t);
        }
        for f in [0, 1, 2047, 777] {
            assert_eq!(flip(&with_flip(f)), f);
        }
        for r in 0..495 {
            assert_eq!(slice(&with_slice(r)), r);
        }
        assert_eq!(slice(&CubieCube::SOLVED), SLICE_SOLVED);
        for r in [0, 1, 40319, 12345] {
            assert_eq!(corner_perm(&with_corner_perm(r)), r);
            assert_eq!(edge8_perm(&with_edge8_perm(r)), r);
        }
        for r in 0..24 {
            assert_eq!(slice_perm(&with_slice_perm(r)), r);
        }
    }

    #[test]
    fn the_solved_cube_needs_nothing() {
        assert!(solve_cubie(&CubieCube::SOLVED, Options::default()).is_empty());
    }
}
