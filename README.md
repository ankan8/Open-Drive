# Open-Drive

A full-stack file management platform built with *React + GraphQL + Go + PostgreSQL*.  
Supports secure file uploads, access control, sharing, analytics, deduplication, and admin functionalities.

---

## Core Features

### 1. File Deduplication
- Detect duplicate uploads using *content hashing (SHA-256)*  
- Store unique content only once; reference it across multiple users/files  
- Track and display *per-user storage savings* for deduplicated files  

---

### 2. File Uploads
- Single and multi-file uploads supported  
- *Drag-and-drop upload* functionality in the frontend  
- Strict *MIME type validation* to prevent mismatched uploads (e.g., .jpg renamed to .pdf)  
- Progress bars for uploads with real-time status  

---

### 3. File Management & Sharing
- *List & view files* with metadata: uploader, size, upload date, deduplication info  
- Organize files into *folders* for easier management  
- *Sharing Options*:
  - Public links for anyone with the URL  
  - Private (owner-only) files/folders  
  - *Specific-user sharing* with direct access control  
- *Public download counters* for shared files  
- Strict *file deletion rules*:
  - Only owner can delete  
  - Deduped files respect reference counts before deletion  

---

### 4. Search & Filtering
- Search by *filename*  
- Filter by:
  - MIME type  
  - Size range  
  - Date range  
  - Tags  
  - Uploader name  
- Combine multiple filters for precise queries  
- Optimized for *performance at scale*  

---

### 5. Rate Limiting & Quotas
- Per-user *API rate limiting* (default: 2 requests/sec, configurable)  
- Per-user *storage quota* (default: 10MB, configurable)  
- Returns proper *HTTP error codes* when limits are exceeded  

---

### 6. Storage Statistics
- Displays:  
  - *Total storage used (deduplicated)*  
  - *Original storage usage (without deduplication)*  
  - *Storage savings in bytes and percentage*  

---

### 7. Admin Panel
- Admins can upload files for any user  
- View all files with uploader details, storage usage, and download counts  
- Manage *user access*, files, and global statistics  

---

## Setup Instructions

### 1. Prerequisites
- Node.js v18+
- Go 1.21+
- PostgreSQL 14+
- Docker (optional, for containerized setup)

---

### 2. Backend Setup (Go + GraphQL)

```bash
cd backend

# Copy environment variables
cp .env.example .env

# Install Go dependencies
go mod tidy

# Run migrations (PostgreSQL must be running)
go run migrate/migrate.go

# Start the server
go run cmd/server/main.go
```
or 
```bash

# from the repo root
# Build the backend image
docker compose build backend

# Start only the backend service (add -d to run detached)
docker compose up backend
# or
docker compose up -d backend
```

### 3. Frontend Setup (React + Vite)

```bash
cd frontend

# Install dependencies
npm install

# Start the React development server
npm run dev
```
### 4. Environment Variables

| Variable            | Description                                    |
|---------------------|------------------------------------------------|
| *Backend Config*   |                                                 |                         
| PORT                 | Port for backend server                        | 
| APP_ENV              | Application environment (dev/prod)             | 
| RATE_LIMIT_RPS        | Per-user API rate limit (req/sec)               | 
| QUOTA_BYTES           | Storage quota per user (in bytes)               | 
| ALLOWED_MIME          | Comma-separated list of allowed MIME types      | 
| ADMIN_IDS             | Comma-separated admin user IDs                  | 
| *Database Config*   |                                                 |                                                 
| DATABASE_URL          | PostgreSQL connection string                   | 
| *Frontend Config*   |                                                 |                                                  
| VITE_API_URL          | GraphQL API endpoint                           | 
| VITE_UPLOAD_URL       | Single file upload endpoint                     | 
| VITE_UPLOADS_URL      | Multi-file upload endpoint                      |
| VITE_PUBLIC_BASE      | Base URL for public file links                  | 
| VITE_USER_ID          | Simulated logged-in user ID                     | 
| VITE_ADMIN_IDS        | Comma-separated admin user IDs (for frontend)   | 

## Database Schema Overview

### Key tables in PostgreSQL

| Table         | Purpose                                  |
|---------------|------------------------------------------|
| users         | Stores user info (id, name)               |
| files         | Stores uploaded file metadata             |
| file_access   | Maps user access rights to files           |
| folders       | Organizes files into folders              |
| tags          | Allows tagging files for search           |
| downloads     | Tracks download counts & history          |

### Relations

- A user can have many files  
- A file can belong to one folder  
- A file can have many tags  
- A file can have many access records (grant/revoke)

### Design / Architecture

The project follows a modular full-stack architecture:

```text
balkanid-vault/
├─ backend/
│  ├─ cmd/
│  │  └─ server/
│  │     └─ main.go
│  ├─ graph/
│  │  ├─ generated/
│  │  │  └─ generated.go
│  │  ├─ model/
│  │  │  └─ models_gen.go
│  │  ├─ resolver.go
│  │  ├─ schema.graphql
│  │  └─ schema.resolvers.go
│  ├─ internal/
│  │  ├─ config/
│  │  │  └─ config.go
│  │  ├─ db/
│  │  │  └─ db.go
│  │  ├─ middleware/
│  │  │  ├─ cors.go
│  │  │  └─ ratelimit.go
│  │  ├─ migrate/
│  │  │  └─ migrate.go
│  │  ├─ models/
│  │  │  └─ models.go
│  │  ├─ services/
│  │  │  ├─ access.go
│  │  │  ├─ admin.go
│  │  │  ├─ blob_remove.go
│  │  │  ├─ config_access.go
│  │  │  ├─ folders.go
│  │  │  ├─ list.go
│  │  │  ├─ quota.go
│  │  │  ├─ share.go
│  │  │  ├─ stats.go
│  │  │  ├─ tags.go
│  │  │  ├─ upload.go
│  │  │  └─ users.go
│  │  ├─ storage/
│  │  │  └─ storage.go
│  │  └─ utils/
│  │     └─ fileutils.go
│  ├─ migrations/
│  │  ├─ 0001_init.sql
│  │  ├─ 0002_tags.sql
│  │  ├─ 0003_indexes.sql
│  │  ├─ 0004_file_access.sql
│  │  ├─ 0004_tags.sql
│  │  ├─ 008_folders.sql
│  │  ├─ 009_fix_download_count.sql
│  │  └─ 012_folders.sql
│  ├─ tools/
│  │  └─ tools.go
│  ├─ Dockerfile
│  ├─ gqlgen.yml
│  ├─ go.mod
│  └─ go.sum
│  ── (local-only files you may see: .env, server.exe, tmpmod/, .gomodcache/, a.txt, b.txt, sample.txt)
├─ data/
│  └─ storage/                 # uploaded blobs for local/dev
├─ frontend/
│  ├─ public/
│  ├─ src/
│  │  ├─ assets/
│  │  ├─ components/
│  │  │  ├─ FilesTable.tsx
│  │  │  ├─ StatsCard.tsx
│  │  │  └─ UploadZone.tsx
│  │  ├─ pages/
│  │  │  └─ FoldersPage.tsx
│  │  ├─ AdminPanel.tsx
│  │  ├─ apollo.ts
│  │  ├─ App.css
│  │  ├─ App.tsx
│  │  ├─ graphql.ts
│  │  ├─ index.css
│  │  ├─ main.tsx
│  │  └─ vite-env.d.ts
│  ├─ index.html
│  ├─ package.json
│  ├─ package-lock.json
│  ├─ tsconfig.json
│  ├─ tsconfig.app.json
│  ├─ vite.config.ts
│  ├─ .env
│  └─ .gitignore
├─ scripts/
│  └─ rate_test.sh
├─ docker-compose.yml
├─ README.md
├─ .env                 # optional root env for convenience
└─ .gitignore
```

*Architecture Flow:*  
- *Frontend:* React + Apollo Client → GraphQL API  
- *Backend:* Go (gqlgen) → PostgreSQL DB  
- *Communication:* GraphQL over HTTP  
- *Storage:* Local / Cloud storage for uploaded files

## Tech Stack

| Layer      | Technology          |
|------------|---------------------|
| Frontend    | React, Vite, Apollo |
| Backend     | Go, gqlgen          |
| Database    | PostgreSQL          |
| Styling     | CSS + minimal UI    |

## Documentation

This project includes *backend, **frontend, and **API documentation* for easier understanding and evaluation.

---

### 1. *GoDoc (Backend Documentation)*  

We’ve added doc.go files for all backend packages (models, migrate, config, utils, cmd/server, graph, tools) so GoDoc can automatically generate backend documentation.  

*To view backend docs locally:*  
```bash
# Run GoDoc server
godoc -http=:6060

# Open in browser
http://localhost:6060/pkg/
```
### 2. *JSDoc (Frontend Documentation)*  

We’ve added JSDoc comments for all major frontend components and pages:
	-	src/components/FilesTable.tsx
	-	src/components/StatsCard.tsx
	-	src/components/UploadZone.tsx
	-	src/pages/FoldersPage.tsx
	-	src/App.tsx
	-	src/AdminPanel.tsx

To generate frontend docs:

*To view frontend docs locally:*  
```bash
# From project root 
jsdoc -c jsdoc.json
```
generated docs will appear in:
```bash
/docs/jsdoc/index.html
```
Open the index.html file in any browser to view documentation.

### 3. *Postman API Collection*

Postman Collections & Environment files are included inside the repository at:
```bash
/docs/postman/Open-Drive API.postman_collection.json
/docs/postman/Open-Drive Local.postman_environment.json
```
Steps to use:
	-	Open Postman → Import → Select both files
	-	Set Environment to Open-Drive Local
	-	Run queries & mutations for all API endpoints directly
 
## API Documentation

### 1. GraphQL Schema
The backend exposes a GraphQL API at:
http://localhost:8080/query

Key Queries & Mutations:
- health → Check server health  
- version → Get backend version  
- files, adminFiles → Fetch file metadata  
- uploadFile, deleteFile → Manage files  
- addTags, removeTags → Tagging support  
- createFolder, moveFileToFolder → Folder operations  

Full schema is available in:
backend/graph/schema.graph.ql

### 2. API Testing with Postman/Newman
- *Postman Collection*: tests/Open-Drive API.postman_collection.json  
- *Environment Variables*: tests/Open-Drive Local.postman_environment.json  
- *Newman Test Run*:
```bash
newman run "tests/Open-Drive API.postman_collection.json" \
  -e "tests/Open-Drive Local.postman_environment.json" \
  --delay-request 500 \
  --reporters cli,htmlextra \
  --reporter-htmlextra-export docs/newman/report.html
  ```
  Generates an HTML test report at: 
  docs/newman/report.html

## Backend CI Setup (GitHub Actions)

File: .github/workflows/ci-backend.yml
This CI pipeline:

	- Runs on every push & PR
	- Installs Go dependencies
	- Runs all backend tests in backend/

## 🤝 Contributing
->Fork the repository
->Create a feature branch
->Commit changes
->Open a pull request
