# @bmoor/modeling-services

Serves `@bmoor/modeling` services over GraphQL: it writes the schema and the resolvers
for you.

## Where it fits

The top of the data modeling family. It depends on `@bmoor/modeling` (services and the
environment), `@bmoor/schema` and `@bmoor/context`. Mounted relationships become nested
fields, and their resolvers load the related records through the other model's service.

## Usage

Start from an `EnvironmentContext` with your services added (see `@bmoor/modeling`),
then name the queries to expose:

```ts
import {Graphql} from '@bmoor/modeling-services';

const graphql = new Graphql(env, {
	query: {
		authors: {
			schema: 'author',
		},
		author: {
			schema: 'author',
			single: true,
		},
		authorsNamed: {
			schema: 'author',
			filters: ['name'], // optional args, each one an eq filter
		},
	},
});

graphql.toString();
// type author {
// 	id: ID!
// 	name: String!
// 	createdAt: Float
// }
// type Query {
// 	authors(id: String!): [author]
// 	author(id: String!): author
// 	authorsNamed(id: String!, name: String): [author]
// }

const resolvers = graphql.toResolvers(); // {Query: {authors, author}, ...}
```

A mount can sit on a nested path (`info.parent`). Its field shows up on the nested type
(`authorInfo`), and its resolver still joins from the whole record. It can also sit in a
list (`items[].parent`): each item joins with its own values. If a join value is missing
nothing is read, and the mount comes back as `null` or `[]`. A join field that's a list joins
on any of its values.

Mounts are read in batches. A list of 100 authors with their posts is two reads, one for the
authors and one for all of the posts. Only calls with the same GraphQL context object share a
read, so build a new one for each request. A mount with an action (like a
limit) is read once per parent, since it has to run on the results of one parent.

Mounts can have filters too, fields of the other model that become optional args:

```ts
const graphql = new Graphql(env, {
	query: {
		authors: {schema: 'author'},
	},
	mounts: {
		author: {
			'author-posts': {filters: ['status']}, // by relationship reference
		},
	},
});
// type author {
// 	posts(status: String): [post]
// }
```

Filters work the same on queries and mounts. Leave one off and it doesn't filter, null finds
what has no value, and a list (`tags: ["a", "b"]`) matches records with any of the values.
A list that's stored as one
value, by a converter, has to match as a whole. Mounts with the same filters still share a read.

A model with an `external` structure is served in that shape: only its external fields
show up, under their external paths and types. Arguments keep the field's reference as
their name and take external values. Joins run on the model's own values, so a join field
doesn't have to be external.

Pass the two to your GraphQL server, for example
`new ApolloServer({typeDefs: graphql.toString(), resolvers})`. Scalars GraphQL
doesn't have are declared for you, once each. `object` and `json` fields use `scalar JSON`,
which passes any value through and can't be queried into. Timestamps and
dates are a `String`, like `"2024-01-02T00:00:00.000Z"`, in results and in filters. Use `customTypes` to declare
others that only your own types use.

The resolvers don't build a security context. Whatever your server puts in the GraphQL
context is handed to the services as their `ServiceContextInterface`, so build it there
from the request:

```ts
await startStandaloneServer(server, {
	context: async ({req}) => buildSecurityContext(req), // your app's code
});
```
