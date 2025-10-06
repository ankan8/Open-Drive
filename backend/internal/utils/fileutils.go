package utils

import (
    "crypto/sha256"
    "fmt"
    "io"
    "mime"
    "net/http"
    "os"
    
)

//compute SHA-256 hash
func HashFile(path string) (string, error) {
    f, err := os.Open(path)
    if err != nil {
        return "", err
    }
    defer f.Close()

    h := sha256.New()
    if _, err := io.Copy(h, f); err != nil {
        return "", err
    }

    return fmt.Sprintf("%x", h.Sum(nil)), nil
}

func DetectMime(path string) (string, error) {
    f, err := os.Open(path)
    if err != nil {
        return "", err
    }
    defer f.Close()

    buf := make([]byte, 512)
    n, _ := f.Read(buf)
    return http.DetectContentType(buf[:n]), nil
}

func ExtensionForMime(m string) string {
    exts, _ := mime.ExtensionsByType(m)
    if len(exts) > 0 {
        return exts[0]
    }
    return ""
}
