package services

import (
	"strings"
	"time"

	"github.com/lib/pq"
	"gorm.io/gorm"
)

type FileRow struct {
	ID            string
	Filename      string
	DeclaredMime  *string
	OwnerID       string
	Size          int64
	CreatedAt     time.Time
	ContentID     string
	Mime          string
	RefCount      int64
	DownloadCount int64
}

type FileFilter struct {
	OwnerID             *string
	OwnerLike           *string
	Filename            *string
	Mime                *string
	SizeMin             *int
	SizeMax             *int
	DateFrom            *time.Time
	DateTo              *time.Time
	TagsAny             []string
	OwnedOrAccessibleBy *string 

	FolderID *string
}

func ListFiles(db *gorm.DB, f FileFilter, limit, offset int) ([]FileRow, int64, error) {
	base := `
		FROM files f
		JOIN contents c ON c.id = f.content_id
		WHERE 1=1
	`
	var where []string
	var args []any

	if f.OwnerID != nil && *f.OwnerID != "" {
		where = append(where, "AND f.owner_id = ?")
		args = append(args, *f.OwnerID)
	}

	if f.OwnerLike != nil && *f.OwnerLike != "" {
		where = append(where, "AND f.owner_id ILIKE ?")
		args = append(args, "%"+*f.OwnerLike+"%")
	}

	if f.FolderID != nil && *f.FolderID != "" {
		where = append(where, "AND f.folder_id = ?")
		args = append(args, *f.FolderID)
	}

	if f.OwnedOrAccessibleBy != nil && *f.OwnedOrAccessibleBy != "" {
		where = append(where, `
			AND (
				f.owner_id = ?
				-- OR f.visibility = 'public'  -- <== include this only if you want everyone to see public files
				OR EXISTS (
					SELECT 1 FROM file_access fa
					WHERE fa.file_id = f.id AND fa.user_id = ?
				)
			)
		`)
		args = append(args, *f.OwnedOrAccessibleBy, *f.OwnedOrAccessibleBy)
	}

	if f.Filename != nil && *f.Filename != "" {
		where = append(where, "AND f.filename ILIKE ?")
		args = append(args, "%"+*f.Filename+"%")
	}
	if f.Mime != nil && *f.Mime != "" {
		where = append(where, "AND c.mime = ?")
		args = append(args, *f.Mime)
	}
	if f.SizeMin != nil {
		where = append(where, "AND f.size >= ?")
		args = append(args, *f.SizeMin)
	}
	if f.SizeMax != nil {
		where = append(where, "AND f.size <= ?")
		args = append(args, *f.SizeMax)
	}
	if f.DateFrom != nil {
		where = append(where, "AND f.created_at >= ?")
		args = append(args, *f.DateFrom)
	}
	if f.DateTo != nil {
		where = append(where, "AND f.created_at <= ?")
		args = append(args, *f.DateTo)
	}

	if len(f.TagsAny) > 0 {
		where = append(where, "AND EXISTS (SELECT 1 FROM file_tags t WHERE t.file_id = f.id AND t.tag = ANY(?::text[]))")
		args = append(args, pq.Array(f.TagsAny))
	}

	whereSQL := strings.Join(where, " ")

	var total int64
	countSQL := "SELECT COUNT(*) " + base + " " + whereSQL
	if err := db.Raw(countSQL, args...).Scan(&total).Error; err != nil {
		return nil, 0, err
	}

	listSQL := `
		SELECT
		  f.id, f.filename, f.declared_mime, f.owner_id, f.size, f.created_at,
		  f.content_id, c.mime, c.ref_count, COALESCE(f.download_count, 0) AS download_count
	` + base + " " + whereSQL + " ORDER BY f.created_at DESC LIMIT ? OFFSET ?"

	argsList := append(args, limit, offset)
	var rows []FileRow
	if err := db.Raw(listSQL, argsList...).Scan(&rows).Error; err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}