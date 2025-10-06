// Package tools is a build-only package that pins tool dependencies via
// blank imports (e.g., gqlgen, go/packages, go/ast, goimports). It is not
// imported by the application at runtime; its presence ensures reproducible
// tooling in go.mod for code generation and developer utilities.
package tools