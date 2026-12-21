# @bmoor/stats

Statistics functions. Right now that's only Pearson correlation.

## Where it fits

Depends on `@bmoor/error`. It's meant for analysis on top of the compute and graph
packages, such as checking whether a feature tracks an outcome.

## Usage

```ts
import {pearsonCorrelation} from '@bmoor/stats';

pearsonCorrelation([1, 2, 3, 4], [2, 4, 6, 8]); // 1
pearsonCorrelation([1, 2, 3], [3, 2, 1]); // -1
pearsonCorrelation([1], [2]); // NaN, it needs at least two points
```

Arrays of different lengths throw a `BM_STATS_LENGTH_MISMATCH` error.
