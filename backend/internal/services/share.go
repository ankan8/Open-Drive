package services

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"database/sql"
	"fmt"

	"gorm.io/gorm"
)

var ErrNotOwner = errors.New("only the owner can perform this action")
var ErrFileNotFound = errors.New("file not found")

func randomToken(n int) (string, error) {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func ShareFilePublic(db *gorm.DB, fileID, requesterID string) (id, visibility, token string, err error) {
    // verify owner
    var ownerID string
    if err = db.Raw(`SELECT owner_id FROM files WHERE id = ?`, fileID).Scan(&ownerID).Error; err != nil {
        return "", "", "", err
    }
    if ownerID == "" {
        return "", "", "", ErrFileNotFound
    }
    if ownerID != requesterID {
        return "", "", "", ErrNotOwner
    }

    // generate or reuse existing token
    var existing sql.NullString
    if err = db.Raw(`SELECT share_token FROM files WHERE id = ?`, fileID).Scan(&existing).Error; err != nil {
        return "", "", "", err
    }
    if existing.Valid {
        token = existing.String
    } else {
        token, err = randomToken(16) 
        if err != nil {
            return "", "", "", fmt.Errorf("token: %w", err)
        }
    }

    if err = db.Exec(`UPDATE files SET visibility='public', share_token=? WHERE id=?`, token, fileID).Error; err != nil {
        return "", "", "", err
    }
    return fileID, "public", token, nil
}


func MakeFilePrivate(db *gorm.DB, fileID, requesterID string) (id, visibility string, err error) {
	var ownerID string
	if err = db.Raw(`SELECT owner_id FROM files WHERE id = ?`, fileID).Scan(&ownerID).Error; err != nil {
		return "", "", err
	}
	if ownerID == "" {
		return "", "", ErrFileNotFound
	}
	if ownerID != requesterID {
		return "", "", ErrNotOwner
	}
	if err = db.Exec(`UPDATE files SET visibility='private', share_token=NULL WHERE id=?`, fileID).Error; err != nil {
		return "", "", err
	}
	return fileID, "private", nil
}

func DeleteFile(db *gorm.DB, fileID, requesterID string) error {
	var row struct {
		OwnerID   string
		ContentID string
	}
	if err := db.Raw(`SELECT owner_id, content_id FROM files WHERE id=?`, fileID).Scan(&row).Error; err != nil {
		return err
	}
	if row.OwnerID == "" {
		return ErrFileNotFound
	}
	if row.OwnerID != requesterID {
		return ErrNotOwner
	}

	// delete file row
	if err := db.Exec(`DELETE FROM files WHERE id=?`, fileID).Error; err != nil {
		return err
	}

	var ref int64
	if err := db.Raw(`UPDATE contents SET ref_count = ref_count - 1 WHERE id=? RETURNING ref_count`, row.ContentID).Scan(&ref).Error; err != nil {
		return err
	}
	if ref <= 0 {
		
		if err := db.Exec(`DELETE FROM contents WHERE id=?`, row.ContentID).Error; err != nil {
			return err
		}
		
		_ = osRemoveBlob(row.ContentID)
	}
	return nil
}
