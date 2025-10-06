package services

import (
	"errors"

	"gorm.io/gorm"
)

var ErrForbidden = errors.New("forbidden")

func isOwner(db *gorm.DB, fileID, requesterID string) (bool, error) {
	var cnt int64
	if err := db.Raw(`SELECT COUNT(*) FROM files WHERE id = ? AND owner_id = ?`, fileID, requesterID).Scan(&cnt).Error; err != nil {
		return false, err
	}
	return cnt > 0, nil
}

func IsOwner(db *gorm.DB, fileID, requesterID string) (bool, error) {
	return isOwner(db, fileID, requesterID)
}

func HasAccess(db *gorm.DB, fileID, requesterID string) (bool, error) {
	var cnt int64
	if err := db.Raw(`SELECT COUNT(*) FROM file_access WHERE file_id = ? AND user_id = ?`, fileID, requesterID).Scan(&cnt).Error; err != nil {
		return false, err
	}
	return cnt > 0, nil
}

func GrantAccess(db *gorm.DB, fileID, userID string, ownerOrAdmin bool) error {
	if !ownerOrAdmin {
		return ErrForbidden
	}
	return db.Exec(`
		INSERT INTO file_access (file_id, user_id) VALUES (?, ?)
		ON CONFLICT (file_id, user_id) DO NOTHING
	`, fileID, userID).Error
}

func RevokeAccess(db *gorm.DB, fileID, userID string, ownerOrAdmin bool) error {
	if !ownerOrAdmin {
		return ErrForbidden
	}
	return db.Exec(`DELETE FROM file_access WHERE file_id = ? AND user_id = ?`, fileID, userID).Error
}
