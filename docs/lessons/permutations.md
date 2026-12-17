# Permutations: the math inside every turn

A Rubik's Cube is a machine for rearranging things. Every turn picks up some stickers and puts them down somewhere else, and a scramble is nothing more than many rearrangements stacked on top of each other. Mathematicians call a rearrangement a **permutation**. Once you can read a permutation, the cube stops being a mystery box: you can see why an algorithm works, why some positions are impossible, and why repeating a move always brings the cube home.

This lesson is the text behind Cubeology's Permutations tab. Every number in it is computed by `cube-core` (`crates/cube-core/src/perm.rs` and `group.rs`) and checked in `crates/cube-core/tests/permutations.rs`, so the page can never quote a number the code does not produce.

## The core ideas

**1. A move is a rearrangement.** A quarter turn of the right face moves 20 stickers and leaves the other 34 alone. Written as a permutation, it is five loops of four: each sticker in a loop steps to the next spot, and the last steps back to the first.

**2. Cycles tell you what a sequence really does.** Any rearrangement, however long the move sequence behind it, breaks into separate loops called cycles. A sequence that moves three corners in a loop and touches nothing else is a "3-cycle," and that one fact tells a solver everything they need: where to use it and what it will not disturb.

**3. Order: why repetition always comes home.** Repeat any sequence enough times and the cube returns to where it started. The number of repeats is the sequence's *order*, and it is the least common multiple of its cycle lengths.

| Sequence | Order (computed) |
|---|---|
| R | 4 |
| R U R' U' | 6 |
| R U | 105 |
| R U2 D' B D' | 1,260 |

So if you do R U over and over, the cube is solved again on the 105th repeat, and not one repeat sooner.

**4. Parity: why some positions are impossible.** Every rearrangement is either *even* or *odd*: it can be built from an even or an odd number of swaps, never both. A face turn moves one loop of four corners and one loop of four edges, so it changes the parity of the corners and the parity of the edges together. That means on a real cube, corner parity and edge parity always match. A cube with exactly two edges swapped breaks that rule, which is why no sequence of turns will ever fix it (you would have to take the cube apart). Cubeology's Enter your cube checker uses exactly this rule to explain why a sticker pattern cannot be solved.

**5. Commutators: how cubers invent algorithms.** If A and B are move sequences, the commutator A B A' B' (written `[A, B]`) does A, does B, undoes A, and undoes B. When A and B overlap in only one piece, almost everything cancels out. For example, `[R' D' R, U]` (that is, R' D' R U R' D R U') moves exactly three corners and nothing else. Many algorithms, including the A-perm, are built this way. Once you understand commutators, you can make your own algorithms instead of memorizing them.

**6. Counting.** The number of ways to arrange n things is n! ("n factorial"). The cube's count combines the arrangements of its corners and edges with their twists and flips, then divides out what parity forbids: 43,252,003,274,489,856,000 positions, all computed from those rules in `group.rs`.

## Why this matters off the cube

The same few ideas (rearrangements, cycles, order, parity, and counting) show up wherever things get shuffled, ordered, scheduled, or checked. Most items below are interactive in the Permutations tab, backed by the functions named in parentheses.

**Shuffling cards** (`riffle`). A perfect "out-shuffle" cuts a 52-card deck exactly in half and interleaves the halves, keeping the top card on top. It is a permutation of order 8: eight perfect out-shuffles put the deck back in its original order. The "in-shuffle" (top card moves to second) has order 52. Magicians use this; so do people studying how many real shuffles it takes to truly mix a deck.

**Gift exchanges** (`derangements`). In a Secret Santa draw, the bad outcome is someone drawing their own name. Arrangements where nothing stays in place are called derangements. With 10 people, 1,334,961 of the 3,628,800 possible draws give no one their own name, about 37 percent. As the group grows, that share settles near 1/e (about 0.368), so a little over a third of random draws work on the first try, however big the office party is.

**Planning routes and schedules** (`factorial`). Ten delivery stops can be visited in 3,628,800 different orders, and the count multiplies with every stop you add. That explosion is why route planners, airline schedulers, and sports leagues cannot simply try every order and must rely on smarter methods. Seeing n! grow on screen makes the point quickly.

**Catching typos** (`isbn10_valid`, `isbn13_valid`). The most common data-entry mistake is swapping two neighboring digits. The ISBN-10 check digit uses weights 10 down to 1 and a prime modulus (11), and the tests prove it catches every swap of two different neighbors. ISBN-13 uses weights 1 and 3 with modulus 10, and it misses a swap of neighbors that differ by 5. Other check digits, such as the one at the end of a credit card number, make design trade-offs of their own, and the same swap test shows what each one can miss.

**Sliding puzzles** (`fifteen_solvable`). In the classic 15 puzzle, every slide swaps the blank with a neighbor, so it flips the parity of the arrangement. That makes exactly half of all arrangements unsolvable, and a two-line parity test tells you which half you are holding. This is the same argument that rules out a cube with two swapped edges.

**Secret codes.** A transposition cipher rearranges the letters of a message, and the wartime Enigma machine's rotors each applied a fixed permutation of the alphabet. Modern ciphers still mix data with carefully designed permutations at every round. Knowing that a permutation can always be undone by its inverse explains why decryption is possible at all.

**Rankings and votes.** A ranked ballot is a permutation of the candidates. Methods such as the Borda count turn many permutations into one result, and the same mathematics underlies sports power rankings and search results.

**Testing whether a result is chance.** A permutation test shuffles the labels on data (for example, which students got the new lesson and which did not) thousands of times to see how often chance alone produces a difference as large as the real one. It is one of the most honest tools in statistics because it assumes so little.

## How the page teaches it

1. **See it.** Type a sequence and watch its loops drawn as arrows on the unfolded cube.
2. **Predict it.** Before repeating a sequence, guess its order; then let the cube count the repeats.
3. **Break it.** Swap two edges and read the parity explanation, here or in Enter your cube.
4. **Build it.** Assemble a commutator from two short sequences and watch everything but three pieces cancel.
5. **Take it elsewhere.** Shuffle a virtual deck eight times, run a Secret Santa draw, count the orders of a route, swap two digits in an ISBN, and test a sliding puzzle.
