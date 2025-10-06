package services

import (
	"errors"
	"fmt"
	"io"
	"mime"
	"os"
	"strings"
	"time"

	"balkanid-vault/internal/storage"
	"balkanid-vault/internal/utils"
	"gorm.io/gorm"
)

type UploadResult struct {
	FileID   string
	Hash     string
	Mime     string
	Size     int64
	Deduped  bool
	Uploaded time.Time
}

var ErrMimeMismatch = errors.New("declared MIME does not match sniffed MIME")

func mimeAllowed(list []string, m string) bool {
	m = strings.ToLower(m)
	for _, a := range list {
		if m == a {
		 return true
		}
	}
	return false
}

func HandleUploadStream(db *gorm.DB, ownerID, filename, declaredMime string, data io.Reader, userQuotaBytes int64) (*UploadResult, error) {
	now := time.Now()

	//1)stream → temp file 
	tmp, err := os.CreateTemp("", "upload-*")
	if err != nil {
		return nil, fmt.Errorf("create temp: %w", err)
	}
	tmpPath := tmp.Name()

	size, copyErr := io.Copy(tmp, data)
	closeErr := tmp.Close()
	if copyErr != nil {
		_ = os.Remove(tmpPath)
		return nil, fmt.Errorf("write temp: %w", copyErr)
	}
	if closeErr != nil {
		_ = os.Remove(tmpPath)
		return nil, fmt.Errorf("close temp: %w", closeErr)
	}

	//2)sniff MIME and compare
	sniffed, err := utils.DetectMime(tmpPath)
	if err != nil {
		_ = os.Remove(tmpPath)
		return nil, fmt.Errorf("sniff mime: %w", err)
	}

	//allow-list(from config)
	if c := GetConfig(); c != nil && len(c.AllowedMIMEs) > 0 {
		if !mimeAllowed(c.AllowedMIMEs, strings.ToLower(sniffed)) {
			_ = os.Remove(tmpPath)
			return nil, fmt.Errorf("blocked MIME type: %s (allowed: %v)", sniffed, c.AllowedMIMEs)
		}
	}

	//optional declared vs sniffed strict match
	if declaredMime != "" {
		declaredType, _, _ := mime.ParseMediaType(declaredMime)
		sniffedType, _, _ := mime.ParseMediaType(sniffed)
		if declaredType == "" {
			declaredType = declaredMime
		}
		if sniffedType == "" {
			sniffedType = sniffed
		}
		if strings.ToLower(declaredType) != strings.ToLower(sniffedType) {
			_ = os.Remove(tmpPath)
			return nil, ErrMimeMismatch
		}
	}

	//3)hash content for dedup
	hash, err := utils.HashFile(tmpPath)
	if err != nil {
		_ = os.Remove(tmpPath)
		return nil, fmt.Errorf("hash: %w", err)
	}
	dest := storage.GetFilePath(hash)

	//4)quota check (dedup-aware)
	var contentExists int64
	if err := db.Table("contents").Where("id = ?", hash).Count(&contentExists).Error; err != nil {
		_ = os.Remove(tmpPath)
		return nil, err
	}
	var userHasContent int64
	if err := db.Raw(`SELECT COUNT(*) FROM files WHERE owner_id = ? AND content_id = ?`, ownerID, hash).Scan(&userHasContent).Error; err != nil {
		_ = os.Remove(tmpPath)
		return nil, err
	}
	additionalBytes := int64(0)
	if !(contentExists > 0 && userHasContent > 0) {
		additionalBytes = size
	}

	usage, err := UserUsageBytes(db, ownerID)
	if err != nil {
		_ = os.Remove(tmpPath)
		return nil, err
	}
	if usage+additionalBytes > userQuotaBytes {
		_ = os.Remove(tmpPath)
		return nil, fmt.Errorf("quota exceeded: usage=%d, add=%d, quota=%d", usage, additionalBytes, userQuotaBytes)
	}

	//5)ensure blob exists on disk + update contents table
	deduped := contentExists > 0
	if deduped {
		if _, err := os.Stat(dest); os.IsNotExist(err) {
			if err := os.MkdirAll(storage.BasePath, 0o755); err != nil {
				_ = os.Remove(tmpPath)
				return nil, err
			}
			if err := os.Rename(tmpPath, dest); err != nil {
				in, e1 := os.Open(tmpPath)
				if e1 != nil {
					_ = os.Remove(tmpPath)
					return nil, e1
				}
				out, e2 := os.Create(dest)
				if e2 != nil {
					_ = in.Close()
					_ = os.Remove(tmpPath)
					return nil, e2
				}
				_, e3 := io.Copy(out, in)
				_ = out.Close()
				_ = in.Close()
				_ = os.Remove(tmpPath)
				if e3 != nil {
					return nil, e3
				}
			}
		} else {
			_ = os.Remove(tmpPath)
		}
		if err := db.Exec(`UPDATE contents SET ref_count = ref_count + 1 WHERE id = ?`, hash).Error; err != nil {
			return nil, err
		}
	} else {
		if err := os.MkdirAll(storage.BasePath, 0o755); err != nil {
			_ = os.Remove(tmpPath)
			return nil, err
		}
		if err := os.Rename(tmpPath, dest); err != nil {
			in, e1 := os.Open(tmpPath)
			if e1 != nil {
				_ = os.Remove(tmpPath)
				return nil, e1
			}
			out, e2 := os.Create(dest)
			if e2 != nil {
				_ = in.Close()
				_ = os.Remove(tmpPath)
				return nil, e2
			}
			_, e3 := io.Copy(out, in)
			_ = out.Close()
			_ = in.Close()
			_ = os.Remove(tmpPath)
			if e3 != nil {
				return nil, e3
			}
		}
		if err := db.Exec(
			`INSERT INTO contents (id, size, mime, ref_count, created_at) VALUES (?, ?, ?, 1, NOW())`,
			hash, size, sniffed,
		).Error; err != nil {
			return nil, err
		}
	}

	//6)insert file row
	fileID := fmt.Sprintf("file_%d", now.UnixNano())
	if err := db.Exec(
		`INSERT INTO files (id, filename, declared_mime, content_id, owner_id, size, created_at)
		 VALUES (?, ?, ?, ?, ?, ?, NOW())`,
		fileID, filename, declaredMime, hash, ownerID, size,
	).Error; err != nil {
		return nil, err
	}

	return &UploadResult{
		FileID:   fileID,
		Hash:     hash,
		Mime:     sniffed,
		Size:     size,
		Deduped:  deduped,
		Uploaded: now,
	}, nil
}
