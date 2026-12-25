bmoor-united - Help your code do more
==================================================

I'm working on getting bmoor ported over to a typescript monorepo.  While I am doing this, I don't recommend using the library.

### Add new package
```
npm init -w ./packages/js/<new package name>
```

Then copy `tsconfig.json`, `tsconfig.build.json` and the `main` / `types` / `exports` /
`files` / `scripts` fields from an existing package. Packages compile `src/` to ESM in
`dist/`, which is what gets published. Inside the repo, the `bmoor-source` export
condition (set in the root `tsconfig.json` and `.mocharc.cjs`) points sibling packages at
their `src/`, so tests and type-checks don't need a build first.

## How the packages fit together

The arrows point from a package to the packages it depends on. This map comes from the
`@bmoor/*` imports in each package's `src/` (spec files left out). A dotted `types` arrow
means only types are imported.

```mermaid
graph BT
    subgraph foundation [Foundation: no internal deps]
        error["@bmoor/error"]
        compare["@bmoor/compare"]
        compiler["@bmoor/compiler"]
        index["@bmoor/index"]
        timing["@bmoor/timing"]
        viz["@bmoor/viz"]
    end

    object["@bmoor/object"] --> compare & error
    context["@bmoor/context"] --> error
    stats["@bmoor/stats"] --> error
    streaming["@bmoor/streaming"] -.dev.-> timing

    config["@bmoor/config"] --> error & object
    string["@bmoor/string"] --> object
    path["@bmoor/path"] --> compare & compiler & object
    compute["@bmoor/compute"] --> context & index

    logging["@bmoor/logging"] --> config & error
    schema["@bmoor/schema"] --> compare & error & object & path & string
    graph["@bmoor/graph"] --> compute & context & object

    modeling["@bmoor/modeling"] --> compiler & context & object & path & schema
    graphCompute["@bmoor/graph-compute"] --> compute & context & graph & index

    modelingServices["@bmoor/modeling-services"] --> context & error & modeling & schema
    adapterMemory["@bmoor/adapter-memory"] --> context & error & modeling & path
    adapterFile["@bmoor/adapter-file"] --> adapterMemory & context & error & modeling & path
    adapterSql["@bmoor/adapter-sql"] --> context & error & modeling
    adapterMongo["@bmoor/adapter-mongo"] --> context & error & modeling & path
    adapterS3["@bmoor/adapter-s3"] --> adapterFile & modeling

    modelingViz["@bmoor/modeling-viz"] --> viz
    modelingViz -.types.-> modeling & schema
    graphViz["@bmoor/graph-viz"] --> viz
    graphViz -.types.-> graph & graphCompute

    studio["apps/studio"] --> adapterFile & context & error & graphCompute & graphViz & modeling & modelingServices & modelingViz & schema & viz
    nfl["skunk_works/nfl_analysis"] --> compute & context & graph & graphCompute
```

### Layered view

Each layer depends only on the layers below it.

```
Layer 7   apps/studio (app)   adapter-s3
Layer 6   skunk_works/nfl_analysis (app)   adapter-file
Layer 5   modeling-services   adapter-memory   adapter-sql   adapter-mongo
          modeling-viz   graph-viz (only types from layers 3 and 4)
Layer 4   modeling        graph-compute
Layer 3   schema          graph          logging
Layer 2   path            compute        config        string
Layer 1   object          context        stats         streaming (timing in tests only)
Layer 0   error   compare   compiler   index   timing   viz
```

### The families

**Core utilities.** Everything else builds on these.

```
@bmoor/error         error types used across the repo
@bmoor/compare       comparison functions
@bmoor/object        object helpers                    ← compare, error
@bmoor/string        formatting and case conversion    ← object
@bmoor/config        configuration objects             ← error, object
@bmoor/logging       logging                           ← config, error
@bmoor/context       request/execution context         ← error
@bmoor/timing        pause/timing helpers
@bmoor/streaming     stream transforms (batch, parallel, stringify)
@bmoor/stats         statistics (pearson correlation)  ← error
```

**Data modeling.** Describing, validating and serving data structures.

```
@bmoor/compiler              tokenizer + expression compiler
└── @bmoor/path              path parsing and mapping                ← compare, compiler, object
    └── @bmoor/schema        schemas, fields, validation, builders  ← compare, error, object, path, string
        └── @bmoor/modeling  models built on schemas                ← compiler, context, object, path, schema
            ├── @bmoor/modeling-services                            ← context, error, modeling, schema
            ├── @bmoor/adapter-sql       postgres and sqlite       ← context, error, modeling
            ├── @bmoor/adapter-mongo     mongo collections         ← context, error, modeling, path
            └── @bmoor/adapter-memory    in-memory storage         ← context, error, modeling, path
                └── @bmoor/adapter-file  json / csv / parquet  ← adapter-memory, context, error, modeling, path
                    └── @bmoor/adapter-s3  the same files in s3 ← adapter-file, modeling
```

**Compute and graphs.** Calculating over series of data and graphs of entities.

```
@bmoor/index                 indexes of data
└── @bmoor/compute           series/datum computation          ← context, index
    └── @bmoor/graph         graphs of objects                 ← compute, context, object
        └── @bmoor/graph-compute   intervals + graph execution ← compute, context, graph, index
            └── skunk_works/nfl_analysis (app)                 ← compute, context, graph, graph-compute
```

**UI.** React components, they take the json of the families above.

```
@bmoor/viz                   layout, tables, forms, node-link canvas
├── @bmoor/modeling-viz      schema diagram + model editor     ← viz, types of modeling and schema
└── @bmoor/graph-viz         graphs, intervals, features       ← viz, types of graph and graph-compute
    └── apps/studio (app)    all of it together: server + UI, see its README
```

### Outside the workspace

| Location | What it is |
| --- | --- |
| `packages/python/modeling` | Python modeling pipeline (orchestrator, components, actors) on PyTorch. It does not depend on any JS package. |
| `packages/python/pytorch` | Pinned PyTorch requirements for the Python code. |
| `packages/python/logger.py` | Shared Python logger, with the level set by the `VERBOSE` or `LOGGING` environment variable. |
| `skunk_works/nfl_analysis` | Experimental app built on the compute/graph family. |
| `skunk_works/nfl_crawler` | Experimental data crawler. It does not use any `@bmoor/*` package. |
| `todo/bmoor-compute-football` | Parked package. It imports `@bmoor/compute` and a removed `@bmoor/interval` (now part of `@bmoor/graph-compute`). |
