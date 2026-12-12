package auth

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

const (
	provider = "google"

	// Session lifetime (api-conventions.md §3): 30 days, slid forward at most
	// once a day, never past created_at + 90 days.
	sessionTTL    = 30 * 24 * time.Hour
	sessionMaxAge = 90 * 24 * time.Hour
)

var (
	errBanned     = errors.New("auth: user is banned")
	errEmailTaken = errors.New("auth: email belongs to another user")
)

// sessionHash is the sessions.id of a cookie value: only the hash is stored,
// so a database leak doesn't leak live sessions.
func sessionHash(cookieValue string) string {
	sum := sha256.Sum256([]byte(cookieValue))
	return hex.EncodeToString(sum[:])
}

// completeSignIn links the Google account to a user (creating one if the sub
// is new), deletes the browser's previous session, and creates a fresh one.
// It returns the new cookie value. All of it is one transaction.
func (s *Service) completeSignIn(ctx context.Context, c googleClaims, oldCookie string) (string, error) {
	cookie := randomToken()
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		userID, version, err := s.linkAccount(ctx, tx, c)
		if err != nil {
			return err
		}
		if oldCookie != "" {
			if _, err := tx.Exec(ctx, `DELETE FROM sessions WHERE id = $1`, sessionHash(oldCookie)); err != nil {
				return fmt.Errorf("delete previous session: %w", err)
			}
		}
		_, err = tx.Exec(ctx, `
			INSERT INTO sessions (id, user_id, session_version, expires_at)
			VALUES ($1, $2, $3, now() + make_interval(secs => $4))`,
			sessionHash(cookie), userID, version, sessionTTL.Seconds())
		if err != nil {
			return fmt.Errorf("create session: %w", err)
		}
		return nil
	})
	if err != nil {
		return "", err
	}
	return cookie, nil
}

// linkAccount finds or creates the user of a Google sub (accounts are linked
// by sub, never by email: api-conventions.md §4, edge case 1.5).
func (s *Service) linkAccount(ctx context.Context, tx pgx.Tx, c googleClaims) (uuid.UUID, int, error) {
	var (
		userID  uuid.UUID
		email   string
		version int
		banned  bool
	)
	err := tx.QueryRow(ctx, `
		SELECT u.id, u.email, u.session_version, u.banned_at IS NOT NULL
		FROM oauth_accounts a JOIN users u ON u.id = a.user_id
		WHERE a.provider = $1 AND a.provider_user_id = $2
		FOR UPDATE OF u`, provider, c.Subject).Scan(&userID, &email, &version, &banned)

	switch {
	case err == nil:
		if banned {
			return uuid.Nil, 0, errBanned
		}
		if email != c.Email {
			s.updateEmail(ctx, tx, userID, c.Email)
		}
		return userID, version, nil
	case !errors.Is(err, pgx.ErrNoRows):
		return uuid.Nil, 0, fmt.Errorf("find account: %w", err)
	}

	// A new Google account. If its email already belongs to a user, refuse:
	// merging by email is a classic account-takeover path.
	var existing uuid.UUID
	err = tx.QueryRow(ctx, `SELECT id FROM users WHERE lower(email) = lower($1)`, c.Email).Scan(&existing)
	if err == nil {
		s.logger.Warn("sign-in refused", "reason", "email_belongs_to_another_user", "existing_user_id", existing.String())
		return uuid.Nil, 0, errEmailTaken
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, 0, fmt.Errorf("check email: %w", err)
	}

	userID, err = uuid.NewV7()
	if err != nil {
		return uuid.Nil, 0, fmt.Errorf("new user id: %w", err)
	}
	err = tx.QueryRow(ctx, `
		INSERT INTO users (id, email, full_name, avatar_url)
		VALUES ($1, $2, NULLIF($3, ''), NULLIF($4, ''))
		RETURNING session_version`, userID, c.Email, c.Name, c.Picture).Scan(&version)
	if isUniqueViolation(err) {
		// Another sign-in took the email between the check and the insert.
		return uuid.Nil, 0, errEmailTaken
	}
	if err != nil {
		return uuid.Nil, 0, fmt.Errorf("create user: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO oauth_accounts (provider, provider_user_id, user_id) VALUES ($1, $2, $3)`,
		provider, c.Subject, userID); err != nil {
		return uuid.Nil, 0, fmt.Errorf("link account: %w", err)
	}
	s.logger.Info("user created", "user_id", userID.String())
	return userID, version, nil
}

// updateEmail follows a changed Google email. If another user already has
// it, the old email is kept and the case logged; sign-in still succeeds
// (edge case 1.5). A savepoint keeps a unique violation from aborting the
// sign-in transaction.
func (s *Service) updateEmail(ctx context.Context, tx pgx.Tx, userID uuid.UUID, email string) {
	err := pgx.BeginFunc(ctx, tx, func(sp pgx.Tx) error {
		_, err := sp.Exec(ctx, `UPDATE users SET email = $2 WHERE id = $1`, userID, email)
		return err
	})
	switch {
	case err == nil:
	case isUniqueViolation(err):
		s.logger.Warn("google email not updated", "reason", "email_taken", "user_id", userID.String())
	default:
		s.logger.Error("google email not updated", "user_id", userID.String(), "error", err)
	}
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}

// lookupSession returns the user of a session cookie, if every check passes
// (api-conventions.md §3): the session exists and is unexpired, it is under
// 90 days old, it carries the user's session_version, and the user isn't
// banned. It slides the expiry when the last extension is over a day old
// and the 90-day cap isn't reached yet.
func (s *Service) lookupSession(ctx context.Context, q querier, cookie string) (User, bool, error) {
	id := sessionHash(cookie)
	var (
		u     User
		slide bool
	)
	err := q.QueryRow(ctx, `
		SELECT u.id, u.email, u.username, u.full_name, u.avatar_url, u.language, u.created_at,
		       s.expires_at < now() + make_interval(secs => $2) - interval '1 day'
		         AND s.expires_at < s.created_at + make_interval(secs => $3) -- nothing left to extend at the cap
		FROM sessions s JOIN users u ON u.id = s.user_id
		WHERE s.id = $1
		  AND s.expires_at > now()
		  AND s.created_at > now() - make_interval(secs => $3)
		  AND s.session_version = u.session_version
		  AND u.banned_at IS NULL`,
		id, sessionTTL.Seconds(), sessionMaxAge.Seconds()).
		Scan(&u.ID, &u.Email, &u.Username, &u.FullName, &u.AvatarURL, &u.Language, &u.CreatedAt, &slide)
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, false, nil
	}
	if err != nil {
		return User{}, false, fmt.Errorf("look up session: %w", err)
	}
	if slide {
		if _, err := q.Exec(ctx, `
			UPDATE sessions
			SET expires_at = LEAST(now() + make_interval(secs => $2), created_at + make_interval(secs => $3))
			WHERE id = $1`, id, sessionTTL.Seconds(), sessionMaxAge.Seconds()); err != nil {
			return User{}, false, fmt.Errorf("extend session: %w", err)
		}
	}
	return u, true, nil
}

type querier interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}
