package services

import "gorm.io/gorm"

func AddTags(db *gorm.DB, fileID string, tags []string, requesterID string) error {
	
	var owner string
	if err := db.Raw(`SELECT owner_id FROM files WHERE id = ?`, fileID).Scan(&owner).Error; err != nil {
		return err
	}
	if owner == "" {
		return ErrFileNotFound
	}
	if owner != requesterID {
		return ErrNotOwner
	}

	for _, t := range tags {
		if err := db.Exec(`INSERT INTO file_tags (file_id, tag) VALUES (?, ?) ON CONFLICT DO NOTHING`, fileID, t).Error; err != nil {
			return err
		}
	}
	return nil
}

func RemoveTags(db *gorm.DB, fileID string, tags []string, requesterID string) error {
	var owner string
	if err := db.Raw(`SELECT owner_id FROM files WHERE id = ?`, fileID).Scan(&owner).Error; err != nil {
		return err
	}
	if owner == "" {
		return ErrFileNotFound
	}
	if owner != requesterID {
		return ErrNotOwner
	}
	for _, t := range tags {
		if err := db.Exec(`DELETE FROM file_tags WHERE file_id = ? AND tag = ?`, fileID, t).Error; err != nil {
			return err
		}
	}
	return nil
}
func TagsForFile(db *gorm.DB, fileID string) ([]string, error) {
	var tags []string
	if err := db.
		Table("file_tags").
		Select("tag").
		Where("file_id = ?", fileID).
		Order("tag ASC").
		Scan(&tags).Error; err != nil {
		return nil, err
	}
	return tags, nil
}

