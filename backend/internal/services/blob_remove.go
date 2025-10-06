package services

import "balkanid-vault/internal/storage"

func osRemoveBlob(hash string) error {
	return storage.DeleteFile(hash)
}
