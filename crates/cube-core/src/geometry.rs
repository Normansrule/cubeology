//! The cube's geometry, and every move as a permutation of its 54 stickers.
//!
//! Coordinates: x points right (R), y up (U), z toward the viewer (F). A sticker is a position in {-1, 0, 1}^3 and
//! the outward normal of its face. A turn rotates its layers 90 degrees clockwise as seen from its axis.

use std::sync::OnceLock;

pub type V = [i8; 3];

pub const FACES: [char; 6] = ['U', 'R', 'F', 'D', 'L', 'B'];
pub const NORMALS: [V; 6] = [
    [0, 1, 0],
    [1, 0, 0],
    [0, 0, 1],
    [0, -1, 0],
    [-1, 0, 0],
    [0, 0, -1],
];

/// Where sticker (row, col) of a face sits, reading the face as seen from outside on the standard net.
pub fn position(face: usize, r: i8, c: i8) -> V {
    match face {
        0 => [c - 1, 1, r - 1],
        1 => [1, 1 - r, 1 - c],
        2 => [c - 1, 1 - r, 1],
        3 => [c - 1, -1, 1 - r],
        4 => [-1, 1 - r, c - 1],
        _ => [1 - c, 1 - r, -1],
    }
}

pub fn cross(a: V, b: V) -> V {
    [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]
}
pub fn dot(a: V, b: V) -> i8 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
/// `v` turned a quarter clockwise as seen looking from the `axis` side.
pub fn rotate(axis: V, v: V) -> V {
    let c = cross(axis, v);
    let d = dot(axis, v);
    [
        -c[0] + axis[0] * d,
        -c[1] + axis[1] * d,
        -c[2] + axis[2] * d,
    ]
}

/// The 54 stickers as (position, normal), in Kociemba's order.
pub fn stickers() -> &'static [(V, V); 54] {
    static S: OnceLock<[(V, V); 54]> = OnceLock::new();
    S.get_or_init(|| {
        let mut s = [([0i8; 3], [0i8; 3]); 54];
        for f in 0..6 {
            for i in 0..9 {
                s[f * 9 + i] = (position(f, (i / 3) as i8, (i % 3) as i8), NORMALS[f]);
            }
        }
        s
    })
}

pub fn index_of(p: V, n: V) -> usize {
    stickers()
        .iter()
        .position(|&(q, m)| q == p && m == n)
        .expect("every rotated sticker is a sticker")
}

const L_POS: &[i8] = &[1];
const L_NEG: &[i8] = &[-1];
const L_MID: &[i8] = &[0];
const L_ALL: &[i8] = &[-1, 0, 1];
const W_POS: &[i8] = &[1, 0];
const W_NEG: &[i8] = &[-1, 0];

/// The axis a move turns about (the side it is seen from), and the layers it turns, as coordinates on that axis.
pub fn axis_and_layers(base: char) -> Option<(V, &'static [i8])> {
    let x: V = [1, 0, 0];
    let y: V = [0, 1, 0];
    let z: V = [0, 0, 1];
    let nx: V = [-1, 0, 0];
    let ny: V = [0, -1, 0];
    let nz: V = [0, 0, -1];
    Some(match base {
        'U' => (y, L_POS),
        'D' => (ny, L_NEG),
        'R' => (x, L_POS),
        'L' => (nx, L_NEG),
        'F' => (z, L_POS),
        'B' => (nz, L_NEG),
        'M' => (nx, L_MID),
        'E' => (ny, L_MID),
        'S' => (z, L_MID),
        'x' => (x, L_ALL),
        'y' => (y, L_ALL),
        'z' => (z, L_ALL),
        'u' => (y, W_POS),
        'd' => (ny, W_NEG),
        'r' => (x, W_POS),
        'l' => (nx, W_NEG),
        'f' => (z, W_POS),
        'b' => (nz, W_NEG),
        _ => return None,
    })
}

pub const BASES: &str = "URFDLBMESxyzudrlfb";

/// For a quarter turn of `base`: perm[i] is where the sticker at i goes.
pub fn quarter_perm(base: char) -> &'static [u8; 54] {
    static P: OnceLock<Vec<[u8; 54]>> = OnceLock::new();
    let all = P.get_or_init(|| {
        BASES
            .chars()
            .map(|b| {
                let (axis, layers) = axis_and_layers(b).expect("a known base");
                let k = axis.iter().position(|&a| a != 0).expect("an axis");
                let mut perm = [0u8; 54];
                for (i, &(p, n)) in stickers().iter().enumerate() {
                    perm[i] = if layers.contains(&p[k]) {
                        index_of(rotate(axis, p), rotate(axis, n)) as u8
                    } else {
                        i as u8
                    };
                }
                perm
            })
            .collect()
    });
    let i = BASES.find(base).expect("a known base");
    &all[i]
}
