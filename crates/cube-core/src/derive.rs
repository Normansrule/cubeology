//! The numbers behind the lessons, a line at a time.
//!
//! A derivation is a few lines, each following from the one before. Every line is worked out twice, by routes that
//! share no formula: once the way the lesson explains it, and once by counting. A line says how it was checked and
//! whether the two agree, and the page shows a tick only when they do. Values are text, because the largest are far
//! past what a JavaScript number can hold.

use std::collections::{BTreeMap, HashSet};
use std::sync::OnceLock;

use crate::cubie::{corner_facelets, edge_facelets};
use crate::facelets::{sticker_perm, Facelets};
use crate::notation::{parse, Move};

/// The derivations, by name.
pub const KINDS: [&str; 4] = [
    "corner-positions",
    "cube-positions",
    "one-in-twelve",
    "eighteen-turns",
];

/// One line: its values by name, whether the second calculation agrees, and what that calculation was.
#[derive(Clone, Debug)]
pub struct Line {
    pub id: &'static str,
    pub values: BTreeMap<&'static str, String>,
    pub holds: bool,
    pub check: &'static str,
}

fn line(id: &'static str, value: u128, again: u128, check: &'static str) -> Line {
    Line {
        id,
        values: BTreeMap::from([(id, value.to_string())]),
        holds: value == again,
        check,
    }
}

/// The lines of a derivation, or what to ask for instead.
pub fn derive(kind: &str) -> Result<Vec<Line>, String> {
    match kind {
        "corner-positions" => Ok(corner_positions()),
        "cube-positions" => Ok(cube_positions()),
        "one-in-twelve" => Ok(one_in_twelve()),
        "eighteen-turns" => Ok(eighteen_turns()),
        other => Err(format!(
            "there is no derivation called {other:?}; there are {}",
            KINDS.join(", ")
        )),
    }
}

fn factorial(n: u128) -> u128 {
    (1..=n).product()
}

/* ---------- counting one by one ---------- */

/// The ways to put `n` things in a row, counted by placing them one at a time.
fn count_arrangements(n: usize) -> u128 {
    fn place(used: u32, left: usize, n: usize) -> u128 {
        if left == 0 {
            return 1;
        }
        (0..n)
            .filter(|i| used & (1 << i) == 0)
            .map(|i| place(used | 1 << i, left - 1, n))
            .sum()
    }
    place(0, n, n)
}

/// Every list of `len` turns of `0..ways`, and how many of them add up to a multiple of `ways`.
fn count_turns(len: u32, ways: u32) -> (u128, u128) {
    let mut all = 0;
    let mut balanced = 0;
    for mut code in 0..ways.pow(len) {
        let mut sum = 0;
        for _ in 0..len {
            sum += code % ways;
            code /= ways;
        }
        all += 1;
        balanced += u128::from(sum % ways == 0);
    }
    (all, balanced)
}

/* ---------- counting from the turns ---------- */

/// Which part of the cube to watch while counting.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Part {
    /// Every sticker.
    Whole,
    /// The corners' stickers only.
    Corners,
    /// The edges' stickers only.
    Edges,
    /// Which place each edge is in, whichever way round it is.
    EdgePlaces,
    /// Which place each corner and each edge is in, whichever way round they are.
    Places,
}

type Points = Vec<u8>;

fn then(a: &[u8], b: &[u8]) -> Points {
    a.iter().map(|&x| b[x as usize]).collect()
}
fn inverse(a: &[u8]) -> Points {
    let mut out = vec![0; a.len()];
    for (i, &x) in a.iter().enumerate() {
        out[x as usize] = i as u8;
    }
    out
}

/// One step of the Schreier-Sims method: the arrangements that keep the first few points still, as a list of where
/// they can send the next point (`reach`) and the turns that make them.
struct Level {
    makers: Vec<Points>,
    reach: Vec<Option<Points>>,
}

/// The size of the group some rearrangements generate, found from the rearrangements alone (Schreier and Sims, in
/// Knuth's form). It multiplies how many places each point can go once the points before it are held still, so it uses
/// no formula about cubes.
struct Chain {
    levels: Vec<Level>,
}

impl Chain {
    fn new(points: usize) -> Chain {
        let still: Points = (0..points as u8).collect();
        let levels = (0..points)
            .map(|k| {
                let mut reach = vec![None; points];
                reach[k] = Some(still.clone());
                Level {
                    makers: Vec::new(),
                    reach,
                }
            })
            .collect();
        Chain { levels }
    }

    fn contains(&self, from: usize, p: &[u8]) -> bool {
        let mut p = p.to_vec();
        for k in from..self.levels.len() {
            match &self.levels[k].reach[p[k] as usize] {
                Some(r) => p = then(&p, &inverse(r)),
                None => return false,
            }
        }
        true
    }

    fn add(&mut self, k: usize, p: Points) {
        if k == self.levels.len() || self.contains(k, &p) {
            return;
        }
        self.levels[k].makers.push(p.clone());
        let known: Vec<Points> = self.levels[k].reach.iter().flatten().cloned().collect();
        for r in known {
            self.follow(k, then(&r, &p));
        }
    }

    fn follow(&mut self, k: usize, p: Points) {
        let to = p[k] as usize;
        if let Some(r) = &self.levels[k].reach[to] {
            let rest = then(&p, &inverse(r));
            self.add(k + 1, rest);
        } else {
            self.levels[k].reach[to] = Some(p.clone());
            for m in self.levels[k].makers.clone() {
                self.follow(k, then(&p, &m));
            }
        }
    }

    fn size(&self) -> u128 {
        self.levels
            .iter()
            .map(|l| l.reach.iter().flatten().count() as u128)
            .product()
    }
}

/// What a face turn does to the things a part watches, as a rearrangement of those things.
fn watched(part: Part, turn: &[u8; 54]) -> Points {
    /* each thing is the stickers that show where it is: one sticker, or all of a piece's */
    let corners = corner_facelets().iter().map(|c| c.to_vec());
    let edges = edge_facelets().iter().map(|e| e.to_vec());
    let single = |v: Vec<usize>| v.into_iter().map(|s| vec![s]).collect::<Vec<_>>();
    let things: Vec<Vec<usize>> = match part {
        Part::Whole => corners.chain(edges).flat_map(single).collect(),
        Part::Corners => corners.flat_map(single).collect(),
        Part::Edges => edges.flat_map(single).collect(),
        Part::EdgePlaces => edges.collect(),
        Part::Places => corners.chain(edges).collect(),
    };
    things
        .iter()
        .map(|t| {
            let to = turn[t[0]] as usize;
            things.iter().position(|u| u.contains(&to)).unwrap_or(0) as u8
        })
        .collect()
}

/// How many arrangements of a part of the cube the six face turns can reach, counted from the turns themselves.
pub fn order_from_turns(part: Part) -> u128 {
    let turns: Vec<Points> = parse("U R F D L B")
        .unwrap_or_default()
        .iter()
        .map(|&m| watched(part, &sticker_perm(&[m])))
        .collect();
    let mut chain = Chain::new(turns[0].len());
    for t in turns {
        chain.add(0, t);
    }
    chain.size()
}

/* ---------- the derivations ---------- */

fn corner_positions() -> Vec<Line> {
    let (free, allowed) = count_turns(8, 3);
    vec![
        line(
            "places",
            factorial(8),
            count_arrangements(8),
            "counted every way to put eight corners in eight places, one by one",
        ),
        line(
            "free",
            3u128.pow(8),
            free,
            "listed every way to twist eight corners",
        ),
        line(
            "allowed",
            3u128.pow(7),
            allowed,
            "counted the lists whose twists add up to a multiple of three",
        ),
        line(
            "total",
            factorial(8) * 3u128.pow(7),
            order_from_turns(Part::Corners),
            "counted what the six turns can do to the corners, without using this formula",
        ),
    ]
}

fn cube_positions() -> Vec<Line> {
    let corners = factorial(8) * 3u128.pow(7);
    let edges = factorial(12) * 2u128.pow(11);
    vec![
        line(
            "corners",
            corners,
            order_from_turns(Part::Corners),
            "counted what the six turns can do to the corners, without using this formula",
        ),
        line(
            "places",
            factorial(12),
            order_from_turns(Part::EdgePlaces),
            "counted where the six turns can send the edges, without using this formula",
        ),
        line(
            "flips",
            2u128.pow(11),
            count_turns(12, 2).1,
            "listed every way to flip twelve edges and kept the ones with an even number flipped",
        ),
        line(
            "edges",
            edges,
            order_from_turns(Part::Edges),
            "counted what the six turns can do to the edges, without using this formula",
        ),
        line(
            "total",
            corners * edges / 2,
            order_from_turns(Part::Whole),
            "counted what the six turns can do to the whole cube, without using this formula",
        ),
    ]
}

fn one_in_twelve() -> Vec<Line> {
    let (twists, twists_ok) = count_turns(8, 3);
    let (flips, flips_ok) = count_turns(12, 2);
    let apart = factorial(8) * 3u128.pow(8) * factorial(12) * 2u128.pow(12);
    vec![
        line(
            "twist",
            3,
            twists / twists_ok,
            "divided all the ways to twist eight corners by the ones that turning can reach",
        ),
        line(
            "flip",
            2,
            flips / flips_ok,
            "divided all the ways to flip twelve edges by the ones that turning can reach",
        ),
        line(
            "swap",
            2,
            factorial(8) * factorial(12) / order_from_turns(Part::Places),
            "divided all the ways to place the pieces by the ones counted from the six turns",
        ),
        line(
            "odds",
            3 * 2 * 2,
            apart / order_from_turns(Part::Whole),
            "divided every way to put a cube together by the positions counted from the six turns",
        ),
    ]
}

/// How many positions are first reached after exactly 1, 2, and 3 face turns, by trying every turn.
fn first_reached() -> &'static [u128; 3] {
    static COUNTS: OnceLock<[u128; 3]> = OnceLock::new();
    COUNTS.get_or_init(|| {
        let turns: Vec<Move> = ['U', 'R', 'F', 'D', 'L', 'B']
            .into_iter()
            .flat_map(|b| (1..=3).map(move |t| Move::new(b, t)))
            .collect();
        let mut seen = HashSet::from([Facelets::solved().as_string()]);
        let mut edge = vec![Facelets::solved()];
        let mut counts = [0; 3];
        for c in &mut counts {
            let mut next = Vec::new();
            for f in &edge {
                for &m in &turns {
                    let mut g = f.clone();
                    g.apply(m);
                    if seen.insert(g.as_string()) {
                        next.push(g);
                    }
                }
            }
            *c = next.len() as u128;
            edge = next;
        }
        counts
    })
}

/// Sequences of up to `n` face turns with no wasted turn, by the rule the lesson gives.
fn within_by_rule(n: usize) -> u128 {
    let (mut before, mut last) = (18u128, 243u128);
    let mut sum = 1 + before;
    for _ in 1..n {
        sum += last;
        (before, last) = (last, 12 * last + 18 * before);
    }
    sum
}

/// The same count without the rule: grow every sequence a turn at a time, keeping track only of the face turned last.
/// Two opposite faces give the same cube in either order, so only U then D is counted, never D then U.
fn within_by_growing(n: usize) -> u128 {
    let mut ending = [3u128; 6];
    let mut sum = 1 + 18;
    for _ in 1..n {
        let grown: [u128; 6] = std::array::from_fn(|face| {
            let from: u128 = (0..6)
                .filter(|&prev| prev != face && !(prev == face + 3))
                .map(|prev| ending[prev])
                .sum();
            3 * from
        });
        ending = grown;
        sum += ending.iter().sum::<u128>();
    }
    sum
}

fn eighteen_turns() -> Vec<Line> {
    let seen = first_reached();
    let positions = factorial(8) * 3u128.pow(7) * factorial(12) * 2u128.pow(11) / 2;
    let counted = order_from_turns(Part::Whole);
    let within = within_by_rule(17);
    let share = within * 100 / positions;
    let mut out = vec![
        line(
            "one",
            6 * 3,
            seen[0],
            "tried every turn of a solved cube and counted the different results",
        ),
        line(
            "two",
            18 * 12 + 3 * 9,
            seen[1],
            "tried every pair of turns and counted the new positions",
        ),
    ];
    out.push(Line {
        id: "rule",
        values: BTreeMap::from([
            ("three", (12 * 243 + 18 * 18).to_string()),
            ("two", 243.to_string()),
            ("one", 18.to_string()),
        ]),
        holds: 12 * seen[1] + 18 * seen[0] == seen[2],
        check: "tried every run of three turns and counted the new positions",
    });
    out.push(Line {
        id: "seventeen",
        values: BTreeMap::from([("within", within.to_string())]),
        holds: within == within_by_growing(17),
        check: "grew the sequences a turn at a time instead of using the rule",
    });
    out.push(Line {
        id: "short",
        values: BTreeMap::from([
            ("within", within.to_string()),
            ("positions", positions.to_string()),
            ("share", share.to_string()),
        ]),
        holds: positions == counted && within < counted,
        check: "counted the positions from the six turns, and compared",
    });
    out
}
