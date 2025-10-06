package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
)

type Config struct {
	Port           string
	DatabaseURL    string
	AppEnv         string 
	UserQuotaBytes int64
	RateLimitRPS   float64
	Admins         map[string]bool 

	
	AllowedMIMEs []string
}


func Load() Config {
	allowed := strings.Split(strings.TrimSpace(get("ALLOWED_MIME", "")), ",")
	if len(allowed) == 1 && allowed[0] == "" {
		allowed = []string{
			"application/pdf",
			"text/plain",
			"text/csv",
			"image/png",
			"image/jpeg",
			"image/gif",
			"application/zip",
		}
	}
	for i := range allowed {
		allowed[i] = strings.TrimSpace(strings.ToLower(allowed[i]))
	}

	return Config{
		Port:           get("PORT", "8080"),
		DatabaseURL:    get("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/vault?sslmode=disable"),
		AppEnv:         get("APP_ENV", "dev"),
		UserQuotaBytes: getInt64("USER_QUOTA_BYTES", 10*1024*1024),
		RateLimitRPS:   getFloat64("RATE_LIMIT_RPS", 2.0),
		Admins:         parseAdmins(get("ADMIN_IDS", "admin")),
		AllowedMIMEs:   allowed,
	}
}

func (c Config) IsAdmin(userID string) bool {
	return c.Admins[userID]
}

func (c Config) Addr() string { return fmt.Sprintf(":%s", c.Port) }

func get(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func getInt64(k string, def int64) int64 {
	if v := os.Getenv(k); v != "" {
		if n, err := strconv.ParseInt(v, 10, 64); err == nil {
			return n
		}
	}
	return def
}

func getFloat64(k string, def float64) float64 {
	if v := os.Getenv(k); v != "" {
		if f, err := strconv.ParseFloat(v, 64); err == nil {
			return f
		}
	}
	return def
}

func parseAdmins(csv string) map[string]bool {
	out := map[string]bool{}
	for _, id := range strings.Split(csv, ",") {
		id = strings.TrimSpace(id)
		if id != "" {
			out[id] = true
		}
	}
	return out
}
