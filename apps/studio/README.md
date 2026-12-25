# @bmoor/studio

Build models, look at their records, and look at graphs. It's here to use the packages the
way an app would, and isn't published.

## Running it

From the root:

```
npx turbo run build --filter=@bmoor/studio
npm start -w @bmoor/studio
```

Then open http://localhost:4600. `npm run dev -w @bmoor/studio` builds the server and
reloads the page as you change it. Build once before that, the server uses the built
packages. Changes to the server need a restart.

| Option | What |
| --- | --- |
| `--data <folder>` | where everything is saved, `apps/studio/data` by default |
| `--port <number>` | 4600 by default |
| `--open` | opens the page in your browser once it's running |

Pass them after `--`: `npm start -w @bmoor/studio -- --data ~/my-models`.

To work on models of your own without touching the example, use the script. It builds,
starts with a folder in `temp/`, which git ignores, and opens your browser (`--no-open`
if you don't want that):

```
./ci/start_studio.sh                       temp/studio, empty the first time
./ci/start_studio.sh football              temp/football
./ci/start_studio.sh ~/my-models           anything with a / is a path
./ci/start_studio.sh football --dev        the options still work, after the folder
```

## Pages

- **Models**: the schema diagram and the model editor
- **Data**: the records of a model, edited as json, with timestamps as text
- **Graphs**: import what `dump()` of `@bmoor/graph-compute` gives you
- **GraphQL**: the schema that `@bmoor/modeling-services` generates, and a place to run
  queries

## How it works

```
src/ui       React, on viz + modeling-viz + graph-viz
   │ json over http
src/server   modeling + modeling-services
   │
adapter-file
   ├── data/definitions   the models and graphs, saved through models of their own
   └── data/records       one json file per model
```

It's all json, so the models can be committed. The ones in `data` are an example.

- A model is only saved once it works together with all the others and the records it
  already has could be installed.
- A relationship to a model that isn't there is a warning, so you can add them in any
  order. A `truth` isn't, that one has to be there.
- A model can't be renamed. Removing one keeps its records, adding it again brings them
  back.
- There's no login. The server only listens on this computer and turns away requests from
  other websites, don't put it on a network.
