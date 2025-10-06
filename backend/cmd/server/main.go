// Open-Drive server entrypoint.
//
// This binary starts the HTTP server (GraphQL over /query plus REST endpoints
// for uploads/downloads), wires middlewares (CORS, rate limiting), connects to
// PostgreSQL, and exposes health/version probes.
package main

import (
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"strings"

	"github.com/99designs/gqlgen/graphql/handler"
	"github.com/99designs/gqlgen/graphql/playground"

	"balkanid-vault/graph"
	"balkanid-vault/graph/generated"
	"balkanid-vault/internal/config"
	"balkanid-vault/internal/db"
	"balkanid-vault/internal/migrate"
	"balkanid-vault/internal/middleware"
	"balkanid-vault/internal/services"
	"balkanid-vault/internal/storage"
)

func main() {
	
	cfg := config.Load()


	services.SetConfig(&cfg)

	gdb := db.Connect(cfg.DatabaseURL)

	//run migrations on boot
	if err := migrate.Run(gdb, "./migrations"); err != nil {
		log.Fatalf("migrations failed: %v", err)
	}

	//gql
	res := &graph.Resolver{DB: gdb, Cfg: cfg}
	srv := handler.NewDefaultServer(generated.NewExecutableSchema(generated.Config{Resolvers: res}))

	mux := http.NewServeMux()

	//Ping
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("ok"))
	})
	mux.HandleFunc("/api/ping", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("pong"))
	})

	//graphql
	mux.Handle("/playground", playground.Handler("GraphQL Playground", "/query"))
	mux.Handle("/query", srv)

	//single-file upload 
	mux.HandleFunc("/api/upload", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		if r.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if err := r.ParseMultipartForm(32 << 20); err != nil {
			http.Error(w, "bad multipart: "+err.Error(), http.StatusBadRequest)
			return
		}

		requesterID := r.Header.Get("X-User-Id")
		if requesterID == "" {
			http.Error(w, "missing X-User-Id", http.StatusUnauthorized)
			return
		}

		ownerID := r.FormValue("owner_id")
		declared := r.FormValue("declared_mime")
		filename := r.FormValue("filename")

		if ownerID == "" {
			ownerID = requesterID
		}
		if ownerID != requesterID && !cfg.IsAdmin(requesterID) {
			http.Error(w, "forbidden: only admin can upload for another user", http.StatusForbidden)
			return
		}

		file, header, err := r.FormFile("file")
		if err != nil {
			http.Error(w, "missing file: "+err.Error(), http.StatusBadRequest)
			return
		}
		defer file.Close()

		if filename == "" && header != nil {
			filename = header.Filename
		}
		if filename == "" {
			http.Error(w, "filename required", http.StatusBadRequest)
			return
		}

		result, err := services.HandleUploadStream(gdb, ownerID, filename, declared, file, cfg.UserQuotaBytes)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(
			fmt.Sprintf(`{"fileID":"%s","hash":"%s","mime":"%s","size":%d,"deduped":%t}`,
				result.FileID, result.Hash, result.Mime, result.Size, result.Deduped),
		))
	})

	//multi-file upload
	mux.HandleFunc("/api/uploads", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		if r.Method != http.MethodPost {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		if err := r.ParseMultipartForm(128 << 20); err != nil {
			http.Error(w, "bad multipart: "+err.Error(), http.StatusBadRequest)
			return
		}

		requesterID := r.Header.Get("X-User-Id")
		if requesterID == "" {
			http.Error(w, "missing X-User-Id", http.StatusUnauthorized)
			return
		}

		ownerID := r.FormValue("owner_id")
		declared := r.FormValue("declared_mime")

		if ownerID == "" {
			ownerID = requesterID
		}
		if ownerID != requesterID && !cfg.IsAdmin(requesterID) {
			http.Error(w, "forbidden: only admin can upload for another user", http.StatusForbidden)
			return
		}

		files := r.MultipartForm.File["files"]
		if len(files) == 0 {
			http.Error(w, "no files[] parts", http.StatusBadRequest)
			return
		}

		type resp struct {
			FileID  string `json:"fileID"`
			Hash    string `json:"hash"`
			Mime    string `json:"mime"`
			Size    int64  `json:"size"`
			Deduped bool   `json:"deduped"`
		}
		var out []resp

		for _, fh := range files {
			f, err := fh.Open()
			if err != nil {
				http.Error(w, "open file: "+err.Error(), http.StatusBadRequest)
				return
			}
			res, err := services.HandleUploadStream(gdb, ownerID, fh.Filename, declared, f, cfg.UserQuotaBytes)
			_ = f.Close()
			if err != nil {
				http.Error(w, "upload error: "+err.Error(), http.StatusBadRequest)
				return
			}
			out = append(out, resp{
				FileID:  res.FileID,
				Hash:    res.Hash,
				Mime:    res.Mime,
				Size:    res.Size,
				Deduped: res.Deduped,
			})
		}

		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte("[")) 
		for i, r2 := range out {
			if i > 0 {
				_, _ = w.Write([]byte(","))
			}
			_, _ = w.Write([]byte(
				fmt.Sprintf(`{"fileID":"%s","hash":"%s","mime":"%s","size":%d,"deduped":%t}`,
					r2.FileID, r2.Hash, r2.Mime, r2.Size, r2.Deduped),
			))
		}
		_, _ = w.Write([]byte("]"))
	})

	//public download 
	mux.HandleFunc("/public/", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		if r.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		token := strings.TrimPrefix(r.URL.Path, "/public/")
		if token == "" {
			http.NotFound(w, r)
			return
		}

		var row struct {
			Hash     string
			Filename string
			Mime     string
		}
		if err := gdb.Raw(`
			SELECT c.id AS hash, f.filename, c.mime
			FROM files f
			JOIN contents c ON c.id = f.content_id
			WHERE f.share_token = ? AND f.visibility = 'public'
			LIMIT 1
		`, token).Scan(&row).Error; err != nil || row.Hash == "" {
			http.NotFound(w, r)
			return
		}

		_ = gdb.Exec(`UPDATE files SET download_count = COALESCE(download_count, 0) + 1 WHERE share_token = ?`, token).Error

		path := storage.GetFilePath(row.Hash)
		f, err := os.Open(path)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		defer f.Close()

		w.Header().Set("Content-Type", row.Mime)
		w.Header().Set("Content-Disposition", fmt.Sprintf(`inline; filename="%s"`, row.Filename))
		_, _ = io.Copy(w, f)
	})

	//private download 
	mux.HandleFunc("/api/files/", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodOptions {
		 w.WriteHeader(http.StatusNoContent)
		 return
		}
		if r.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		p := strings.TrimPrefix(r.URL.Path, "/api/files/")
		parts := strings.Split(p, "/")
		if len(parts) != 2 || parts[1] != "download" {
			http.NotFound(w, r)
			return
		}
		fileID := parts[0]

		requesterID := r.Header.Get("X-User-Id")
		if requesterID == "" {
			http.Error(w, "missing X-User-Id", http.StatusUnauthorized)
			return
		}

		var row struct {
			Hash       string
			Filename   string
			Mime       string
			OwnerID    string
			Visibility string
		}
		if err := gdb.Raw(`
			SELECT c.id AS hash, f.filename, c.mime, f.owner_id, f.visibility
			FROM files f
			JOIN contents c ON c.id = f.content_id
			WHERE f.id = ?
			LIMIT 1
		`, fileID).Scan(&row).Error; err != nil || row.Hash == "" {
			http.NotFound(w, r)
			return
		}

		authorized := false
		if row.Visibility == "public" {
			authorized = true
		} else if row.OwnerID == requesterID || cfg.IsAdmin(requesterID) {
			authorized = true
		} else if ok, err := services.HasAccess(gdb, fileID, requesterID); err == nil && ok {
			authorized = true
		}
		if !authorized {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}

		_ = gdb.Exec(`UPDATE files SET download_count = COALESCE(download_count, 0) + 1 WHERE id = ?`, fileID).Error

		path := storage.GetFilePath(row.Hash)
		f, err := os.Open(path)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		defer f.Close()

		w.Header().Set("Content-Type", row.Mime)
		w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, row.Filename))
		_, _ = io.Copy(w, f)
	})


	limiter := middleware.NewPerUserLimiter(cfg.RateLimitRPS)
	handlerWithRL := limiter.Wrap(mux)
	corsWrapped := middleware.CORS(handlerWithRL)

	log.Printf("listening on %s (env=%s)", cfg.Addr(), cfg.AppEnv)
	log.Fatal(http.ListenAndServe(cfg.Addr(), corsWrapped))
}
