# @bmoor/timing

Timing helpers. Right now that's only `pause`.

## Where it fits

A foundation package with no dependencies. `@bmoor/streaming` uses it in its tests to
simulate slow work.

## Usage

```ts
import {pause} from '@bmoor/timing';

await pause(100); // wait 100ms
await pause(); // wait 1ms, enough to yield to the event loop
```
