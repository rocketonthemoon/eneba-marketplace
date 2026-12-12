package auth

import (
	"bytes"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"errors"
	"strings"
	"time"
)

// Google's two issuer spellings (OpenID Connect discovery document).
var googleIssuers = map[string]bool{"https://accounts.google.com": true, "accounts.google.com": true}

const (
	maxIDTokenBytes = 16 << 10
	clockSkew       = time.Minute
)

// googleClaims are the ID token fields sign-in uses.
type googleClaims struct {
	Issuer        string    `json:"iss"`
	Audience      audience  `json:"aud"`
	AuthorizedBy  string    `json:"azp"`
	Subject       string    `json:"sub"`
	Email         string    `json:"email"`
	EmailVerified flexBool  `json:"email_verified"`
	Name          string    `json:"name"`
	Picture       string    `json:"picture"`
	Expiry        jsonInt64 `json:"exp"`
	Nonce         string    `json:"nonce"`
}

var errIDToken = errors.New("auth: ID token refused")

// checkIDToken reads the ID token's claims and checks them (OpenID Connect
// Core §3.1.3.7). The signature is not checked: the token came straight
// from Google's token endpoint over TLS, in the code exchange this server
// made, which §3.1.3.7 item 6 accepts instead. Every other rule is enforced.
// Errors never include the token.
func checkIDToken(raw, clientID, wantNonce string, now time.Time) (googleClaims, error) {
	parts := strings.Split(raw, ".")
	if raw == "" || len(raw) > maxIDTokenBytes || len(parts) != 3 {
		return googleClaims{}, errIDToken
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return googleClaims{}, errIDToken
	}
	var c googleClaims
	if err := json.Unmarshal(payload, &c); err != nil {
		return googleClaims{}, errIDToken
	}

	multipleAudiences := len(c.Audience) > 1
	switch {
	case !googleIssuers[c.Issuer]:
	case !c.Audience.has(clientID):
	case (multipleAudiences || c.AuthorizedBy != "") && c.AuthorizedBy != clientID:
	case c.Expiry == 0 || !now.Before(time.Unix(int64(c.Expiry), 0).Add(clockSkew)):
	case c.Nonce == "" || subtle.ConstantTimeCompare([]byte(c.Nonce), []byte(wantNonce)) != 1:
	case c.Subject == "", c.Email == "":
	case !bool(c.EmailVerified): // an unverified email could belong to someone else
	default:
		return c, nil
	}
	return googleClaims{}, errIDToken
}

// audience is "aud": one string or a list of strings.
type audience []string

func (a *audience) UnmarshalJSON(b []byte) error {
	if bytes.HasPrefix(bytes.TrimSpace(b), []byte("[")) {
		var list []string
		if err := json.Unmarshal(b, &list); err != nil {
			return err
		}
		*a = list
		return nil
	}
	var one string
	if err := json.Unmarshal(b, &one); err != nil {
		return err
	}
	*a = audience{one}
	return nil
}

func (a audience) has(v string) bool {
	for _, x := range a {
		if x == v {
			return true
		}
	}
	return false
}

// flexBool accepts true or "true"; anything else is false.
type flexBool bool

func (f *flexBool) UnmarshalJSON(b []byte) error {
	s := string(bytes.TrimSpace(b))
	*f = flexBool(s == "true" || s == `"true"`)
	return nil
}

// jsonInt64 accepts a JSON number, with or without a fraction.
type jsonInt64 int64

func (n *jsonInt64) UnmarshalJSON(b []byte) error {
	var f float64
	if err := json.Unmarshal(b, &f); err != nil {
		return err
	}
	*n = jsonInt64(f)
	return nil
}
