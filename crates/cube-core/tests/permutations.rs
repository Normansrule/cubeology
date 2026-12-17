//! The numbers the permutations lesson quotes, computed: on the cube (orders, parity, a commutator), and away from it
//! (card shuffles, gift exchanges, the 15 puzzle, check digits). If a lesson number changes, it changes here first.

use cube_core::facelets::sticker_perm;
use cube_core::group;
use cube_core::perm::{
    derangements, factorial, fifteen_solvable, isbn10_check, isbn10_valid, isbn13_valid, riffle,
    Perm,
};
use cube_core::{parse, CubieCube};

fn moves(s: &str) -> Vec<cube_core::Move> {
    parse(s).unwrap()
}

fn sticker(s: &str) -> Perm {
    Perm::new(
        sticker_perm(&moves(s))
            .iter()
            .map(|&x| x as usize)
            .collect(),
    )
    .expect("a move is a rearrangement")
}

/// A small fixed random source, so the tests are the same every run.
struct Lcg(u64);
impl Lcg {
    fn next(&mut self, n: usize) -> usize {
        self.0 = self
            .0
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        ((self.0 >> 33) % n as u64) as usize
    }
}

#[test]
fn the_basic_operations() {
    let p = Perm::new(vec![2, 0, 1, 4, 3]).unwrap();
    assert_eq!(p.cycles(), vec![vec![0, 2, 1], vec![3, 4]]);
    assert_eq!(
        p.order(),
        6,
        "a 3-cycle and a swap repeat after lcm(3, 2) = 6"
    );
    assert!(
        !p.is_even(),
        "two swaps for the 3-cycle and one for the pair: three, odd"
    );
    assert_eq!(p.then(&p.inverse()), Perm::identity(5));
    assert_eq!(p.power(6), Perm::identity(5));
    assert_eq!(
        p.apply(&['a', 'b', 'c', 'd', 'e']),
        vec!['b', 'c', 'a', 'e', 'd']
    );
    assert!(Perm::new(vec![0, 0, 1]).is_none());
}

#[test]
fn on_the_cube_repeating_a_sequence_always_comes_back() {
    for (seq, n) in [
        ("R", 4),
        ("R U R' U'", 6),
        ("R U", 105),
        ("R U2 D' B D'", 1260),
    ] {
        assert_eq!(group::order(&moves(seq)), n, "{seq}");
        assert_eq!(
            sticker(seq).order(),
            n,
            "{seq}: the general permutation code agrees with the cube's"
        );
        assert_eq!(
            sticker(seq).power(n),
            Perm::identity(54),
            "{seq} done {n} times is solved"
        );
    }
}

#[test]
fn corner_and_edge_parity_always_match() {
    // a quarter turn moves 20 stickers in five 4-cycles: 15 swaps, odd as stickers; but as pieces it is one 4-cycle of
    // corners and one of edges, odd and odd, which is why corner and edge parity always match
    let r = sticker("R");
    assert_eq!(r.cycles().len(), 5);
    assert!(r.cycles().iter().all(|c| c.len() == 4));
    let mut rng = Lcg(7);
    let names = ["U", "R", "F", "D", "L", "B"];
    for _ in 0..200 {
        let seq: Vec<String> = (0..25)
            .map(|_| format!("{}{}", names[rng.next(6)], ["", "2", "'"][rng.next(3)]))
            .collect();
        let c = CubieCube::after(&moves(&seq.join(" "))).unwrap();
        let cp = Perm::new(c.cp.iter().map(|&x| x as usize).collect()).unwrap();
        let ep = Perm::new(c.ep.iter().map(|&x| x as usize).collect()).unwrap();
        assert_eq!(
            cp.is_even(),
            ep.is_even(),
            "corner and edge parity always match on a real cube"
        );
    }
}

#[test]
fn a_commutator_moves_only_three_corners() {
    let a = moves("[R' D' R, U]");
    assert_eq!(a, moves("R' D' R U R' D R U'"));
    let c = CubieCube::after(&a).unwrap();
    let corners = (0..8)
        .filter(|&i| c.cp[i] as usize != i || c.co[i] != 0)
        .count();
    let edges = (0..12)
        .filter(|&i| c.ep[i] as usize != i || c.eo[i] != 0)
        .count();
    assert_eq!((corners, edges), (3, 0));
    assert_eq!(
        sticker("[R' D' R, U]")
            .cycles()
            .iter()
            .map(Vec::len)
            .sum::<usize>(),
        9,
        "three corners, three stickers each"
    );
}

#[test]
fn counting_arrangements() {
    assert_eq!(factorial(3), Some(6));
    assert_eq!(
        factorial(10),
        Some(3_628_800),
        "ten stops can be visited in 3,628,800 orders"
    );
    // 52! (a deck of cards) is about 8 x 10^67, far past 128 bits (about 3.4 x 10^38); 34! is the last that fits
    assert_eq!(
        factorial(34).map(|f| f.to_string()),
        Some("295232799039604140847618609643520000000".to_string())
    );
    assert_eq!(factorial(35), None, "35! does not fit in 128 bits");
    assert_eq!(group::positions_3x3(), 43_252_003_274_489_856_000);
}

#[test]
fn perfect_shuffles() {
    assert_eq!(
        riffle(52, true).order(),
        8,
        "eight perfect out-shuffles restore a 52-card deck"
    );
    assert_eq!(riffle(52, false).order(), 52, "in-shuffles take 52");
    let deck: Vec<usize> = (0..52).collect();
    assert_eq!(
        riffle(52, true).apply(&deck)[0],
        0,
        "an out-shuffle keeps the top card on top"
    );
    assert_eq!(
        riffle(52, false).apply(&deck)[0],
        26,
        "an in-shuffle puts the bottom half's first card on top"
    );
}

#[test]
fn gift_exchanges() {
    assert_eq!(derangements(1), Some(0));
    assert_eq!(derangements(2), Some(1));
    assert_eq!(derangements(3), Some(2));
    assert_eq!(derangements(10), Some(1_334_961));
    let share = derangements(10).unwrap() as f64 / factorial(10).unwrap() as f64;
    assert!(
        (share - (-1f64).exp()).abs() < 1e-6,
        "about 37% of draws give no one their own name, close to 1/e: {share}"
    );
}

#[test]
fn the_fifteen_puzzle() {
    let solved: Vec<u8> = (1..=15).chain([0]).collect();
    assert_eq!(fifteen_solvable(&solved), Ok(true));
    let mut swapped = solved.clone();
    swapped.swap(13, 14);
    assert_eq!(
        fifteen_solvable(&swapped),
        Ok(false),
        "14 and 15 swapped cannot be solved"
    );
    let mut rng = Lcg(42);
    for _ in 0..100 {
        let mut t = solved.clone();
        let mut blank = 15usize;
        for _ in 0..300 {
            let (r, c) = (blank / 4, blank % 4);
            let mut next = Vec::new();
            if r > 0 {
                next.push(blank - 4);
            }
            if r < 3 {
                next.push(blank + 4);
            }
            if c > 0 {
                next.push(blank - 1);
            }
            if c < 3 {
                next.push(blank + 1);
            }
            let n = next[rng.next(next.len())];
            t.swap(blank, n);
            blank = n;
        }
        assert_eq!(
            fifteen_solvable(&t),
            Ok(true),
            "every position reached by sliding is solvable"
        );
        let (i, j) = if blank > 1 { (0, 1) } else { (14, 15) };
        t.swap(i, j);
        assert_eq!(
            fifteen_solvable(&t),
            Ok(false),
            "and one swap of two tiles makes it unsolvable"
        );
    }
    assert!(fifteen_solvable(&solved[..15]).is_err());
    let no_blank: Vec<u8> = (1..=16).collect();
    assert!(
        fifteen_solvable(&no_blank).is_err(),
        "16 is not a square's number, and there is no blank"
    );
}

#[test]
fn check_digits_catch_swaps() {
    let mut rng = Lcg(3);
    for _ in 0..2000 {
        let first9: [u8; 9] = std::array::from_fn(|_| rng.next(10) as u8);
        let mut s: Vec<char> = first9.iter().map(|&d| char::from(b'0' + d)).collect();
        s.push(isbn10_check(&first9));
        let isbn: String = s.iter().collect();
        assert!(isbn10_valid(&isbn), "{isbn}");
        for i in 0..9 {
            if s[i] != s[i + 1] {
                let mut t = s.clone();
                t.swap(i, i + 1);
                assert!(
                    !isbn10_valid(&t.iter().collect::<String>()),
                    "ISBN-10 catches every swap of neighbors: {isbn} at {i}"
                );
            }
        }
    }
    // ISBN-13 weights its digits 1, 3, 1, 3, ...: swapping neighbors a and b changes the sum by 2(a - b), a multiple of
    // 10 when they differ by 5, so that swap slips through
    let mut d: Vec<u8> = vec![9, 7, 8, 5, 0, 1, 2, 3, 4, 5, 6, 7];
    let check = (0..10).find(|&c| {
        let mut t = d.clone();
        t.push(c);
        isbn13_valid(&t.iter().map(|&x| char::from(b'0' + x)).collect::<String>())
    });
    d.push(check.expect("one check digit fits"));
    let good: String = d.iter().map(|&x| char::from(b'0' + x)).collect();
    d.swap(3, 4);
    let swapped: String = d.iter().map(|&x| char::from(b'0' + x)).collect();
    assert!(
        isbn13_valid(&good) && isbn13_valid(&swapped),
        "{good} and {swapped} both pass ISBN-13"
    );
}
