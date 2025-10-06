// Package graph holds gqlgen-generated GraphQL types and the application's
// resolvers. The schema is defined in schema.graphql; gqlgen generates
// types under graph/generated, while hand-written resolver logic lives in
// files such as schema.resolvers.go.
//
// Keep domain/business logic in the services package; resolvers should be
// thin adapters that call into services and perform request/response mapping.
package graph