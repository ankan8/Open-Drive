package services

import "gorm.io/gorm"

type Stats struct {
	OwnerID        string
	UsedBytes      int64 // deduped 
	OriginalBytes  int64 // sum of files.size per owner
	SavingsBytes   int64
	SavingsPercent float64
}

func StorageStats(db *gorm.DB, ownerID string) (Stats, error) {
	var used int64
	if err := db.Raw(`
		SELECT COALESCE(SUM(c.size),0) as bytes
		FROM contents c
		WHERE c.id IN (
			SELECT DISTINCT content_id FROM files WHERE owner_id = ?
		)
	`, ownerID).Scan(&used).Error; err != nil {
		return Stats{}, err
	}

	var original int64
	if err := db.Raw(`
		SELECT COALESCE(SUM(size),0) FROM files WHERE owner_id = ?
	`, ownerID).Scan(&original).Error; err != nil {
		return Stats{}, err
	}

	savings := original - used
	var pct float64
	if original > 0 {
		pct = float64(savings) * 100.0 / float64(original)
	}
	return Stats{
		OwnerID:        ownerID,
		UsedBytes:      used,
		OriginalBytes:  original,
		SavingsBytes:   savings,
		SavingsPercent: pct,
	}, nil
}
