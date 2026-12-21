# bmoor-united

TypeScript monorepo of `@bmoor/*` libraries in `packages/js/*` (npm workspaces + turbo).
`npm run build`, `npm test`, `npm run lint` from the root; `npm test` inside a package runs
just its mocha specs. Formatting is prettier's job (`npm run prettier`), so the rules below
only cover what prettier doesn't decide.

## Code style

Match the existing code, not general TypeScript habits.

### Control flow
- Write both branches out: `if (...) { return a; } else { return b; }`. Avoid bare guard
  clauses and early returns that skip the `else`.
- When a function builds a result over several branches, collect it in `rtn` and return
  once at the end.
- Ternaries only for tiny inline values (`info.isMany ? '[]' : ''`), never to pick between
  two calls or as the body of a return.
- Loops are `for (const x of ...)`, or `for (let i = 0, c = arr.length; i < c; i++)` when
  the index matters. `.map`, `.filter`, `.reduce((agg, v) => ...)` are fine. Don't use
  `.find`; loop and return instead.
- Order functions and class methods by call order, never alphabetically: define a
  function before anything that calls it, so code lower in a file only calls code
  above it. The constructor stays first in a class.

### Values and types
- Defaults with `||` (`root || new Node()`). Don't use `??` or `??=`.
- Optional chaining `?.` only rarely; prefer an explicit `if (x)` check.
- Casts are `<Type>value`, not `value as Type`.
- Prefer `Object.assign({}, a, b)` and `.slice(0)` over spread for copies.
- Lazy-create with `let x = map.get(k); if (!x) { x = []; map.set(k, x); }`.
- No `private` / `public` / `readonly` modifiers on class members.

### Errors
- Library errors use `create` from `@bmoor/error`:
  `throw create('short lowercase message', {code: 'BM_<PKG>_<WHAT>', context: {...}})`.
  Keep the message a static string and put the dynamic data in `context`.
- Don't throw `new Error`/`RangeError` with template-literal messages from library code.
- Validation errors are short static phrases in the existing voice: `'is required'`,
  `'is not a string'`, `'expected array'`.
- Name caught errors `ex`.

### Comments
- Short, lowercase, casual, saying why rather than what. First person is fine
  ("I assume 0 -> 15 here"). Use `// TODO:` for open questions.
- No capitalized multi-sentence paragraphs or JSDoc on new code.

## Specs (mocha + chai)
- `describe` / `it` always take `function ()` or `async function ()`, never arrows.
- The top-level describe is `'@bmoor/<pkg>'` or `'@bmoor/<pkg> :: Thing'`. Nest by the
  method or feature under test (`'::toJSON'`, `'validateSchema'`). Never by why the test
  was written (no `'bug fixes'`, `'edge cases'`, `'regression'`).
- Test names start with `'should ...'`.
- Write fixtures expanded, one key per line, even short ones. Start the object with a
  newline after `{` so prettier keeps it expanded.
- Assert with `expect(x).to.equal(...)` and `expect(x).to.deep.equal(...)`. Avoid other
  chai helpers (`to.throw`, `closeTo`, `at.most`, `instanceOf`, `to.be.a`); compare
  computed values with `.to.equal` instead.
- Test that something throws like this:

  ```ts
  let failed = false;
  try {
  	doThing();
  	// eslint-disable-next-line
  } catch (ex) {
  	failed = true;
  }

  expect(failed).to.equal(true);
  ```

- Name the result of the call under test `res`.
