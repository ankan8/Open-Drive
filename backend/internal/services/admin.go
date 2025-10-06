package services

import "gorm.io/gorm"

func AdminListFiles(db *gorm.DB, f FileFilter, limit, offset int) ([]FileRow, int64, error) {
	return ListFiles(db, f, limit, offset)
}
