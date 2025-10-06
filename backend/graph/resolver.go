package graph

import (
	"balkanid-vault/internal/config"
	"gorm.io/gorm"
)

type Resolver struct {
	DB  *gorm.DB
	Cfg config.Config
}
