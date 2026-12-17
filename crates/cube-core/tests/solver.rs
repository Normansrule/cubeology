//! The two-phase solver against every reference scramble, with kociemba's solution lengths for comparison.

use std::fs;
use std::path::PathBuf;

use cube_core::facelets::Facelets;
use cube_core::notation::parse;
use cube_core::solver::{solve, Options};
use cube_core::Rule;
use serde_json::Value as J;

fn json(name: &str) -> J {
    let p = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../tests/vectors")
        .join(name);
    serde_json::from_str(&fs::read_to_string(p).expect("vector file")).expect("valid JSON")
}

#[test]
fn every_reference_scramble_is_solved_in_a_few_more_moves_than_kociemba_at_most() {
    let cases = json("scrambles.json");
    let (mut ours, mut theirs, mut longest) = (0usize, 0usize, 0usize);
    for c in cases.as_array().unwrap() {
        let f = c["facelets"].as_str().unwrap();
        let sol = solve(f, Options::default()).expect("a solvable cube");
        let mut cube = Facelets::parse(f).unwrap();
        cube.apply_all(&sol);
        assert!(
            cube.is_solved(),
            "our solution for {:?} does not solve it",
            c["scramble"]
        );
        assert!(sol.iter().all(|m| m.is_face_turn()));
        let k = parse(c["kociemba"].as_str().unwrap()).unwrap().len();
        ours += sol.len();
        theirs += k;
        longest = longest.max(sol.len());
    }
    let n = cases.as_array().unwrap().len();
    println!(
        "mean length: ours {:.2}, kociemba's {:.2}; longest ours {}",
        ours as f64 / n as f64,
        theirs as f64 / n as f64,
        longest
    );
    assert!(longest <= 24, "longest solution {longest}");
    assert!(
        ours <= theirs + 2 * n,
        "ours average {:.2} vs kociemba {:.2}",
        ours as f64 / n as f64,
        theirs as f64 / n as f64
    );
}

#[test]
fn an_impossible_cube_is_refused_with_its_reason() {
    let v = solve(
        &json("solvable.json")
            .as_array()
            .unwrap()
            .iter()
            .find(|c| c["rule"] == "twist")
            .unwrap()["facelets"]
            .as_str()
            .unwrap()
            .to_string(),
        Options::default(),
    )
    .unwrap_err();
    assert_eq!(v.rule, Rule::Twist);
}
