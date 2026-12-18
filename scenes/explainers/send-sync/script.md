# Can this Rust value cross a thread boundary?

- **Reader:** a Rust programmer puzzled by an error when moving a shared pointer into a thread.
- **Answer:** Arc<T> is Send only when T is both Send and Sync
- **Changed condition:** the wrapper (Arc<T>, Mutex<T> or Arc<Mutex<T>>) and the T inside it (i32, Cell<i32> or Rc<i32>). The built type lands in a different quadrant, and the last step says which thread API accepts it: Arc<Cell<i32>> rebuilds the refused opening, Arc<Mutex<Cell<i32>>> (the default) crosses both ways, and anything holding Rc<i32> crosses neither.
- **Reader's own work:** choose which closures can carry Cell by value or by reference, then predict how Arc changes those answers. Change the wrapper and compare moving x with sharing &x.
- **Checked against:** rustc. The model's rule table transcribes the impl lines of the Rust 1.99.1 standard library, and `model.test.ts` reads it against those lines and holds the nine selected type/wrapper combinations and the single types to a table of rustc 1.99.1's answers (compiled once in the `rust:1.99.1-slim` image). The same test compiles the opening program and the model's claims, including the check questions' Rc<Mutex<i32>> and Arc<MutexGuard<i32>>, with whichever rustc is on PATH; those two are outside the frozen 1.99.1 table. `answers.ts` computes the check answers from the model.
- **Grounding:** live: rustc, compiling the model’s claims; the table is rustc 1.99.1’s
- **Leaves out:** it is not a general trait solver: lifetime bounds, arbitrary generic types, unsafe implementations, other wrappers and other thread APIs are outside the model. The spawn and scope comparison isolates Send and Sync; a complete program must meet each API's other bounds too. MutexGuard's restriction is for platforms that need the locking thread to unlock, not a claim that every operating system requires it.

## Check yourself

1. Take a plain Cell<i32> c, with no Arc. Does thread::spawn(move || c.set(1)) compile? Does a scoped thread that borrows &c?
   The move compiles: it hands the whole Cell to the new thread, and Cell<i32> is Send. The borrow is refused: the scoped thread would share c with its parent through &c, and Cell<i32> is not Sync.
2. Mutex made Cell<i32> safe to share. Does Rc<Mutex<i32>> cross to another thread?
   No. Rc’s plain owner count is the problem, not the value inside, so Rc<T> is neither Send nor Sync whatever T is, and Rc<Mutex<i32>> is neither Send nor Sync.
3. Is Arc<MutexGuard<i32>> Send?
   No. Arc needs T to be both Send and Sync, and MutexGuard<i32> is Sync but not Send, so Arc<MutexGuard<i32>> is neither.

## Why this explainer

Arc protects ownership accounting. It does nothing to coordinate access to the Cell inside it. Keep the value fixed and change the wrapper. Then test the difference between transferring ownership and sending a shared reference.
