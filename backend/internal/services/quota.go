package services

import "gorm.io/gorm"

func UserUsageBytes(db *gorm.DB, ownerID string) (int64, error) {
	var bytes int64
	err := db.Raw(`
		SELECT COALESCE(SUM(c.size), 0) as bytes
		FROM contents c
		WHERE c.id IN (
			SELECT DISTINCT content_id FROM files WHERE owner_id = ?
		)
	`, ownerID).Scan(&bytes).Error
	return bytes, err
}
