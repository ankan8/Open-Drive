package services

import (
	"os"

	"balkanid-vault/internal/storage"
	"gorm.io/gorm"
)

// DeleteUser removes:
//1.ACL rows where the user was a grantee
//2.All files owned by the user and decrements content ref_counts
//3.Any contents that become orphaned 
//4.The user's folders
func DeleteUser(db *gorm.DB, userID string) error {
	if userID == "" {
		return gorm.ErrInvalidData
	}

	return db.Transaction(func(tx *gorm.DB) error {
		//1.remove ACL rows where this user was granted access
		if err := tx.Exec(`DELETE FROM file_access WHERE user_id = ?`, userID).Error; err != nil {
			return err
		}

		//2.gather all files owned by the user 
		type pair struct {
			FileID    string `gorm:"column:file_id"`
			ContentID string `gorm:"column:content_id"`
		}
		var pairs []pair
		if err := tx.Raw(`SELECT id AS file_id, content_id FROM files WHERE owner_id = ?`, userID).Scan(&pairs).Error; err != nil {
			return err
		}

		//decrement ref_count for all contents referenced by these files
		for _, p := range pairs {
			if err := tx.Exec(`UPDATE contents SET ref_count = ref_count - 1 WHERE id = ?`, p.ContentID).Error; err != nil {
				return err
			}
		}

		//delete the user's file rows
		if err := tx.Exec(`DELETE FROM files WHERE owner_id = ?`, userID).Error; err != nil {
			return err
		}

		//3.remove any truly orphaned contents 
		type orphan struct{ ID string }
		var orphans []orphan
		if err := tx.Raw(`SELECT id FROM contents WHERE ref_count <= 0`).Scan(&orphans).Error; err != nil {
			return err
		}
		for _, o := range orphans {
			var cnt int64
			if err := tx.Table("files").Where("content_id = ?", o.ID).Count(&cnt).Error; err != nil {
				return err
			}
			if cnt == 0 {
				_ = os.Remove(storage.GetFilePath(o.ID))
				if err := tx.Exec(`DELETE FROM contents WHERE id = ?`, o.ID).Error; err != nil {
					return err
				}
			}
		}

		//4.remove folders owned by this user
		if err := tx.Exec(`DELETE FROM folders WHERE owner_id = ?`, userID).Error; err != nil {
			return err
		}

		return nil
	})
}