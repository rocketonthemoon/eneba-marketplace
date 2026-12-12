package storage

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

// The "get-vanilla" case of the AWS Signature Version 4 test suite
// (docs.aws.amazon.com, "Signature Version 4 test suite"). If this matches,
// the canonical request, string to sign and signing key are all right.
func TestSignMatchesAWSTestVector(t *testing.T) {
	req, err := http.NewRequest(http.MethodGet, "https://example.amazonaws.com/", nil)
	if err != nil {
		t.Fatal(err)
	}
	when := time.Date(2015, 8, 30, 12, 36, 0, 0, time.UTC)
	emptyHash := sha256.Sum256(nil)

	sign(req, hex.EncodeToString(emptyHash[:]), credentials{
		accessKeyID:     "AKIDEXAMPLE",
		secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
		region:          "us-east-1",
		service:         "service",
	}, when)

	want := "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, " +
		"SignedHeaders=host;x-amz-date, " +
		"Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31"
	if got := req.Header.Get("Authorization"); got != want {
		t.Fatalf("Authorization =\n %s\nwant\n %s", got, want)
	}
	if got := req.Header.Get("X-Amz-Date"); got != "20150830T123600Z" {
		t.Fatalf("X-Amz-Date = %q", got)
	}
}

func TestEndpoint(t *testing.T) {
	if got := Endpoint("0123456789abcdef0123456789abcdef"); got != "https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com" {
		t.Fatalf("Endpoint = %q", got)
	}
}

func TestNewRejectsBadConfig(t *testing.T) {
	good := Config{Endpoint: "https://x.r2.cloudflarestorage.com", Bucket: "covers", AccessKeyID: "id", SecretAccessKey: "secret"}
	tests := []struct {
		name   string
		change func(*Config)
	}{
		{"no endpoint", func(c *Config) { c.Endpoint = "" }},
		{"endpoint with a path", func(c *Config) { c.Endpoint = "https://x.example/path" }},
		{"endpoint not http", func(c *Config) { c.Endpoint = "ftp://x.example" }},
		{"no bucket", func(c *Config) { c.Bucket = "" }},
		{"bucket with a slash", func(c *Config) { c.Bucket = "a/b" }},
		{"no access key", func(c *Config) { c.AccessKeyID = "" }},
		{"no secret", func(c *Config) { c.SecretAccessKey = "" }},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			c := good
			tt.change(&c)
			if _, err := New(c); err == nil {
				t.Fatal("New accepted a bad config")
			}
		})
	}
	if _, err := New(good); err != nil {
		t.Fatalf("New(good) = %v", err)
	}
}

// fakeR2 is an in-memory bucket that, like R2, refuses any request whose
// signature doesn't match the one it computes itself.
type fakeR2 struct {
	t      *testing.T
	bucket string
	creds  credentials

	mu      sync.Mutex
	objects map[string]object
	puts    int
}

type object struct {
	body                     []byte
	contentType, cacheHeader string
}

func (f *fakeR2) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if !f.validSignature(r) {
		http.Error(w, "SignatureDoesNotMatch", http.StatusForbidden)
		return
	}
	key, ok := strings.CutPrefix(r.URL.Path, "/"+f.bucket+"/")
	if !ok {
		http.Error(w, "NoSuchBucket", http.StatusNotFound)
		return
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	switch r.Method {
	case http.MethodHead:
		if _, ok := f.objects[key]; !ok {
			w.WriteHeader(http.StatusNotFound)
		}
	case http.MethodPut:
		body, err := io.ReadAll(r.Body)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		sum := sha256.Sum256(body)
		if r.Header.Get("X-Amz-Content-Sha256") != hex.EncodeToString(sum[:]) {
			http.Error(w, "XAmzContentSHA256Mismatch", http.StatusBadRequest)
			return
		}
		f.objects[key] = object{body, r.Header.Get("Content-Type"), r.Header.Get("Cache-Control")}
		f.puts++
	default:
		w.WriteHeader(http.StatusMethodNotAllowed)
	}
}

func (f *fakeR2) validSignature(r *http.Request) bool {
	when, err := time.Parse(amzDateFormat, r.Header.Get("X-Amz-Date"))
	if err != nil {
		return false
	}
	copyReq, err := http.NewRequest(r.Method, "http://"+r.Host+r.URL.RequestURI(), nil)
	if err != nil {
		return false
	}
	for _, name := range []string{"Content-Type", "Cache-Control", "X-Amz-Content-Sha256"} {
		if v := r.Header.Get(name); v != "" {
			copyReq.Header.Set(name, v)
		}
	}
	sign(copyReq, r.Header.Get("X-Amz-Content-Sha256"), f.creds, when)
	return copyReq.Header.Get("Authorization") == r.Header.Get("Authorization")
}

func newFake(t *testing.T) (*fakeR2, *Client) {
	t.Helper()
	fake := &fakeR2{
		t: t, bucket: "covers", objects: map[string]object{},
		creds: credentials{accessKeyID: "test-id", secretAccessKey: "test-secret", region: region, service: service},
	}
	srv := httptest.NewServer(fake)
	t.Cleanup(srv.Close)

	c, err := New(Config{Endpoint: srv.URL, Bucket: "covers", AccessKeyID: "test-id", SecretAccessKey: "test-secret"})
	if err != nil {
		t.Fatal(err)
	}
	return fake, c
}

func TestPutThenExists(t *testing.T) {
	fake, c := newFake(t)
	ctx := context.Background()

	if ok, err := c.Exists(ctx, "covers/a.png"); err != nil || ok {
		t.Fatalf("Exists before Put = %v, %v; want false, nil", ok, err)
	}
	body := []byte("\x89PNG fake")
	if err := c.Put(ctx, "covers/a.png", "image/png", body); err != nil {
		t.Fatalf("Put = %v", err)
	}
	if ok, err := c.Exists(ctx, "covers/a.png"); err != nil || !ok {
		t.Fatalf("Exists after Put = %v, %v; want true, nil", ok, err)
	}

	got := fake.objects["covers/a.png"]
	if !bytes.Equal(got.body, body) || got.contentType != "image/png" || got.cacheHeader == "" {
		t.Fatalf("stored %+v", got)
	}
}

func TestWrongSecretIsRefusedAndNotEchoed(t *testing.T) {
	_, good := newFake(t)
	bad := *good
	bad.creds.secretAccessKey = "wrong-secret-value"

	err := bad.Put(context.Background(), "covers/a.png", "image/png", []byte("x"))
	if err == nil {
		t.Fatal("Put with a wrong secret succeeded")
	}
	if strings.Contains(err.Error(), "wrong-secret-value") || strings.Contains(err.Error(), "Signature=") {
		t.Fatalf("error leaks credentials: %v", err)
	}
	if _, err := bad.Exists(context.Background(), "covers/a.png"); err == nil {
		t.Fatal("Exists with a wrong secret succeeded")
	}
}

func TestRejectsBadKeys(t *testing.T) {
	_, c := newFake(t)
	for _, key := range []string{"", "/abs.png", "a/../b.png", "a b.png"} {
		if err := c.Put(context.Background(), key, "image/png", []byte("x")); err == nil {
			t.Errorf("Put(%q) succeeded", key)
		}
	}
}
