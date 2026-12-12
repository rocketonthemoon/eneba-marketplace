// Package auth handles Google sign-in (golang.org/x/oauth2 with PKCE and a
// nonce), Postgres-backed sessions, and the middleware that identifies the
// caller on protected routes (US-1.x).
package auth
