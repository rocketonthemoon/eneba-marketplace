package storage

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"sort"
	"strings"
	"time"
)

// R2 speaks the S3 API. It ignores the region, but SigV4 needs one and R2's
// documentation says "auto".
const (
	region        = "auto"
	service       = "s3"
	amzDateFormat = "20060102T150405Z"

	// cacheControl for uploaded objects. Covers are named by slug, so one can
	// change in place; a day keeps that visible without hurting the cache.
	cacheControl = "public, max-age=86400"
)

// Config holds what the client needs. The values come from the R2_*
// variables (specification/operations.md §1).
type Config struct {
	Endpoint        string // https://<account id>.r2.cloudflarestorage.com, see Endpoint
	Bucket          string
	AccessKeyID     string
	SecretAccessKey string
	HTTPClient      *http.Client     // nil means a client with a 30 s timeout
	Now             func() time.Time // nil means time.Now
}

// Client uploads and checks objects in one R2 bucket.
type Client struct {
	endpoint *url.URL
	bucket   string
	creds    credentials
	http     *http.Client
	now      func() time.Time
}

type credentials struct {
	accessKeyID, secretAccessKey, region, service string
}

// Endpoint returns the S3 API endpoint of an R2 account.
func Endpoint(accountID string) string {
	return "https://" + accountID + ".r2.cloudflarestorage.com"
}

// Bucket names follow the S3 rules R2 uses: 3–63 lowercase letters, digits
// and hyphens.
var bucketName = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$`)

// Object keys are limited to a safe set, so the signed path is the sent path.
var objectKey = regexp.MustCompile(`^[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)*$`)

// New checks the config and returns a client.
func New(c Config) (*Client, error) {
	u, err := url.Parse(c.Endpoint)
	switch {
	case c.Endpoint == "" || err != nil:
		return nil, errors.New("storage: endpoint is not a valid URL")
	case u.Scheme != "https" && u.Scheme != "http", u.Host == "", u.Path != "" && u.Path != "/", u.RawQuery != "", u.User != nil:
		return nil, errors.New("storage: endpoint must be a bare http(s) origin")
	case !bucketName.MatchString(c.Bucket):
		return nil, errors.New("storage: bucket name is not valid")
	case c.AccessKeyID == "" || c.SecretAccessKey == "":
		return nil, errors.New("storage: access key id and secret are required")
	}
	u.Path = ""

	client := c.HTTPClient
	if client == nil {
		client = &http.Client{Timeout: 30 * time.Second}
	}
	now := c.Now
	if now == nil {
		now = time.Now
	}
	return &Client{
		endpoint: u,
		bucket:   c.Bucket,
		creds:    credentials{c.AccessKeyID, c.SecretAccessKey, region, service},
		http:     client,
		now:      now,
	}, nil
}

// Exists reports whether the bucket holds key.
func (c *Client) Exists(ctx context.Context, key string) (bool, error) {
	resp, err := c.do(ctx, http.MethodHead, key, "", nil)
	if err != nil {
		return false, err
	}
	defer func() { _ = resp.Body.Close() }()
	switch resp.StatusCode {
	case http.StatusOK:
		return true, nil
	case http.StatusNotFound:
		return false, nil
	default:
		return false, fmt.Errorf("storage: HEAD %s: unexpected status %d", key, resp.StatusCode)
	}
}

// Put stores body under key, replacing any object already there.
func (c *Client) Put(ctx context.Context, key, contentType string, body []byte) error {
	resp, err := c.do(ctx, http.MethodPut, key, contentType, body)
	if err != nil {
		return err
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("storage: PUT %s: unexpected status %d", key, resp.StatusCode)
	}
	return nil
}

func (c *Client) do(ctx context.Context, method, key, contentType string, body []byte) (*http.Response, error) {
	if !objectKey.MatchString(key) || strings.Contains(key, "..") {
		return nil, fmt.Errorf("storage: object key %q is not allowed", key)
	}
	u := *c.endpoint
	u.Path = "/" + c.bucket + "/" + key

	req, err := http.NewRequestWithContext(ctx, method, u.String(), bytes.NewReader(body))
	if err != nil {
		return nil, fmt.Errorf("storage: build request: %w", err)
	}
	if method == http.MethodPut {
		req.Header.Set("Content-Type", contentType)
		req.Header.Set("Cache-Control", cacheControl)
	}
	sum := sha256.Sum256(body)
	payloadHash := hex.EncodeToString(sum[:])
	req.Header.Set("X-Amz-Content-Sha256", payloadHash)
	sign(req, payloadHash, c.creds, c.now())

	resp, err := c.http.Do(req)
	if err != nil {
		// The error names the URL, which holds no secret; the signature is in
		// a header and never printed.
		return nil, fmt.Errorf("storage: %s %s: %w", method, key, err)
	}
	if method == http.MethodHead || resp.StatusCode == http.StatusOK {
		return resp, nil
	}
	// Drain a little of the error body so the connection can be reused, but
	// don't put it in the error: R2 echoes the string it expected to sign.
	_, _ = io.CopyN(io.Discard, resp.Body, 4096)
	return resp, nil
}

// sign adds X-Amz-Date and Authorization headers using AWS Signature
// Version 4. It signs the Host header and every header already on req.
func sign(req *http.Request, payloadHash string, c credentials, when time.Time) {
	when = when.UTC()
	amzDate := when.Format(amzDateFormat)
	day := when.Format("20060102")
	req.Header.Set("X-Amz-Date", amzDate)

	headers := map[string]string{"host": req.URL.Host}
	for name, values := range req.Header {
		if strings.EqualFold(name, "Authorization") {
			continue
		}
		headers[strings.ToLower(name)] = strings.TrimSpace(strings.Join(values, ","))
	}
	names := make([]string, 0, len(headers))
	for name := range headers {
		names = append(names, name)
	}
	sort.Strings(names)

	var canonicalHeaders strings.Builder
	for _, name := range names {
		canonicalHeaders.WriteString(name + ":" + headers[name] + "\n")
	}
	signedHeaders := strings.Join(names, ";")

	canonicalRequest := strings.Join([]string{
		req.Method,
		canonicalURI(req.URL.EscapedPath()),
		req.URL.Query().Encode(), // sorted by key; our requests send no query
		canonicalHeaders.String(),
		signedHeaders,
		payloadHash,
	}, "\n")
	requestHash := sha256.Sum256([]byte(canonicalRequest))

	scope := day + "/" + c.region + "/" + c.service + "/aws4_request"
	stringToSign := "AWS4-HMAC-SHA256\n" + amzDate + "\n" + scope + "\n" + hex.EncodeToString(requestHash[:])

	key := hmacSHA256([]byte("AWS4"+c.secretAccessKey), day)
	key = hmacSHA256(key, c.region)
	key = hmacSHA256(key, c.service)
	key = hmacSHA256(key, "aws4_request")
	signature := hex.EncodeToString(hmacSHA256(key, stringToSign))

	req.Header.Set("Authorization", "AWS4-HMAC-SHA256 Credential="+c.accessKeyID+"/"+scope+
		", SignedHeaders="+signedHeaders+", Signature="+signature)
}

func canonicalURI(escapedPath string) string {
	if escapedPath == "" {
		return "/"
	}
	return escapedPath
}

func hmacSHA256(key []byte, data string) []byte {
	m := hmac.New(sha256.New, key)
	m.Write([]byte(data))
	return m.Sum(nil)
}
