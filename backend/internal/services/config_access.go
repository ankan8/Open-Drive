package services

import "balkanid-vault/internal/config"

var cfg *config.Config

func SetConfig(c *config.Config) { cfg = c }
func GetConfig() *config.Config  { return cfg }
