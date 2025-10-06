package services

import (
	"errors"
	"fmt"
	"time"

	"gorm.io/gorm"
)

type FolderRow struct {
	ID        string
	Name      string
	OwnerID   string
	CreatedAt time.Time
}

func ListFolders(db *gorm.DB, ownerID string) ([]FolderRow, error) {
	var rows []FolderRow
	err := db.Raw(`
		SELECT id, name, owner_id, created_at
		FROM folders
		WHERE owner_id = ?
		ORDER BY created_at DESC
	`, ownerID).Scan(&rows).Error
	return rows, err
}

func CreateFolder(db *gorm.DB, name, ownerID, requesterID string, allowAdmin bool) (*FolderRow, error) {
	if requesterID != ownerID && !allowAdmin {
		return nil, errors.New("forbidden")
	}
	id := fmt.Sprintf("fld_%d", time.Now().UnixNano())
	now := time.Now()
	if err := db.Exec(`
		INSERT INTO folders (id, name, owner_id, created_at)
		VALUES (?, ?, ?, ?)
	`, id, name, ownerID, now).Error; err != nil {
		return nil, err
	}
	return &FolderRow{ID: id, Name: name, OwnerID: ownerID, CreatedAt: now}, nil
}

func RenameFolder(db *gorm.DB, folderID, name, requesterID string, allowAdmin bool) error {
	var owner string
	if err := db.Raw(`SELECT owner_id FROM folders WHERE id = ?`, folderID).Scan(&owner).Error; err != nil {
		return err
	}
	if owner == "" {
		return errors.New("folder not found")
	}
	if owner != requesterID && !allowAdmin {
		return errors.New("forbidden")
	}
	return db.Exec(`UPDATE folders SET name = ? WHERE id = ?`, name, folderID).Error
}

func DeleteFolder(db *gorm.DB, folderID, requesterID string, allowAdmin bool) error {
	var owner string
	if err := db.Raw(`SELECT owner_id FROM folders WHERE id = ?`, folderID).Scan(&owner).Error; err != nil {
		return err
	}
	if owner == "" {
		return errors.New("folder not found")
	}
	if owner != requesterID && !allowAdmin {
		return errors.New("forbidden")
	}

	if err := db.Exec(`UPDATE files SET folder_id = NULL WHERE folder_id = ?`, folderID).Error; err != nil {
		return err
	}
	return db.Exec(`DELETE FROM folders WHERE id = ?`, folderID).Error
}

func MoveFileToFolder(db *gorm.DB, fileID string, destFolderID string, requesterID string, allowAdmin bool) error {
	var fileOwner string
	if err := db.Raw(`SELECT owner_id FROM files WHERE id = ? LIMIT 1`, fileID).Scan(&fileOwner).Error; err != nil {
		return err
	}
	if fileOwner == "" {
		return errors.New("file not found")
	}
	if fileOwner != requesterID && !allowAdmin {
		return errors.New("forbidden")
	}

	if destFolderID == "" {
		return db.Exec(`UPDATE files SET folder_id = NULL WHERE id = ?`, fileID).Error
	}

	var folderOwner string
	if err := db.Raw(`SELECT owner_id FROM folders WHERE id = ?`, destFolderID).Scan(&folderOwner).Error; err != nil {
		return err
	}
	if folderOwner == "" {
		return errors.New("destination folder not found")
	}
	if folderOwner != fileOwner {
		return errors.New("folder owner mismatch")
	}

	return db.Exec(`UPDATE files SET folder_id = ? WHERE id = ?`, destFolderID, fileID).Error
}
