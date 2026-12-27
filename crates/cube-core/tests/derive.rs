//! The derivations behind the lessons: every line is computed twice, by two different routes, and says whether they agree.
#![cfg(feature = "json")]

use cube_core::derive::{derive, order_from_turns, Part, KINDS};
use cube_core::{api, group};
use serde_json::json;

fn value(kind: &str, line: &str, name: &str) -> String {
    let lines = derive(kind).unwrap();
    let line = lines
        .iter()
        .find(|l| l.id == line)
        .unwrap_or_else(|| panic!("{kind} has no line {line}"));
    line.values[name].clone()
}

#[test]
fn every_line_holds_and_has_a_value() {
    for kind in KINDS {
        let lines = derive(kind).unwrap();
        assert!(lines.len() >= 3, "{kind}");
        for l in lines {
            assert!(l.holds, "{kind}: {} does not hold: {:?}", l.id, l.values);
            assert!(!l.values.is_empty(), "{kind}: {}", l.id);
            assert!(
                l.check.len() > 20,
                "{kind}: {} says how it was checked",
                l.id
            );
        }
    }
}

#[test]
fn the_total_agrees_with_the_2x2_count() {
    let total: u128 = value("corner-positions", "total", "total").parse().unwrap();
    assert_eq!(total, group::positions_2x2() * 24);
}

/// 43,252,003,274,489,856,000 is the count everyone quotes; here it is counted from the six turns alone.
#[test]
fn counting_from_the_turns_gives_the_famous_number() {
    assert_eq!(order_from_turns(Part::Whole), 43_252_003_274_489_856_000);
    assert_eq!(order_from_turns(Part::Whole), group::positions_3x3());
    assert_eq!(
        value("cube-positions", "total", "total"),
        "43252003274489856000"
    );
}

#[test]
fn one_cube_in_twelve_put_together_at_random_can_be_solved() {
    assert_eq!(value("one-in-twelve", "odds", "odds"), "12");
}

#[test]
fn some_positions_need_eighteen_turns() {
    /* the counts of positions first reached after 1, 2, and 3 face turns are published (OEIS A080601) */
    assert_eq!(value("eighteen-turns", "one", "one"), "18");
    assert_eq!(value("eighteen-turns", "two", "two"), "243");
    assert_eq!(value("eighteen-turns", "rule", "three"), "3240");
    let within: u128 = value("eighteen-turns", "seventeen", "within")
        .parse()
        .unwrap();
    assert!(within < group::positions_3x3());
}

#[test]
fn an_unknown_kind_is_refused_in_words() {
    let a = api::call("derive", r#"{"kind": "nonsense"}"#);
    assert_eq!(a["ok"], json!(false));
    let error = a["error"].as_str().unwrap();
    assert!(
        error.contains("nonsense") && error.contains("corner-positions"),
        "{error}"
    );
    assert_eq!(api::call("derive", "")["ok"], json!(false));
}

#[test]
fn derive_is_in_the_list_of_questions() {
    assert!(api::QUESTIONS.contains(&"derive"));
    let a = api::call("derive", r#"{"kind": "corner-positions"}"#);
    assert_eq!(a["ok"], json!(true));
    assert_eq!(a["lines"][0]["id"], json!("places"));
    assert_eq!(a["lines"][0]["values"]["places"], json!("40320"));
    assert_eq!(a["lines"][0]["holds"], json!(true));
}
