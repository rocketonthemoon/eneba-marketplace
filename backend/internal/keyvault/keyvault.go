package keyvault

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"errors"
	"fmt"
)

const (
	secretSize = 32 // AES-256 and the HMAC key
	nonceSize  = 12 // GCM standard nonce
	idSize     = 16 // a UUID
)

// ErrDecrypt is the only error Decrypt returns. It never says why (tampered,
// moved to another row, unknown version), and never includes the data.
var ErrDecrypt = errors.New("keyvault: cannot decrypt key")

// Config holds the secrets (specification/operations.md §1). PreviousSecret
// is set only during a rotation; it decrypts ciphertexts of Version-1.
type Config struct {
	Secret         []byte
	Version        byte
	PreviousSecret []byte
	HashSecret     []byte
}

// Vault encrypts, decrypts and hashes digital keys.
type Vault struct {
	version byte
	aeads   map[byte]cipher.AEAD
	hashKey []byte
}

// New checks the secrets and prepares the ciphers. Its errors name the
// problem, never a secret.
func New(c Config) (*Vault, error) {
	if len(c.Secret) != secretSize {
		return nil, fmt.Errorf("keyvault: encryption secret must be %d bytes", secretSize)
	}
	if len(c.HashSecret) != secretSize {
		return nil, fmt.Errorf("keyvault: hash secret must be %d bytes", secretSize)
	}
	if hmac.Equal(c.Secret, c.HashSecret) {
		return nil, errors.New("keyvault: hash secret must differ from the encryption secret")
	}
	if c.Version == 0 {
		return nil, errors.New("keyvault: version must be 1 to 255")
	}
	v := &Vault{version: c.Version, aeads: map[byte]cipher.AEAD{}, hashKey: bytes.Clone(c.HashSecret)}
	if err := v.add(c.Version, c.Secret); err != nil {
		return nil, err
	}
	if c.PreviousSecret != nil {
		if c.Version < 2 {
			return nil, errors.New("keyvault: a previous secret needs version 2 or more (it decrypts version-1)")
		}
		if len(c.PreviousSecret) != secretSize {
			return nil, fmt.Errorf("keyvault: previous secret must be %d bytes", secretSize)
		}
		if err := v.add(c.Version-1, c.PreviousSecret); err != nil {
			return nil, err
		}
	}
	return v, nil
}

func (v *Vault) add(version byte, secret []byte) error {
	block, err := aes.NewCipher(secret)
	if err != nil {
		return fmt.Errorf("keyvault: %w", err)
	}
	aead, err := cipher.NewGCM(block)
	if err != nil {
		return fmt.Errorf("keyvault: %w", err)
	}
	v.aeads[version] = aead
	return nil
}

// aad binds a ciphertext to its row: key id ‖ product id. A ciphertext copied
// onto another key or product fails to decrypt (ER column notes).
func aad(keyID, productID [idSize]byte) []byte {
	out := make([]byte, 0, 2*idSize)
	out = append(out, keyID[:]...)
	return append(out, productID[:]...)
}

// Encrypt returns [version][12-byte random nonce][AES-256-GCM ciphertext+tag]
// for the key with the given row id and product id.
func (v *Vault) Encrypt(code string, keyID, productID [idSize]byte) ([]byte, error) {
	aead := v.aeads[v.version]
	out := make([]byte, 1+nonceSize, 1+nonceSize+len(code)+aead.Overhead())
	out[0] = v.version
	if _, err := rand.Read(out[1:]); err != nil {
		return nil, fmt.Errorf("keyvault: nonce: %w", err)
	}
	return aead.Seal(out, out[1:1+nonceSize], []byte(code), aad(keyID, productID)), nil
}

// Decrypt reverses Encrypt. Plaintext is returned to the caller only; the
// vault never caches or stores it (edge case 6.2).
func (v *Vault) Decrypt(ciphertext []byte, keyID, productID [idSize]byte) (string, error) {
	if len(ciphertext) < 1+nonceSize {
		return "", ErrDecrypt
	}
	aead, ok := v.aeads[ciphertext[0]]
	if !ok {
		return "", ErrDecrypt
	}
	plain, err := aead.Open(nil, ciphertext[1:1+nonceSize], ciphertext[1+nonceSize:], aad(keyID, productID))
	if err != nil {
		return "", ErrDecrypt
	}
	return string(plain), nil
}

// Hash returns HMAC-SHA256 of the code with the hash secret. The same code
// always gives the same hash, so UNIQUE (key_hash) blocks duplicate uploads.
func (v *Vault) Hash(code string) []byte {
	mac := hmac.New(sha256.New, v.hashKey)
	mac.Write([]byte(code))
	return mac.Sum(nil)
}
