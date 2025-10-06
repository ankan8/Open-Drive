# UAT Checklist – Open-Drive

## A. Uploads
- [ ] Single file upload succeeds (owner = current user).
- [ ] Multi-file upload via drag & drop succeeds.
- [ ] Progress bar appears during upload and disappears after completion.
- [ ] MIME validation rejects a mismatched file (e.g., rename .jpg → .pdf).
- [ ] Quota error shows user-friendly message when exceeding quota.

## B. Files List & Filtering
- [ ] Files table loads with correct counts.
- [ ] Filter by filename works.
- [ ] Filter by MIME works.
- [ ] Filter by size range works.
- [ ] Filter by date range works.
- [ ] Filter by tags works (add/remove tags reflected on refetch).
- [ ] “Owned or accessible by” shows ACL-granted files.

## C. Sharing & ACL
- [ ] Owner can make a file public and share link works.
- [ ] Owner can make the same file private again.
- [ ] Owner/admin can grant access to another user; grantee sees file.
- [ ] Owner/admin can revoke access; grantee no longer sees file.
- [ ] Download counter increments on download.

## D. Folders
- [ ] Admin can create a folder for a user.
- [ ] Move file into a folder; listing updates.
- [ ] Remove file from folder.

## E. Admin Panel
- [ ] Admin can view all files with uploader details.
- [ ] Charts render (uploads over time, storage by owner, top downloads).
- [ ] Deleting a user removes their files and cleans up charts/listing.

## F. Rate Limit & Quota
- [ ] API returns 429 when exceeding configured RPS (temporarily).
- [ ] Visible UI message for rate limit exceed.
- [ ] Quota met: upload returns error with clear reason.

## G. Security/Access
- [ ] Private file cannot be downloaded by another user (403).
- [ ] Public file can be downloaded without auth via token URL.
- [ ] Non-admin cannot upload for someone else (403).

## H. Cross-Tab/Events
- [ ] After upload/ACL change, list auto-refreshes via custom events.
- [ ] After user deletion, the user disappears from dropdown & charts.