//! Cubeology's core for the browser, with no wasm-bindgen: a handful of plain `extern "C"` functions and one buffer
//! protocol.
//!
//! * JavaScript asks [`cube_alloc`] for `n` bytes and writes its request there: a JSON object as UTF-8.
//! * It calls a question (`cube_apply`, `cube_check`, `cube_solve`, `cube_scramble`, `cube_analyze`,
//!   `cube_recognize`, `cube_perm`, or `cube_derive`) with that pointer and `n`. The question frees the request.
//! * The question returns a pointer to its answer: four bytes of length, little-endian, then that many bytes of
//!   UTF-8 JSON. JavaScript reads it and gives it back with [`cube_free`] (the pointer, and four plus the length).
//!
//! The answers are `cube_core::api`'s, the same ones `cubeology serve` gives at `/api/<question>`. Build with
//! `cargo build --release -p cube-wasm --target wasm32-unknown-unknown`; `web/worker.js` loads the result.

use cube_core::api;

/// Reserves `len` bytes for a request and returns where they start.
#[no_mangle]
pub extern "C" fn cube_alloc(len: usize) -> *mut u8 {
    let block: Box<[u8]> = vec![0u8; len].into_boxed_slice();
    Box::into_raw(block).cast::<u8>()
}

/// Gives back a block from [`cube_alloc`] that was never passed to a question, or an answer.
///
/// # Safety
///
/// `ptr` and `len` must be a pointer and length [`cube_alloc`] returned, or an answer's pointer and four plus the
/// length it starts with; each block may be given back once.
#[no_mangle]
pub unsafe extern "C" fn cube_free(ptr: *mut u8, len: usize) {
    if !ptr.is_null() {
        drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)));
    }
}

/// Builds the solver's tables now, so the first solve does not wait for them.
#[no_mangle]
pub extern "C" fn cube_warm_up() {
    cube_core::solver::warm_up();
}

/// Reads and frees a request, answers it, and hands back the length-prefixed answer.
///
/// # Safety
///
/// As for [`cube_free`]: `ptr` and `len` must be a block from [`cube_alloc`], not given back already.
unsafe fn answer(ptr: *mut u8, len: usize, question: &str) -> *mut u8 {
    let request: Box<[u8]> = if ptr.is_null() {
        Vec::new().into_boxed_slice()
    } else {
        Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len))
    };
    let text = match std::str::from_utf8(&request) {
        Ok(input) => api::call_text(question, input),
        Err(_) => api::refusal_text("the request is not UTF-8 text"),
    };
    drop(request);
    let bytes = text.into_bytes();
    let mut out = Vec::with_capacity(4 + bytes.len());
    out.extend_from_slice(&(bytes.len() as u32).to_le_bytes());
    out.extend_from_slice(&bytes);
    Box::into_raw(out.into_boxed_slice()).cast::<u8>()
}

/// `{"facelets"?, "moves"}`: the cube after the moves.
///
/// # Safety
///
/// `ptr` and `len` must be a block from [`cube_alloc`]; it is freed here.
#[no_mangle]
pub unsafe extern "C" fn cube_apply(ptr: *mut u8, len: usize) -> *mut u8 {
    answer(ptr, len, "apply")
}

/// `{"facelets"}`: solvable or not, the rule broken, and the reason in plain words.
///
/// # Safety
///
/// `ptr` and `len` must be a block from [`cube_alloc`]; it is freed here.
#[no_mangle]
pub unsafe extern "C" fn cube_check(ptr: *mut u8, len: usize) -> *mut u8 {
    answer(ptr, len, "check")
}

/// `{"facelets"}` or `{"moves"}`: a two-phase solution.
///
/// # Safety
///
/// `ptr` and `len` must be a block from [`cube_alloc`]; it is freed here.
#[no_mangle]
pub unsafe extern "C" fn cube_solve(ptr: *mut u8, len: usize) -> *mut u8 {
    answer(ptr, len, "solve")
}

/// `{"seed"}`: a random-state scramble.
///
/// # Safety
///
/// `ptr` and `len` must be a block from [`cube_alloc`]; it is freed here.
#[no_mangle]
pub unsafe extern "C" fn cube_scramble(ptr: *mut u8, len: usize) -> *mut u8 {
    answer(ptr, len, "scramble")
}

/// `{"moves"}`: the order of a sequence and the cycles it moves pieces and stickers around.
///
/// # Safety
///
/// `ptr` and `len` must be a block from [`cube_alloc`]; it is freed here.
#[no_mangle]
pub unsafe extern "C" fn cube_analyze(ptr: *mut u8, len: usize) -> *mut u8 {
    answer(ptr, len, "analyze")
}

/// `{"facelets"}` or `{"alg"}`: the OLL or PLL case.
///
/// # Safety
///
/// `ptr` and `len` must be a block from [`cube_alloc`]; it is freed here.
#[no_mangle]
pub unsafe extern "C" fn cube_recognize(ptr: *mut u8, len: usize) -> *mut u8 {
    answer(ptr, len, "recognize")
}

/// `{"demo", ...}`: the permutations lesson's demos (riffle, derangements, factorial, fifteen, isbn, isbn10_check,
/// positions).
///
/// # Safety
///
/// `ptr` and `len` must be a block from [`cube_alloc`]; it is freed here.
#[no_mangle]
pub unsafe extern "C" fn cube_perm(ptr: *mut u8, len: usize) -> *mut u8 {
    answer(ptr, len, "perm")
}

/// `{"kind"}`: the lines of a lesson's derivation, each worked out twice.
///
/// # Safety
///
/// `ptr` and `len` must be a block from [`cube_alloc`]; it is freed here.
#[no_mangle]
pub unsafe extern "C" fn cube_derive(ptr: *mut u8, len: usize) -> *mut u8 {
    answer(ptr, len, "derive")
}

#[cfg(test)]
mod tests {
    use super::*;

    /// What JavaScript does: allocate, write, ask, read the length-prefixed answer, give it back.
    fn ask(question: unsafe extern "C" fn(*mut u8, usize) -> *mut u8, request: &str) -> String {
        let bytes = request.as_bytes();
        let ptr = cube_alloc(bytes.len());
        // SAFETY: the block is `bytes.len()` long and ours; the question takes it, and the answer is given back once.
        unsafe {
            std::ptr::copy_nonoverlapping(bytes.as_ptr(), ptr, bytes.len());
            let out = question(ptr, bytes.len());
            let mut head = [0u8; 4];
            std::ptr::copy_nonoverlapping(out, head.as_mut_ptr(), 4);
            let n = u32::from_le_bytes(head) as usize;
            let text =
                String::from_utf8(std::slice::from_raw_parts(out.add(4), n).to_vec()).unwrap();
            cube_free(out, 4 + n);
            text
        }
    }

    #[test]
    fn the_buffer_protocol_round_trips() {
        assert!(ask(
            cube_check,
            r#"{"facelets":"UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB"}"#
        )
        .contains(r#""solvable":true"#));
        assert!(ask(cube_analyze, r#"{"moves":"R U"}"#).contains(r#""order":105"#));
        assert!(
            ask(cube_apply, "").contains(r#""ok":true"#),
            "an empty request counts as {{}}"
        );
        assert!(ask(cube_perm, "{not json").contains(r#""ok":false"#));
        let free_me = cube_alloc(16);
        // SAFETY: a block from cube_alloc, given back once.
        unsafe { cube_free(free_me, 16) };
    }
}
