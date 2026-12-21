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
// }

const resolvers = graphql.toResolvers(); // {Query: {authors, author}, ...}
```

Pass the two to your GraphQL server, for example
`new ApolloServer({typeDefs: graphql.toString(), resolvers})`. Use `customTypes` to
declare extra scalars such as `Date`.

The resolvers don't build a security context. Whatever your server puts in the GraphQL
context is handed to the services as their `ServiceContextInterface`, so build it there
from the request:

```ts
await startStandaloneServer(server, {
	context: async ({req}) => buildSecurityContext(req), // your app's code
});
```
