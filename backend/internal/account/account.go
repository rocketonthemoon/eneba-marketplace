package account

import (
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/auth"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/database"
	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/platform/httpserver"
)

// CodeUsernameTaken: another buyer has the username, in any letter case
// (api-contracts.md "Account", edge case 7.1).
const CodeUsernameTaken = "USERNAME_TAKEN"

// MaxFullNameLength is the longest full name, in characters.
const MaxFullNameLength = 100

var usernamePattern = regexp.MustCompile(`^[a-z0-9_]{3,30}$`)

// Service serves the account endpoints.
type Service struct {
	pool   *pgxpool.Pool
	logger *slog.Logger
}

// New returns the service. A nil logger means slog.Default().
func New(pool *pgxpool.Pool, logger *slog.Logger) *Service {
	if logger == nil {
		logger = slog.Default()
	}
	return &Service{pool: pool, logger: logger}
}

// Register mounts the account routes. guard must answer 401 unless a user
// is signed in (auth.Authenticate around auth.RequireUser).
func (s *Service) Register(rt *httpserver.Router, guard func(http.Handler) http.Handler) {
	rt.Handle("GET /api/account", guard(http.HandlerFunc(s.show)))
	rt.Handle("PATCH /api/account", guard(http.HandlerFunc(s.update)))
}

// show returns the signed-in buyer (US-6.1). The auth middleware has just
// read the row for this request, so there is nothing more to look up.
func (s *Service) show(w http.ResponseWriter, r *http.Request) {
	user, _ := auth.UserFrom(r.Context())
	httpserver.WriteJSON(w, http.StatusOK, map[string]any{"user": user})
}

// changes is a valid PATCH body: nil means "leave as it is".
type changes struct {
	fullName *string
	username *string
	language *string
}

// update saves the fields sent (US-6.2, US-6.3). The unique index on
// lower(username) decides who gets a name, so two buyers racing for it
// can't both win (edge case 7.1).
func (s *Service) update(w http.ResponseWriter, r *http.Request) {
	user, _ := auth.UserFrom(r.Context())
	var body map[string]json.RawMessage
	if !httpserver.DecodeJSON(w, r, &body) {
		return
	}
	c, bad := parseChanges(body)
	if len(bad) > 0 {
		httpserver.WriteError(w, r, http.StatusBadRequest, httpserver.CodeValidationFailed, badFields(bad))
		return
	}

	conn, err := database.Acquire(r.Context(), s.pool)
	if errors.Is(err, database.ErrBusy) {
		httpserver.WriteError(w, r, http.StatusServiceUnavailable, httpserver.CodeServiceUnavailable, nil)
		return
	}
	if err != nil {
		s.fail(w, r, err)
		return
	}
	defer conn.Release()

	updated, err := save(r, conn, user.ID, c)
	var pgErr *pgconn.PgError
	switch {
	case errors.As(err, &pgErr) && pgErr.Code == "23505" && pgErr.ConstraintName == "users_username_lower_key":
		// unique_violation on the lower(username) index: the name is taken
		httpserver.WriteError(w, r, http.StatusConflict, CodeUsernameTaken, nil)
	case err != nil:
		s.fail(w, r, err)
	default:
		httpserver.WriteJSON(w, http.StatusOK, map[string]any{"user": updated})
	}
}

func save(r *http.Request, conn *pgxpool.Conn, userID uuid.UUID, c changes) (auth.User, error) {
	var u auth.User
	err := conn.QueryRow(r.Context(), `
		UPDATE users SET
			full_name = COALESCE($2::text, full_name),
			username  = COALESCE($3::text, username),
			language  = COALESCE($4::text, language)
		WHERE id = $1
		RETURNING id, email, username, full_name, avatar_url, language, created_at`,
		userID, c.fullName, c.username, c.language).
		Scan(&u.ID, &u.Email, &u.Username, &u.FullName, &u.AvatarURL, &u.Language, &u.CreatedAt)
	if err != nil {
		return auth.User{}, fmt.Errorf("update account: %w", err)
	}
	return u, nil
}

// parseChanges reads the fields the buyer may change and lists every bad
// one. email, avatarUrl and anything else are ignored: they come from
// Google or are not the buyer's to set.
func parseChanges(body map[string]json.RawMessage) (changes, []string) {
	var c changes
	var bad []string
	if raw, ok := body["fullName"]; ok {
		if v, ok := text(raw); ok && validFullName(strings.TrimSpace(v)) {
			name := strings.TrimSpace(v)
			c.fullName = &name
		} else {
			bad = append(bad, "fullName")
		}
	}
	if raw, ok := body["username"]; ok {
		if v, ok := text(raw); ok && usernamePattern.MatchString(v) {
			c.username = &v
		} else {
			bad = append(bad, "username")
		}
	}
	if raw, ok := body["language"]; ok {
		if v, ok := text(raw); ok && (v == "en" || v == "lt") {
			c.language = &v
		} else {
			bad = append(bad, "language")
		}
	}
	slices.Sort(bad)
	return c, bad
}

// text reads a JSON string. null, numbers and the like are not one: there
// is no way to clear a field.
func text(raw json.RawMessage) (string, bool) {
	var v *string
	if err := json.Unmarshal(raw, &v); err != nil || v == nil {
		return "", false
	}
	return *v, true
}

// validFullName: 1–100 characters, no HTML (no < or >), no control
// characters such as newlines, and no invisible format characters such as
// a right-to-left override or a zero-width space, which can make one name
// look like another (US-6.2, edge case 7.1).
func validFullName(name string) bool {
	if n := utf8.RuneCountInString(name); n < 1 || n > MaxFullNameLength {
		return false
	}
	return !strings.ContainsFunc(name, func(r rune) bool {
		return r == '<' || r == '>' || unicode.IsControl(r) || unicode.Is(unicode.Cf, r)
	})
}

// badFields is the VALIDATION_FAILED details (api-conventions.md §2).
func badFields(names []string) map[string]any {
	fields := make([]map[string]string, len(names))
	for i, name := range names {
		fields[i] = map[string]string{"field": name, "reason": "format"}
	}
	return map[string]any{"fields": fields}
}

func (s *Service) fail(w http.ResponseWriter, r *http.Request, err error) {
	if r.Context().Err() == nil {
		s.logger.Error("account request failed", "error", err, "requestId", httpserver.RequestID(r))
	}
	httpserver.WriteError(w, r, http.StatusInternalServerError, httpserver.CodeInternal, nil)
}
