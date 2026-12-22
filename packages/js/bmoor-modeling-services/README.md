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
list (`items[].parent`): each item joins with its own values, one read per item. If a join
value is missing nothing is read, and the mount comes back as `null` or `[]`.

A model with an `external` structure is served in that shape: only its external fields
show up, under their external paths and types. Arguments keep the field's reference as
their name and take external values. Joins run on the model's own values, so a join field
doesn't have to be external.

Pass the two to your GraphQL server, for example
`new ApolloServer({typeDefs: graphql.toString(), resolvers})`. Scalars GraphQL
doesn't have are declared for you, once each. `object` and `json` fields use `scalar JSON`,
which passes any value through and can't be queried into. Use `customTypes` to declare
others that only your own types use.

The resolvers don't build a security context. Whatever your server puts in the GraphQL
context is handed to the services as their `ServiceContextInterface`, so build it there
from the request:

```ts
await startStandaloneServer(server, {
	context: async ({req}) => buildSecurityContext(req), // your app's code
});
```
