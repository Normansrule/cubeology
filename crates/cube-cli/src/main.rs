//! `cubeology`: Cubeology in the terminal, and the whole app served to your own browser.
//!
//! Every answer comes from `cube_core::api`, the same code the website runs as WebAssembly.

mod serve;

use std::process::ExitCode;

use cube_core::api;
use serde_json::{json, Value};

const HELP: &str = "\
cubeology: Cubeology in the terminal, and the app in your browser

Usage:
  cubeology scramble [--seed N] [--json]    a random-state scramble: a random position, solved, and inverted
  cubeology solve FACELETS|MOVES [--json]   a short solution, by Kociemba's two-phase algorithm
  cubeology check FACELETS [--json]         can a real cube reach this pattern, and if not, why not
  cubeology order MOVES [--json]            how many repeats bring the cube home, and what moves in cycles
  cubeology serve [--port N] [--no-open]    the app at http://127.0.0.1:N/ (8133 unless you say), this computer only
  cubeology help | --version

FACELETS is the 54 stickers in Kociemba's order, U1-U9 R1-R9 F1-F9 D1-D9 L1-L9 B1-B9, each face read row by
row on the standard net (U above F). Any six characters work as colors; the centers say which is which.
MOVES is ordinary notation: R U R' U', R2, (R U)3, [R, U] for a commutator, [F: R U R'] for a conjugate,
wide turns r or Rw, slices M E S, and rotations x y z.

Exit status: 0 when it worked, 1 when the cube cannot be solved, 2 for a mistake in the command.
";

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match run(&args) {
        Ok(code) => code,
        Err(e) => {
            eprintln!("cubeology: {e}");
            ExitCode::from(2)
        }
    }
}

fn run(args: &[String]) -> Result<ExitCode, String> {
    let Some(command) = args.first() else {
        print!("{HELP}");
        return Ok(ExitCode::SUCCESS);
    };
    let rest = &args[1..];
    match command.as_str() {
        "help" | "--help" | "-h" => {
            print!("{HELP}");
            Ok(ExitCode::SUCCESS)
        }
        "version" | "--version" | "-V" => {
            println!("cubeology {}", env!("CARGO_PKG_VERSION"));
            Ok(ExitCode::SUCCESS)
        }
        "scramble" => scramble(&read_args(rest)?),
        "solve" => solve(&read_args(rest)?),
        "check" => check(&read_args(rest)?),
        "order" => order(&read_args(rest)?),
        "serve" => serve::run(rest).map(|()| ExitCode::SUCCESS),
        other => Err(format!("there is no command {other:?}; try cubeology help")),
    }
}

struct Args {
    json: bool,
    seed: Option<u64>,
    words: Vec<String>,
}

fn read_args(rest: &[String]) -> Result<Args, String> {
    let mut a = Args {
        json: false,
        seed: None,
        words: Vec::new(),
    };
    let mut i = 0;
    while i < rest.len() {
        match rest[i].as_str() {
            "--json" => a.json = true,
            "--seed" => {
                i += 1;
                let v = rest.get(i).ok_or("--seed needs a whole number")?;
                a.seed = Some(
                    v.parse()
                        .map_err(|_| format!("--seed needs a whole number, not {v:?}"))?,
                );
            }
            word => a.words.push(word.to_string()),
        }
        i += 1;
    }
    Ok(a)
}

/// A seed from the operating system's randomness (std's hash seeds) and the clock.
fn os_seed() -> u64 {
    use std::hash::{BuildHasher, Hasher};
    let mut h = std::collections::hash_map::RandomState::new().build_hasher();
    if let Ok(d) = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH) {
        h.write_u128(d.as_nanos());
    }
    h.finish()
}

fn field<'a>(v: &'a Value, key: &str) -> &'a str {
    v[key].as_str().unwrap_or("")
}

fn answered(v: &Value) -> Result<(), String> {
    if v["ok"].as_bool() == Some(true) {
        Ok(())
    } else {
        Err(field(v, "error").to_string())
    }
}

/// For --json: 0 when the question was answered and the cube (if any) is solvable, 1 otherwise.
fn print_json(v: &Value) -> ExitCode {
    println!("{v}");
    if v["ok"].as_bool() == Some(true) && v["solvable"].as_bool() != Some(false) {
        ExitCode::SUCCESS
    } else {
        ExitCode::from(1)
    }
}

fn print_verdict(v: &Value) {
    println!(
        "Not solvable ({}): {}.",
        field(v, "rule"),
        field(v, "detail")
    );
    println!("{}", field(v, "reason"));
}

fn scramble(a: &Args) -> Result<ExitCode, String> {
    let seed = a.seed.unwrap_or_else(os_seed);
    let ans = api::call("scramble", &json!({ "seed": seed.to_string() }).to_string());
    if a.json {
        return Ok(print_json(&ans));
    }
    answered(&ans)?;
    println!("{}", field(&ans, "scramble"));
    println!(
        "{} moves, to this cube: {}",
        ans["length"],
        field(&ans, "facelets")
    );
    Ok(ExitCode::SUCCESS)
}

/// One word of 54 characters is a sticker pattern; anything else is the moves that scrambled a solved cube.
fn cube_request(words: &[String]) -> Result<Value, String> {
    match words {
        [] => Err("give the cube: its 54 stickers, or the moves that scrambled it".into()),
        [one] if one.chars().count() == 54 => Ok(json!({ "facelets": one })),
        _ => Ok(json!({ "moves": words.join(" ") })),
    }
}

fn solve(a: &Args) -> Result<ExitCode, String> {
    let ans = api::call("solve", &cube_request(&a.words)?.to_string());
    if a.json {
        return Ok(print_json(&ans));
    }
    answered(&ans)?;
    if ans["solvable"].as_bool() != Some(true) {
        print_verdict(&ans);
        return Ok(ExitCode::from(1));
    }
    match ans["length"].as_u64().unwrap_or(0) {
        0 => println!("It is already solved."),
        n => println!("{}\n{n} moves", field(&ans, "solution")),
    }
    Ok(ExitCode::SUCCESS)
}

fn check(a: &Args) -> Result<ExitCode, String> {
    if a.words.is_empty() {
        return Err("give the cube's 54 stickers".into());
    }
    let ans = api::call(
        "check",
        &json!({ "facelets": a.words.join("") }).to_string(),
    );
    if a.json {
        return Ok(print_json(&ans));
    }
    answered(&ans)?;
    if ans["solvable"].as_bool() == Some(true) {
        println!("Solvable: {}.", field(&ans, "detail"));
        Ok(ExitCode::SUCCESS)
    } else {
        print_verdict(&ans);
        Ok(ExitCode::from(1))
    }
}

fn order(a: &Args) -> Result<ExitCode, String> {
    if a.words.is_empty() {
        return Err("give the moves, for example: cubeology order R U".into());
    }
    let ans = api::call(
        "analyze",
        &json!({ "moves": a.words.join(" ") }).to_string(),
    );
    if a.json {
        return Ok(print_json(&ans));
    }
    answered(&ans)?;
    let n = ans["order"].as_u64().unwrap_or(0);
    println!("{}", field(&ans, "moves"));
    println!(
        "Order {n}: do it {n} {} and the cube is back where it started.",
        if n == 1 { "time" } else { "times" }
    );
    match ans["pieces"].as_object() {
        Some(pieces) => {
            for (kind, label, change) in [("corners", "Corner", "twisted"), ("edges", "Edge", "flipped")] {
                for c in pieces.get(kind).and_then(Value::as_array).into_iter().flatten() {
                    let names: Vec<&str> = c["names"].as_array().into_iter().flatten().filter_map(Value::as_str).collect();
                    let note = if c["turn"].as_u64().unwrap_or(0) == 0 { String::new() } else { format!(", coming back {change}") };
                    println!("  {label} cycle: {}{note}", names.join(" -> "));
                }
            }
        }
        None => println!("  (Slices, wide turns, and rotations move the centers, so piece cycles are shown for face turns only.)"),
    }
    Ok(ExitCode::SUCCESS)
}
