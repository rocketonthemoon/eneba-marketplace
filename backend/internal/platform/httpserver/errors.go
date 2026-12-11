package httpserver

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
)

// Error codes the platform itself writes (api-conventions.md §2). Feature
// packages define their own next to their handlers.
const (
	CodeValidationFailed   = "VALIDATION_FAILED"
	CodeOriginNotAllowed   = "ORIGIN_NOT_ALLOWED"
	CodeNotFound           = "NOT_FOUND"
	CodeMethodNotAllowed   = "METHOD_NOT_ALLOWED"
	CodePayloadTooLarge    = "PAYLOAD_TOO_LARGE"
	CodeRateLimited        = "RATE_LIMITED"
	CodeInternal           = "INTERNAL"
	CodeServiceUnavailable = "SERVICE_UNAVAILABLE"
)

type errorBody struct {
	Error errorFields `json:"error"`
}

type errorFields struct {
	Code      string `json:"code"`
	RequestID string `json:"requestId"`
	Details   any    `json:"details,omitempty"`
}

// WriteError writes the one error shape every non-2xx response uses.
// details must be machine-readable only; the backend never sends user-facing text.
func WriteError(w http.ResponseWriter, r *http.Request, status int, code string, details any) {
	WriteJSON(w, status, errorBody{Error: errorFields{
		Code:      code,
		RequestID: RequestID(r),
		Details:   details,
	}})
}

// WriteJSON writes v as a JSON response.
func WriteJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v) // the client went away; nothing left to do
}

// DecodeJSON reads one JSON value from the body into v. On failure it writes
// the error response (400 VALIDATION_FAILED, or 413 PAYLOAD_TOO_LARGE) and
// returns false, so a handler just returns.
func DecodeJSON(w http.ResponseWriter, r *http.Request, v any) bool {
	dec := json.NewDecoder(r.Body)
	err := dec.Decode(v)
	if err == nil && dec.Decode(&struct{}{}) != io.EOF {
		err = errors.New("trailing data after the JSON value")
	}
	if err == nil {
		return true
	}
	if _, ok := errors.AsType[*http.MaxBytesError](err); ok {
		WriteError(w, r, http.StatusRequestEntityTooLarge, CodePayloadTooLarge, nil)
		return false
	}
	WriteError(w, r, http.StatusBadRequest, CodeValidationFailed, nil)
	return false
}
