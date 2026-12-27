//! The JSON face of the core: one function per question the app asks, each taking a JSON object as text and
//! answering with a JSON object. The website reaches it through WebAssembly (`crates/cube-wasm`) and the downloadable
//! app through `cubeology serve` (`crates/cube-cli`), so both get the same answers from the same code.
//!
//! Every answer has `"ok": true` and the question's fields, or `"ok": false` and an `"error"` that says what to fix.

use std::sync::OnceLock;

use serde_json::{json, Value};

use crate::cubie::{CubieCube, CORNER_NAMES, EDGE_NAMES};
use crate::derive;
use crate::facelets::{sticker_perm, Facelets};
use crate::group;
use crate::lastlayer::{
    case_of, cross_solved, f2l_solved, first_layer_solved, ll_oriented, oll_key, pll_key,
};
use crate::notation::{self, inverse, parse, Move};
use crate::perm::{self, Perm};
use crate::solvable::{self, Rule};
use crate::solver::{self, Options};

/// The questions, by name: `/api/<name>` in `cubeology serve`, `cube_<name>` in the WebAssembly.
pub const QUESTIONS: [&str; 8] = [
    "apply",
    "check",
    "solve",
    "scramble",
    "analyze",
    "recognize",
    "perm",
    "derive",
];

/// Answers one question. `input` is a JSON object as text (an empty string counts as `{}`).
pub fn call(question: &str, input: &str) -> Value {
    let req: Value = if input.trim().is_empty() {
        json!({})
    } else {
        match serde_json::from_str(input) {
            Ok(v) => v,
            Err(e) => return fail(format!("the request is not JSON: {e}")),
        }
    };
    let answer = match question {
        "apply" => apply(&req),
        "check" => check(&req),
        "solve" => solve(&req),
        "scramble" => scramble(&req),
        "analyze" => analyze(&req),
        "recognize" => recognize(&req),
        "perm" => perm_demo(&req),
        "derive" => derivation(&req),
        other => Err(format!("there is no question called {other:?}")),
    };
    answer.unwrap_or_else(fail)
}

/// [`call`], written out as JSON text.
pub fn call_text(question: &str, input: &str) -> String {
    call(question, input).to_string()
}

/// A refusal in the same shape as every other answer, for requests that never reach a question.
pub fn refusal_text(message: &str) -> String {
    fail(message.to_string()).to_string()
}

fn fail(message: String) -> Value {
    json!({ "ok": false, "error": message })
}

fn text<'a>(req: &'a Value, key: &str) -> Option<&'a str> {
    req.get(key).and_then(Value::as_str)
}

fn clean(s: &str) -> String {
    s.chars().filter(|c| !c.is_whitespace()).collect()
}

fn moves_of(req: &Value) -> Result<Vec<Move>, String> {
    parse(text(req, "moves").unwrap_or("")).map_err(|e| format!("the moves could not be read {e}"))
}

fn names(moves: &[Move]) -> Vec<String> {
    moves.iter().map(ToString::to_string).collect()
}

/// What a broken rule means, in plain words, for someone holding the cube.
pub fn reason(rule: Rule) -> &'static str {
    match rule {
        Rule::Ok => "A real cube can reach this pattern, so it can be solved.",
        Rule::Counts => {
            "Each color has to appear on exactly nine stickers. Look for a sticker painted the wrong color, or one \
             left out."
        }
        Rule::Centers => {
            "The six centers have to be six different colors. Centers never trade places on a real cube, so two \
             centers of one color means a painting mistake."
        }
        Rule::Pieces => {
            "Some corner or edge shows a set of colors no real piece has, or the same piece appears twice. Check the \
             stickers on that piece against your cube; the usual cause is one sticker painted wrong."
        }
        Rule::Twist => {
            "One corner is twisted in place. Turning the faces always keeps the twists of the eight corners adding up \
             to a multiple of three, so no sequence of turns can fix this. The corner was twisted by hand, or a sticker \
             was painted wrong; twist that corner back to make the cube solvable."
        }
        Rule::Flip => {
            "One edge is flipped in place. Every turn flips an even number of edges, so a single flipped edge means the \
             cube was taken apart and put back together, or a sticker was painted wrong."
        }
        Rule::Parity => {
            "Two pieces are swapped. Every turn rearranges the corners and the edges together, so their parities \
             (even or odd numbers of swaps) always match, and a lone swap can never come from turning. The cube was \
             taken apart and reassembled, or two stickers were painted the wrong way round."
        }
    }
}

/// `{"facelets"?, "moves"}`: the cube after the moves (from solved when no facelets are given).
fn apply(req: &Value) -> Result<Value, String> {
    let mut f = match text(req, "facelets") {
        Some(s) => Facelets::parse(s)?,
        None => Facelets::solved(),
    };
    let ms = moves_of(req)?;
    f.apply_all(&ms);
    Ok(json!({
        "ok": true,
        "facelets": f.as_string(),
        "moves": notation::format(&ms),
        "length": notation::length(&ms),
        "solved": f.is_solved(),
    }))
}

/// `{"facelets"}`: can a real cube reach this pattern, and if not, which rule it breaks and why that matters.
fn check(req: &Value) -> Result<Value, String> {
    let s = clean(text(req, "facelets").ok_or("give the cube's 54 stickers as \"facelets\"")?);
    let v = solvable::check(&s);
    Ok(json!({
        "ok": true,
        "solvable": v.solvable,
        "rule": v.rule,
        "detail": v.detail,
        "reason": reason(v.rule),
    }))
}

/// `{"facelets"}` or `{"moves"}`: a short solution by the two-phase solver.
fn solve(req: &Value) -> Result<Value, String> {
    let f = match (text(req, "facelets"), text(req, "moves")) {
        (Some(s), _) => clean(s),
        (None, Some(_)) => {
            let mut f = Facelets::solved();
            f.apply_all(&moves_of(req)?);
            f.as_string()
        }
        (None, None) => {
            return Err(
                "give the cube as \"facelets\" or as the \"moves\" that scrambled it".into(),
            )
        }
    };
    match solver::solve(&f, Options::default()) {
        Ok(sol) => Ok(json!({
            "ok": true,
            "solvable": true,
            "solution": notation::format(&sol),
            "moves": names(&sol),
            "length": sol.len(),
        })),
        Err(v) => Ok(json!({
            "ok": true,
            "solvable": false,
            "rule": v.rule,
            "detail": v.detail,
            "reason": reason(v.rule),
        })),
    }
}

/// SplitMix64: a small, well-mixed random source, the same on every computer for the same seed.
struct SplitMix(u64);

impl SplitMix {
    fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }
    fn below(&mut self, n: usize) -> usize {
        (self.next_u64() % n as u64) as usize
    }
}

fn shuffle(a: &mut [u8], r: &mut SplitMix) {
    for i in (1..a.len()).rev() {
        let j = r.below(i + 1);
        a.swap(i, j);
    }
}

/// A position a real cube can reach, every one equally likely: shuffled corners and edges (two edges swapped back
/// when their parities differ), random twists and flips with the last of each forced.
pub fn random_cube(seed: u64) -> CubieCube {
    let mut r = SplitMix(seed);
    let mut c = CubieCube::SOLVED;
    shuffle(&mut c.cp, &mut r);
    shuffle(&mut c.ep, &mut r);
    if solvable::parity(&c.cp) != solvable::parity(&c.ep) {
        c.ep.swap(10, 11);
    }
    for t in c.co.iter_mut().take(7) {
        *t = r.below(3) as u8;
    }
    let twist: u32 = c.co[..7].iter().map(|&t| u32::from(t)).sum();
    c.co[7] = ((3 - twist % 3) % 3) as u8;
    for f in c.eo.iter_mut().take(11) {
        *f = r.below(2) as u8;
    }
    let flip: u32 = c.eo[..11].iter().map(|&f| u32::from(f)).sum();
    c.eo[11] = (flip % 2) as u8;
    c
}

fn seed_of(req: &Value) -> Result<u64, String> {
    match req.get("seed") {
        Some(Value::String(s)) => s
            .trim()
            .parse::<u64>()
            .map_err(|_| "the seed must be a whole number".to_string()),
        Some(v) => v
            .as_u64()
            .ok_or_else(|| "the seed must be a whole number".to_string()),
        None => Err("give a \"seed\" (a whole number)".into()),
    }
}

/// `{"seed"}`: a random-state scramble: a random reachable position, solved, and the solution inverted.
fn scramble(req: &Value) -> Result<Value, String> {
    let c = random_cube(seed_of(req)?);
    let sol = solver::solve_cubie(&c, Options::default());
    let scr = inverse(&sol);
    Ok(json!({
        "ok": true,
        "scramble": notation::format(&scr),
        "moves": names(&scr),
        "length": scr.len(),
        "facelets": c.to_facelets().as_string(),
    }))
}

fn cycles_json(cycles: &[group::Cycle], labels: &[&str]) -> Value {
    Value::Array(
        cycles
            .iter()
            .map(|c| {
                let named: Vec<&str> = c.positions.iter().map(|&p| labels[p as usize]).collect();
                json!({ "positions": c.positions, "names": named, "turn": c.turn })
            })
            .collect(),
    )
}

/// `{"moves"}`: how many repeats bring the cube home, and the cycles the sequence moves things around.
fn analyze(req: &Value) -> Result<Value, String> {
    let ms = moves_of(req)?;
    let stickers: Vec<usize> = sticker_perm(&ms).iter().map(|&x| x as usize).collect();
    let p = Perm::new(stickers).ok_or("the moves do not rearrange the stickers")?;
    let pieces = group::cycles(&ms).map(|c| {
        let corners_even: Option<bool> =
            CubieCube::after(&ms).map(|cube| solvable::parity(&cube.cp) == 0);
        json!({
            "corners": cycles_json(&c.corners, &CORNER_NAMES),
            "edges": cycles_json(&c.edges, &EDGE_NAMES),
            "order": c.order(),
            "corners_even": corners_even,
        })
    });
    Ok(json!({
        "ok": true,
        "moves": notation::format(&ms),
        "length": notation::length(&ms),
        "order": group::order(&ms),
        "sticker_cycles": p.cycles(),
        "pieces": pieces,
    }))
}

struct Case {
    key: [u8; 8],
    number: Option<u64>,
    name: String,
    alg: String,
}

struct Known {
    oll: Vec<Case>,
    oll_missing: Vec<u64>,
    pll: Vec<Case>,
}

fn cases_from(source: &str, key: fn(&CubieCube) -> [u8; 8]) -> (Vec<Case>, Vec<u64>) {
    let v: Value = serde_json::from_str(source).unwrap_or(Value::Null);
    let list = v["cases"].as_array().cloned().unwrap_or_default();
    let cases: Vec<Case> = list
        .iter()
        .filter_map(|c| {
            let alg = c["alg"].as_str()?;
            let cube = case_of(alg).ok()?;
            Some(Case {
                key: key(&cube),
                number: c["number"].as_u64(),
                name: c["name"].as_str().unwrap_or("").to_string(),
                alg: alg.to_string(),
            })
        })
        .collect();
    let missing: Vec<u64> = v["missing"]
        .as_array()
        .map(|a| a.iter().filter_map(Value::as_u64).collect())
        .unwrap_or_default();
    (cases, missing)
}

/// The cases the vectors name, each recognized by solving it with its own algorithm backwards.
fn known() -> &'static Known {
    static K: OnceLock<Known> = OnceLock::new();
    K.get_or_init(|| {
        let (oll, oll_missing) =
            cases_from(include_str!("../../../tests/vectors/oll.json"), oll_key);
        let (pll, _) = cases_from(include_str!("../../../tests/vectors/pll.json"), pll_key);
        Known {
            oll,
            oll_missing,
            pll,
        }
    })
}

fn case_json(c: &Case) -> Value {
    json!({ "number": c.number, "name": c.name, "alg": c.alg })
}

/// `{"facelets"}` or `{"alg"}`: which last-layer case this is (for an algorithm, the case it solves).
fn recognize(req: &Value) -> Result<Value, String> {
    let c = if let Some(alg) = text(req, "alg") {
        case_of(alg)?
    } else {
        let s = clean(text(req, "facelets").ok_or("give \"facelets\" or an \"alg\"")?);
        match solvable::analyze(&s) {
            Ok(c) => c,
            Err(v) => {
                return Ok(
                    json!({ "ok": true, "stage": "unsolvable", "rule": v.rule, "detail": v.detail, "reason": reason(v.rule) }),
                )
            }
        }
    };
    if c.is_solved() {
        return Ok(json!({ "ok": true, "stage": "solved" }));
    }
    if !f2l_solved(&c) {
        return Ok(
            json!({ "ok": true, "stage": "f2l", "cross": cross_solved(&c), "first_layer": first_layer_solved(&c) }),
        );
    }
    let k = known();
    if !ll_oriented(&c) {
        let key = oll_key(&c);
        let hit = k.oll.iter().find(|x| x.key == key).map(case_json);
        let edges = (0..4).filter(|&i| c.eo[i] == 0).count();
        let corners = (0..4).filter(|&i| c.co[i] == 0).count();
        return Ok(json!({
            "ok": true,
            "stage": "oll",
            "case": hit,
            "edges_oriented": edges,
            "corners_oriented": corners,
            "unsourced_numbers": k.oll_missing,
        }));
    }
    let key = pll_key(&c);
    let hit = k.pll.iter().find(|x| x.key == key).map(case_json);
    Ok(json!({ "ok": true, "stage": "pll", "case": hit }))
}

/// `{"demo", ...}`: the permutations lesson's numbers, computed.
fn perm_demo(req: &Value) -> Result<Value, String> {
    match text(req, "demo").unwrap_or("") {
        "riffle" => {
            let cards = req["cards"].as_u64().unwrap_or(52);
            if !(2..=1000).contains(&cards) || cards % 2 == 1 {
                return Err("a perfect riffle needs an even deck of 2 to 1000 cards".into());
            }
            let out = req["out"].as_bool().unwrap_or(true);
            let p = perm::riffle(cards as usize, out);
            Ok(json!({ "ok": true, "cards": cards, "out": out, "perm": p.as_slice(), "order": p.order() }))
        }
        "derangements" => {
            let n = req["n"].as_u64().unwrap_or(10);
            if !(1..=30).contains(&n) {
                return Err("choose from 1 to 30 people".into());
            }
            let n = n as u32;
            let d = perm::derangements(n).ok_or("too many people to count")?;
            let all = perm::factorial(n).ok_or("too many people to count")?;
            let share = d as f64 / all as f64;
            let one_over_e = (-1f64).exp();
            Ok(json!({
                "ok": true,
                "n": n,
                "derangements": d.to_string(),
                "arrangements": all.to_string(),
                "share": share,
                "one_over_e": one_over_e,
            }))
        }
        "factorial" => {
            let n = req["n"].as_u64().unwrap_or(10);
            let f: Option<String> = u32::try_from(n).ok().and_then(perm::factorial).map(|x| x.to_string());
            Ok(json!({ "ok": true, "n": n, "factorial": f }))
        }
        "fifteen" => {
            let tiles: Vec<u8> = req["tiles"]
                .as_array()
                .ok_or("give the 16 squares as \"tiles\", 0 for the blank")?
                .iter()
                .map(|t| t.as_u64().and_then(|x| u8::try_from(x).ok()).ok_or("each square is a number from 0 to 15"))
                .collect::<Result<_, _>>()?;
            let solvable = perm::fifteen_solvable(&tiles)?;
            let target: Vec<usize> = tiles.iter().map(|&t| if t == 0 { 15 } else { t as usize - 1 }).collect();
            let even = Perm::new(target).is_some_and(|p| p.is_even());
            let blank = tiles.iter().position(|&t| t == 0).unwrap_or(15);
            let distance = (3 - blank / 4) + (3 - blank % 4);
            Ok(json!({ "ok": true, "solvable": solvable, "arrangement_even": even, "blank_distance": distance }))
        }
        "isbn" => {
            let s = text(req, "isbn").unwrap_or("");
            Ok(json!({ "ok": true, "isbn": s, "isbn10": perm::isbn10_valid(s), "isbn13": perm::isbn13_valid(s) }))
        }
        "isbn10_check" => {
            let d: Vec<u8> = text(req, "first9").unwrap_or("").chars().filter(char::is_ascii_digit).map(|c| c as u8 - b'0').collect();
            let first9: [u8; 9] = d.try_into().map_err(|_| "give exactly nine digits".to_string())?;
            Ok(json!({ "ok": true, "check": perm::isbn10_check(&first9).to_string() }))
        }
        "positions" => Ok(json!({
            "ok": true,
            "positions_3x3": group::positions_3x3().to_string(),
            "positions_2x2": group::positions_2x2().to_string(),
        })),
        other => Err(format!(
            "there is no demo called {other:?}; try riffle, derangements, factorial, fifteen, isbn, isbn10_check, or positions"
        )),
    }
}

/// `{"kind"}`: the lines of a derivation, each with its values, how it was checked, and whether the check agrees.
fn derivation(req: &Value) -> Result<Value, String> {
    let kind = text(req, "kind").unwrap_or("");
    let lines: Vec<Value> = derive::derive(kind)?
        .iter()
        .map(|l| json!({ "id": l.id, "values": l.values, "holds": l.holds, "check": l.check }))
        .collect();
    Ok(json!({ "ok": true, "kind": kind, "lines": lines }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_random_cube_is_always_one_a_real_cube_can_reach() {
        for seed in 0..200 {
            let c = random_cube(seed);
            assert!(
                solvable::check(&c.to_facelets().as_string()).solvable,
                "seed {seed}"
            );
        }
        assert_eq!(
            random_cube(7),
            random_cube(7),
            "the same seed gives the same cube"
        );
        assert_ne!(random_cube(7), random_cube(8));
    }

    #[test]
    fn a_scramble_reaches_the_cube_it_names() {
        let a = call("scramble", r#"{"seed": "12345"}"#);
        assert_eq!(a["ok"], true);
        let moves = parse(a["scramble"].as_str().unwrap()).unwrap();
        assert_eq!(
            Facelets::after(&moves).as_string(),
            a["facelets"].as_str().unwrap()
        );
    }

    #[test]
    fn every_question_answers_and_bad_requests_are_refused() {
        assert_eq!(
            call(
                "check",
                r#"{"facelets": "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB"}"#
            )["solvable"],
            true
        );
        assert_eq!(call("analyze", r#"{"moves": "R U"}"#)["order"], 105);
        assert_eq!(call("apply", r#"{"moves": "R R'"}"#)["solved"], true);
        assert_eq!(
            call("perm", r#"{"demo": "riffle", "cards": 52, "out": true}"#)["order"],
            8
        );
        assert_eq!(
            call("perm", r#"{"demo": "derangements", "n": 10}"#)["derangements"],
            "1334961"
        );
        assert_eq!(
            call(
                "recognize",
                r#"{"alg": "R U R' U' R' F R2 U' R' U' R U R' F'"}"#
            )["case"]["name"],
            "T"
        );
        assert_eq!(
            call("recognize", r#"{"alg": "F (R U R' U') F'"}"#)["case"]["number"],
            45
        );
        assert_eq!(call("nonsense", "{}")["ok"], false);
        assert_eq!(call("check", "not json")["ok"], false);
        assert_eq!(call("solve", r#"{"moves": "R U Q"}"#)["ok"], false);
        // a few characters must not be able to ask for billions of turns or a stack deeper than the thread has
        assert_eq!(
            call("apply", r#"{"moves": "(((R U)999)999)999"}"#)["ok"],
            false
        );
        assert_eq!(
            call(
                "analyze",
                &format!(r#"{{"moves": "{}"}}"#, "(".repeat(50_000))
            )["ok"],
            false
        );
        // 16 in place of the blank is refused, not a panic
        let sixteen = r#"{"demo": "fifteen", "tiles": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]}"#;
        assert_eq!(call("perm", sixteen)["ok"], false);
    }

    #[test]
    fn the_api_solves_what_it_scrambles() {
        let s = call("solve", r#"{"moves": "R U R' U' F2 D"}"#);
        let mut f = Facelets::after(&parse("R U R' U' F2 D").unwrap());
        f.apply_all(&parse(s["solution"].as_str().unwrap()).unwrap());
        assert!(f.is_solved());
    }
}
