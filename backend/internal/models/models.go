package models

import "time"

type User struct {
	ID   string `gorm:"primaryKey"`
	Name string
	Role string
}

type Content struct {
	ID        string `gorm:"primaryKey"` //sha256 
	Size      int64
	Mime      string
	RefCount  int64
	CreatedAt time.Time
}

type File struct {
	ID            string `gorm:"primaryKey"` 
	Filename      string
	DeclaredMime  string
	ContentID     string
	OwnerID       string
	Tags          string 
	Visibility    string
	ShareToken    *string
	DownloadCount int64
	Size          int64
	CreatedAt     time.Time
}
