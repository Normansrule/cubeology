//! Every algorithm the trainer ships, checked on the cube: it keeps what it must keep, and it solves the kind of
//! case its title says. And the last layer's case counts, computed.

use std::fs;
use std::path::PathBuf;

use cube_core::lastlayer::{
    case_of, cross_solved, f2l_solved, first_layer_solved, ll_oriented, oll_cases, oll_key,
    pll_cases, pll_shape,
};
use serde_json::Value as J;

fn algs() -> Vec<(String, String, String)> {
    let p = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../tests/vectors/trainer-algs.json");
    let v: J = serde_json::from_str(&fs::read_to_string(p).unwrap()).unwrap();
    v["algs"]
        .as_array()
        .unwrap()
        .iter()
        .map(|a| {
            (
                a["title"].as_str().unwrap().to_string(),
                a["alg"].as_str().unwrap().to_string(),
                a["type"].as_str().unwrap().to_string(),
            )
        })
        .collect()
}

#[test]
fn the_last_layer_has_57_orientation_cases_and_21_permutation_cases() {
    assert_eq!(oll_cases().len(), 58, "57 cases and the solved one");
    assert_eq!(pll_cases().len(), 22, "21 cases and the solved one");
}

#[test]
fn every_trainer_algorithm_does_what_its_title_says() {
    let all = algs();
    assert_eq!(all.len(), 29);
    for (title, alg, ty) in &all {
        let c = case_of(alg).unwrap_or_else(|e| panic!("{title}: {e}"));
        match ty.as_str() {
            "oll" | "oll-edge" => {
                assert!(
                    f2l_solved(&c),
                    "{title}: {alg} disturbs the first two layers"
                );
                assert!(
                    !ll_oriented(&c),
                    "{title}: {alg} solves a case that is already oriented"
                );
                if title.contains("corners") || title.contains("Sune") {
                    assert!(
                        (0..4).all(|i| c.eo[i] == 0),
                        "{title}: a corner-orienting case should have its edges oriented already"
                    );
                }
                if ty == "oll-edge" {
                    assert!(
                        (0..4).any(|i| c.eo[i] == 1),
                        "{title}: an edge-orienting algorithm should face misoriented edges"
                    );
                }
            }
            "pll" => {
                assert!(
                    f2l_solved(&c) && ll_oriented(&c),
                    "{title}: {alg} should only permute an oriented last layer"
                );
                let s = pll_shape(&c);
                assert!(
                    !(s.corner_cycles.is_empty() && s.edge_cycles.is_empty()),
                    "{title}: solves nothing"
                );
                if title.contains("A-perm") {
                    assert_eq!(
                        (s.corner_cycles.as_slice(), s.edge_cycles.as_slice()),
                        (&[3][..], &[][..]),
                        "{title}: an A-perm cycles three corners"
                    );
                }
                if title.contains("U-perm") || title.contains("Ua") || title.contains("Ub") {
                    assert_eq!(
                        (s.corner_cycles.as_slice(), s.edge_cycles.as_slice()),
                        (&[][..], &[3][..]),
                        "{title}: a U-perm cycles three edges"
                    );
                }
                if title.contains("T-perm") {
                    assert_eq!(
                        (
                            s.corner_cycles.as_slice(),
                            s.edge_cycles.as_slice(),
                            s.diagonal_corners
                        ),
                        (&[2][..], &[2][..], false),
                        "{title}: a T-perm swaps two side-by-side corners and two edges"
                    );
                }
                if title.contains("Y-perm") {
                    assert_eq!(
                        (
                            s.corner_cycles.as_slice(),
                            s.edge_cycles.as_slice(),
                            s.diagonal_corners
                        ),
                        (&[2][..], &[2][..], true),
                        "{title}: a Y-perm swaps two diagonal corners and two edges"
                    );
                }
            }
            "f2l" => assert!(cross_solved(&c), "{title}: {alg} breaks the cross"),
            "edge" => assert!(
                first_layer_solved(&c),
                "{title}: {alg} breaks the first layer"
            ),
            _ => {}
        }
    }
}

#[test]
fn sune_and_anti_sune_are_different_cases_and_each_is_one_of_the_57() {
    let sune = oll_key(&case_of("R U R' U R U2 R'").unwrap());
    let anti = oll_key(&case_of("R U2 R' U' R U' R'").unwrap());
    assert_ne!(sune, anti);
    let cases = oll_cases();
    assert!(cases.contains(&sune) && cases.contains(&anti));
}

#[test]
fn the_21_pll_algorithms_from_the_wiki_cover_every_case_once() {
    let p = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../tests/vectors/pll.json");
    let v: J = serde_json::from_str(&fs::read_to_string(p).unwrap()).unwrap();
    let solved = cube_core::lastlayer::pll_key(&cube_core::CubieCube::SOLVED);
    let mut keys = Vec::new();
    for c in v["cases"].as_array().unwrap() {
        let (name, group, alg) = (
            c["name"].as_str().unwrap(),
            c["group"].as_str().unwrap(),
            c["alg"].as_str().unwrap(),
        );
        let cube = case_of(alg).unwrap_or_else(|e| panic!("{name}: {e}"));
        assert!(
            f2l_solved(&cube) && ll_oriented(&cube),
            "{name}: {alg} does more than permute the last layer"
        );
        let s = pll_shape(&cube);
        match group {
            "edges" => assert!(
                s.corner_cycles.is_empty() && !s.edge_cycles.is_empty(),
                "{name}: should move edges only, moves {s:?}"
            ),
            "corners" => assert!(
                s.edge_cycles.is_empty() && !s.corner_cycles.is_empty(),
                "{name}: should move corners only, moves {s:?}"
            ),
            _ => assert!(
                !s.edge_cycles.is_empty() && !s.corner_cycles.is_empty(),
                "{name}: should move corners and edges, moves {s:?}"
            ),
        }
        let k = cube_core::lastlayer::pll_key(&cube);
        assert_ne!(k, solved, "{name}: solves nothing");
        assert!(
            !keys.contains(&k),
            "{name}: the same case as an earlier algorithm"
        );
        keys.push(k);
    }
    keys.push(solved);
    keys.sort_unstable();
    assert_eq!(
        keys,
        pll_cases(),
        "together with solved, the 21 algorithms are exactly the 22 permutation cases"
    );
}

#[test]
fn the_57_oll_algorithms_from_the_wiki_cover_every_case_once() {
    let p = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../tests/vectors/oll.json");
    let v: J = serde_json::from_str(&fs::read_to_string(p).unwrap()).unwrap();
    let all = oll_cases();
    let cases = v["cases"].as_array().unwrap();
    let missing = v["missing"].as_array().unwrap();
    assert_eq!(
        cases.len() + missing.len(),
        57,
        "every case is either here or listed as missing"
    );
    assert!(
        missing.is_empty(),
        "every OLL case has a sourced algorithm since December 14, 2026"
    );
    let mut keys = Vec::new();
    for c in cases {
        let (n, name, shape, alg) = (
            c["number"].as_u64().unwrap(),
            c["name"].as_str().unwrap(),
            c["shape"].as_str().unwrap(),
            c["alg"].as_str().unwrap(),
        );
        let cube = case_of(alg).unwrap_or_else(|e| panic!("OLL {n} {name}: {e}"));
        assert!(
            f2l_solved(&cube),
            "OLL {n} {name}: {alg} disturbs the first two layers"
        );
        assert!(
            !ll_oriented(&cube),
            "OLL {n} {name}: {alg} faces a case that is already oriented"
        );
        let corners_oriented = (0..4).all(|i| cube.co[i] == 0);
        let edges_oriented = (0..4).filter(|&i| cube.eo[i] == 0).count();
        assert_eq!(
            corners_oriented,
            shape == "corners oriented",
            "OLL {n} {name}: the page's group says corners {}",
            if shape == "corners oriented" {
                "oriented"
            } else {
                "not all oriented"
            }
        );
        // The page's groups say how many top edges already face up: all four in the edges-oriented (OCLL) group, none
        // in the dot group and in OLL 20 (corners oriented, no edges), and two in every other group.
        let expected_edges = match shape {
            "edges oriented" => 4,
            "dot" => 0,
            _ if n == 20 => 0,
            _ => 2,
        };
        assert_eq!(
            edges_oriented, expected_edges,
            "OLL {n} {name}: the group {shape:?} means {expected_edges} top edges facing up"
        );
        let k = oll_key(&cube);
        assert!(all.contains(&k), "OLL {n} {name}: not one of the 57");
        assert!(
            !keys.contains(&k),
            "OLL {n} {name}: the same case as an earlier algorithm"
        );
        keys.push(k);
    }
    keys.push(oll_key(&cube_core::CubieCube::SOLVED));
    keys.sort_unstable();
    assert_eq!(
        keys, all,
        "together with solved, the 57 algorithms are exactly the 58 orientation cases"
    );
}

#[test]
fn the_trainers_seven_corner_algorithms_solve_five_of_the_seven_corner_cases() {
    // Found December 13, 2026, and checked three ways (the Python reference, the page's sticker engine, and this):
    // "OLL corners — T" solves the same case as "OLL corners — U", and "OLL corners — L" the same case as
    // "OLL corners — H". The page shows the duplicates; the two cases they miss (the real T and L, OLL 24 and 25) have
    // had sourced algorithms in oll.json since December 14, 2026.
    let corner_only = oll_cases()
        .into_iter()
        .filter(|k| k[4..].iter().all(|&e| e == 0) && k[..4].iter().any(|&c| c != 0))
        .count();
    assert_eq!(
        corner_only, 7,
        "orientation cases with every top edge already facing up"
    );
    let all = algs();
    let corners: Vec<&(String, String, String)> = all
        .iter()
        .filter(|(title, _, ty)| ty == "oll" && title.starts_with("OLL corners"))
        .collect();
    assert_eq!(corners.len(), 7);
    let key = |name: &str| {
        let (_, alg, _) = corners
            .iter()
            .find(|(title, _, _)| title.ends_with(name))
            .unwrap_or_else(|| panic!("no {name}"));
        oll_key(&case_of(alg).unwrap())
    };
    assert_eq!(
        key("— T"),
        key("— U"),
        "the trainer's T algorithm solves the U case"
    );
    assert_eq!(
        key("— L"),
        key("— H"),
        "the trainer's L algorithm solves the H case"
    );
    let mut keys: Vec<[u8; 8]> = corners
        .iter()
        .map(|(_, alg, _)| oll_key(&case_of(alg).unwrap()))
        .collect();
    keys.sort_unstable();
    keys.dedup();
    assert_eq!(keys.len(), 5);
}
