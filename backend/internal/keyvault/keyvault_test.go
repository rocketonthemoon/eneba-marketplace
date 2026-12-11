package keyvault_test

import (
	"bytes"
	"errors"
	"strings"
	"testing"

	"github.com/rocketonthemoon/eneba-marketplace/backend/internal/keyvault"
)

func secret(b byte) []byte { return bytes.Repeat([]byte{b}, 32) }

var (
	keyID     = [16]byte{1, 2, 3}
	otherKey  = [16]byte{9, 9, 9}
	productID = [16]byte{4, 5, 6}
	otherProd = [16]byte{7, 7, 7}
)

func newVault(t *testing.T, c keyvault.Config) *keyvault.Vault {
	t.Helper()
	v, err := keyvault.New(c)
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	return v
}

func current() keyvault.Config {
	return keyvault.Config{Secret: secret(1), Version: 1, HashSecret: secret(2)}
}

func TestEncrypt_RoundTripAndFormat(t *testing.T) {
	t.Parallel()
	v := newVault(t, current())
	ct, err := v.Encrypt("AAAAA-BBBBB-CCCCC", keyID, productID)
	if err != nil {
		t.Fatal(err)
	}
	// [1-byte version][12-byte nonce][17-byte code + 16-byte tag]
	if len(ct) != 1+12+17+16 || ct[0] != 1 {
		t.Fatalf("ciphertext is %d bytes with version %d, want 46 bytes with version 1", len(ct), ct[0])
	}
	if bytes.Contains(ct, []byte("AAAAA")) {
		t.Fatal("ciphertext contains the plaintext")
	}
	got, err := v.Decrypt(ct, keyID, productID)
	if err != nil || got != "AAAAA-BBBBB-CCCCC" {
		t.Fatalf("Decrypt = %q, %v", got, err)
	}
}

func TestEncrypt_FreshNonceEveryTime(t *testing.T) {
	t.Parallel()
	v := newVault(t, current())
	a, _ := v.Encrypt("same", keyID, productID)
	b, _ := v.Encrypt("same", keyID, productID)
	if bytes.Equal(a[1:13], b[1:13]) || bytes.Equal(a, b) {
		t.Fatal("two encryptions share a nonce")
	}
}

func TestDecrypt_Fails(t *testing.T) {
	t.Parallel()
	v := newVault(t, current())
	ct, _ := v.Encrypt("AAAAA-BBBBB", keyID, productID)
	flip := func(i int) []byte {
		c := bytes.Clone(ct)
		c[i] ^= 0x01
		return c
	}
	otherVersion := bytes.Clone(ct)
	otherVersion[0] = 7

	tests := []struct {
		name      string
		ct        []byte
		key, prod [16]byte
	}{
		{name: "tampered ciphertext", ct: flip(len(ct) - 1), key: keyID, prod: productID},
		{name: "tampered nonce", ct: flip(5), key: keyID, prod: productID},
		{name: "moved to another key row", ct: ct, key: otherKey, prod: productID},
		{name: "moved to another product", ct: ct, key: keyID, prod: otherProd},
		{name: "unknown version", ct: otherVersion, key: keyID, prod: productID},
		{name: "too short", ct: ct[:10], key: keyID, prod: productID},
		{name: "empty", ct: nil, key: keyID, prod: productID},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			got, err := v.Decrypt(tt.ct, tt.key, tt.prod)
			if !errors.Is(err, keyvault.ErrDecrypt) || got != "" {
				t.Fatalf("Decrypt = %q, %v; want ErrDecrypt", got, err)
			}
		})
	}
}

func TestRotation_PreviousSecretDecryptsOldVersion(t *testing.T) {
	t.Parallel()
	old := newVault(t, current()) // version 1
	oldCT, _ := old.Encrypt("OLD-KEY", keyID, productID)

	rotated := newVault(t, keyvault.Config{Secret: secret(3), Version: 2, PreviousSecret: secret(1), HashSecret: secret(2)})
	if got, err := rotated.Decrypt(oldCT, keyID, productID); err != nil || got != "OLD-KEY" {
		t.Fatalf("old ciphertext after rotation = %q, %v", got, err)
	}
	newCT, _ := rotated.Encrypt("NEW-KEY", keyID, productID)
	if newCT[0] != 2 {
		t.Fatalf("new ciphertext version = %d, want 2", newCT[0])
	}
	// Once _PREVIOUS is dropped, version 1 no longer decrypts.
	done := newVault(t, keyvault.Config{Secret: secret(3), Version: 2, HashSecret: secret(2)})
	if _, err := done.Decrypt(oldCT, keyID, productID); !errors.Is(err, keyvault.ErrDecrypt) {
		t.Fatalf("version 1 without the previous secret: err = %v, want ErrDecrypt", err)
	}
}

func TestHash(t *testing.T) {
	t.Parallel()
	v := newVault(t, current())
	a, b := v.Hash("AAAAA-BBBBB"), v.Hash("AAAAA-BBBBB")
	if len(a) != 32 || !bytes.Equal(a, b) {
		t.Fatalf("Hash is %d bytes, equal=%v; want 32 bytes, deterministic", len(a), bytes.Equal(a, b))
	}
	if bytes.Equal(a, v.Hash("AAAAA-BBBBC")) {
		t.Fatal("different codes share a hash")
	}
	other := newVault(t, keyvault.Config{Secret: secret(1), Version: 1, HashSecret: secret(5)})
	if bytes.Equal(a, other.Hash("AAAAA-BBBBB")) {
		t.Fatal("hash doesn't depend on the secret")
	}
}

func TestNew_RejectsBadConfig(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name string
		c    keyvault.Config
		want string
	}{
		{name: "short secret", c: keyvault.Config{Secret: secret(1)[:16], Version: 1, HashSecret: secret(2)}, want: "32 bytes"},
		{name: "short hash secret", c: keyvault.Config{Secret: secret(1), Version: 1, HashSecret: secret(2)[:31]}, want: "32 bytes"},
		{name: "version 0", c: keyvault.Config{Secret: secret(1), Version: 0, HashSecret: secret(2)}, want: "version"},
		{name: "previous secret at version 1", c: keyvault.Config{Secret: secret(1), Version: 1, PreviousSecret: secret(3), HashSecret: secret(2)}, want: "version"},
		{name: "short previous secret", c: keyvault.Config{Secret: secret(1), Version: 2, PreviousSecret: secret(3)[:8], HashSecret: secret(2)}, want: "32 bytes"},
		{name: "hash secret equals encryption secret", c: keyvault.Config{Secret: secret(1), Version: 1, HashSecret: secret(1)}, want: "differ"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			_, err := keyvault.New(tt.c)
			if err == nil || !strings.Contains(err.Error(), tt.want) {
				t.Fatalf("New() error = %v, want it to mention %q", err, tt.want)
			}
		})
	}
}
