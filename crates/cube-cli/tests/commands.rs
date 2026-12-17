//! The terminal commands, run as a user runs them.

use std::process::{Command, Output};

use cube_core::facelets::Facelets;
use cube_core::notation::parse;
use serde_json::Value;

const SOLVED: &str = "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB";

fn cubeology(args: &[&str]) -> Output {
    Command::new(env!("CARGO_BIN_EXE_cubeology"))
        .args(args)
        .output()
        .expect("cubeology runs")
}

fn stdout(o: &Output) -> String {
    String::from_utf8_lossy(&o.stdout).into_owned()
}

fn json(o: &Output) -> Value {
    serde_json::from_str(stdout(o).trim()).expect("--json prints JSON")
}

fn vector(name: &str) -> Value {
    let p = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../tests/vectors")
        .join(name);
    serde_json::from_str(&std::fs::read_to_string(p).expect("vector file")).expect("valid JSON")
}

#[test]
fn help_and_version() {
    let o = cubeology(&["help"]);
    assert!(o.status.success());
    assert!(stdout(&o).contains("cubeology serve"));
    assert!(stdout(&cubeology(&["--version"])).starts_with("cubeology "));
    assert_eq!(
        cubeology(&["nonsense"]).status.code(),
        Some(2),
        "a mistake in the command exits 2"
    );
}

#[test]
fn check_says_solvable_or_names_the_rule() {
    let o = cubeology(&["check", SOLVED]);
    assert_eq!(o.status.code(), Some(0));
    assert!(stdout(&o).starts_with("Solvable"));
    for case in vector("solvable.json").as_array().unwrap() {
        let f = case["facelets"].as_str().unwrap();
        if f.chars().count() != 54 {
            continue;
        }
        let o = cubeology(&["check", "--json", f]);
        let v = json(&o);
        assert_eq!(v["rule"], case["rule"], "{}", case["name"]);
        assert_eq!(
            o.status.code(),
            Some(if case["solvable"].as_bool() == Some(true) {
                0
            } else {
                1
            }),
            "{}",
            case["name"]
        );
        assert!(!v["reason"].as_str().unwrap().is_empty());
    }
}

#[test]
fn solve_solves_moves_and_stickers() {
    let scramble = "R U R' U' F2 D' L B2";
    let v = json(&cubeology(&["solve", "--json", scramble]));
    let mut f = Facelets::after(&parse(scramble).unwrap());
    f.apply_all(&parse(v["solution"].as_str().unwrap()).unwrap());
    assert!(f.is_solved(), "the solution for the moves solves them");

    let stickers = Facelets::after(&parse(scramble).unwrap()).as_string();
    let o = cubeology(&["solve", stickers.as_str()]);
    assert!(o.status.success());
    let first_line = stdout(&o).lines().next().unwrap().to_string();
    let mut g = Facelets::parse(&stickers).unwrap();
    g.apply_all(&parse(&first_line).unwrap());
    assert!(
        g.is_solved(),
        "the printed solution for the stickers solves them"
    );

    assert!(stdout(&cubeology(&["solve", SOLVED])).contains("already solved"));
}

#[test]
fn scramble_is_a_reachable_cube_and_repeats_for_a_seed() {
    let a = json(&cubeology(&["scramble", "--seed", "2026", "--json"]));
    let b = json(&cubeology(&["scramble", "--seed", "2026", "--json"]));
    assert_eq!(a, b, "the same seed gives the same scramble");
    let moves = parse(a["scramble"].as_str().unwrap()).unwrap();
    assert_eq!(
        Facelets::after(&moves).as_string(),
        a["facelets"].as_str().unwrap()
    );
    assert_eq!(
        json(&cubeology(&[
            "check",
            "--json",
            a["facelets"].as_str().unwrap()
        ]))["solvable"],
        true
    );
    let c = json(&cubeology(&["scramble", "--json"]));
    assert_eq!(c["ok"], true);
}

#[test]
fn order_counts_the_repeats() {
    let o = cubeology(&["order", "R", "U"]);
    assert!(o.status.success());
    assert!(stdout(&o).contains("Order 105"), "{}", stdout(&o));
    assert_eq!(
        json(&cubeology(&["order", "--json", "R U2 D' B D'"]))["order"],
        1260
    );
    assert_eq!(
        cubeology(&["order", "R", "Q"]).status.code(),
        Some(2),
        "a move that does not exist is a mistake"
    );
}
