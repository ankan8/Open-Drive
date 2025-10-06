package storage

import (
	"io"
	"os"
	"path/filepath"
)

const BasePath = "storage"

func SaveFile(name string, src io.Reader) (string, error) {
	if err := os.MkdirAll(BasePath, 0755); err != nil {
		return "", err
	}
	path := filepath.Join(BasePath, name)
	f, err := os.Create(path)
	if err != nil { return "", err }
	defer f.Close()
	if _, err := io.Copy(f, src); err != nil { return "", err }
	return path, nil
}

func GetFilePath(hash string) string {
	return filepath.Join(BasePath, hash)
}

func DeleteFile(name string) error {
	return os.Remove(filepath.Join(BasePath, name))
}
