//! cube-core against tests/vectors, written by reference/make_vectors.py (plain Python from geometry, with every
//! scramble's solution coming from the independent `kociemba` package).

use std::fs;
use std::path::PathBuf;

use cube_core::cubie::{corner_facelets, edge_facelets, CubieCube};
use cube_core::facelets::Facelets;
use cube_core::group::{cycles, order, positions_2x2, positions_3x3};
use cube_core::notation::{format, inverse, parse};
use cube_core::{check, Rule};
use serde_json::Value as J;

fn json(name: &str) -> J {
    let p = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../tests/vectors")
        .join(name);
    serde_json::from_str(&fs::read_to_string(p).expect("vector file")).expect("valid JSON")
}

#[test]
fn every_move_moves_the_stickers_the_reference_moves() {
    for (mv, want) in json("moves.json").as_object().unwrap() {
        let got = Facelets::after(&parse(mv).unwrap()).as_string();
        assert_eq!(got, want.as_str().unwrap(), "{mv}");
    }
}

#[test]
fn kociembas_solutions_solve_our_scrambles() {
    for c in json("scrambles.json").as_array().unwrap() {
        let scramble = parse(c["scramble"].as_str().unwrap()).unwrap();
        let mut f = Facelets::after(&scramble);
        assert_eq!(f.as_string(), c["facelets"].as_str().unwrap());
        f.apply_all(&parse(c["kociemba"].as_str().unwrap()).unwrap());
        assert!(
            f.is_solved(),
            "kociemba's solution for {:?} does not solve it here",
            c["scramble"]
        );
        // and undoing the scramble always works
        let mut g = Facelets::after(&scramble);
        g.apply_all(&inverse(&scramble));
        assert!(g.is_solved());
    }
}

#[test]
fn solvability_matches_the_reference_rule_by_rule() {
    for c in json("solvable.json").as_array().unwrap() {
        let v = check(c["facelets"].as_str().unwrap());
        let rule: Rule = serde_json::from_value(c["rule"].clone()).unwrap();
        assert_eq!(v.rule, rule, "{}", c["name"]);
        assert_eq!(
            v.solvable,
            c["solvable"].as_bool().unwrap(),
            "{}",
            c["name"]
        );
        assert_eq!(v.detail, c["detail"].as_str().unwrap(), "{}", c["name"]);
    }
}

#[test]
fn piece_tables_are_the_references() {
    let p = json("pieces.json");
    let cf: Vec<Vec<usize>> = serde_json::from_value(p["corner_facelets"].clone()).unwrap();
    let ef: Vec<Vec<usize>> = serde_json::from_value(p["edge_facelets"].clone()).unwrap();
    assert_eq!(
        corner_facelets()
            .iter()
            .map(|x| x.to_vec())
            .collect::<Vec<_>>(),
        cf
    );
    assert_eq!(
        edge_facelets()
            .iter()
            .map(|x| x.to_vec())
            .collect::<Vec<_>>(),
        ef
    );
}

#[test]
fn pieces_and_stickers_agree() {
    for c in json("scrambles.json").as_array().unwrap() {
        let s = parse(c["scramble"].as_str().unwrap()).unwrap();
        let f = Facelets::after(&s);
        let cube = CubieCube::from_facelets(&f).unwrap();
        assert_eq!(cube.to_facelets(), f, "round trip");
        assert_eq!(
            CubieCube::after(&s).unwrap(),
            cube,
            "turning pieces matches turning stickers"
        );
        assert!(cube.then(&cube.inverse()).is_solved());
    }
}

#[test]
fn slices_wide_turns_and_rotations_obey_their_identities() {
    let same = |a: &str, b: &str| {
        assert_eq!(
            Facelets::after(&parse(a).unwrap()),
            Facelets::after(&parse(b).unwrap()),
            "{a} = {b}"
        )
    };
    same("M", "R L' x'");
    same("E", "U D' y'");
    same("S", "F' B z");
    same("r", "R M'");
    same("Rw", "r");
    same("u", "U E'");
    same("f", "F S");
    same("x", "R M' L'");
    same("y", "U E' D'");
    same("z", "F S B'");
    same("[R, U]", "R U R' U'");
}

#[test]
fn the_group_numbers() {
    let g = json("group.json");
    assert_eq!(
        positions_3x3().to_string(),
        g["positions_3x3"].as_str().unwrap()
    );
    assert_eq!(
        positions_2x2().to_string(),
        g["positions_2x2_fixed_corner"].as_str().unwrap()
    );
}

#[test]
fn order_two_ways() {
    // the order from the 54 stickers and the order from the piece cycles are computed independently
    let r = json("scrambles.json");
    let mut seqs: Vec<String> = vec![
        "R".into(),
        "R U".into(),
        "R U R' U'".into(),
        "R U2 D' B D'".into(),
        "F R U' R' U' R U R' F' R U R' U' R' F R F'".into(),
    ];
    seqs.extend(
        r.as_array()
            .unwrap()
            .iter()
            .take(40)
            .map(|c| c["scramble"].as_str().unwrap().to_string()),
    );
    for s in seqs {
        let m = parse(&s).unwrap();
        let o = order(&m);
        assert_eq!(cycles(&m).unwrap().order(), o, "{s}");
        // repeating it o times returns home, and no proper divisor of o does
        let rep: Vec<_> = (0..o).flat_map(|_| m.iter().copied()).collect();
        assert!(Facelets::after(&rep).is_solved(), "{s}");
        for d in (1..o).filter(|d| o % d == 0) {
            let part: Vec<_> = (0..d).flat_map(|_| m.iter().copied()).collect();
            assert!(!Facelets::after(&part).is_solved(), "{s} returns after {d}");
        }
    }
    assert_eq!(format(&parse("R U").unwrap()), "R U");
}
