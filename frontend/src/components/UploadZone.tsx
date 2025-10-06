/**
 * UploadZone handles single & multiple file uploads with drag-and-drop support,
 * real-time progress bars, and post-upload refresh triggers.
 * 
 * @component
 * @param {Object} props - Component props
 * @param {string} props.currentUser - ID of the logged-in user
 * @returns {JSX.Element} Rendered upload zone with progress indicators
 */
import React, { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { gql, useQuery } from "@apollo/client";

const FILES = gql`
  query Files($filter: FileFilter, $page: Page!) {
    files(filter: $filter, page: $page) {
      total
      items {
        id
        filename
        size
        createdAt
      }
    }
  }
`;

const UPLOAD_URL  = import.meta.env.VITE_UPLOAD_URL as string;
const UPLOADS_URL = import.meta.env.VITE_UPLOADS_URL as string;

type Props = { currentUser: string };

export default function UploadZone({ currentUser }: Props) {
  const [log, setLog] = useState<string[]>([]);

  // NEW: progress UI state
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);      // 0..100
  const [status, setStatus] = useState<string>(""); // text under the bar

  const { refetch } = useQuery(FILES, {
    variables: { page: { limit: 1, offset: 0 }, filter: { ownerID: currentUser } },
    fetchPolicy: "cache-and-network",
  });

  const onDrop = useCallback(
    async (files: File[]) => {
      if (!files.length) return;

      const isMulti = files.length > 1;
      const form = new FormData();
      form.append("owner_id", currentUser);

      if (isMulti) {
        files.forEach((f) => form.append("files", f));
      } else {
        form.append("filename", files[0].name);
        form.append("file", files[0]);
      }

      // NEW: progress-enabled upload
      setBusy(true);
      setProgress(0);
      setStatus("Starting…");

      const url = (isMulti ? UPLOADS_URL : UPLOAD_URL).replace(/\/+$/, "");

      try {
        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", url, true);
          xhr.setRequestHeader("X-User-Id", currentUser);

          xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) {
              const pct = Math.round((e.loaded / e.total) * 100);
              setProgress(pct);
              setStatus(`Uploading ${pct}%`);
            } else {
              setStatus("Uploading…");
            }
          };

          xhr.onload = () => {
            const ok = xhr.status >= 200 && xhr.status < 300;
            const line = `${xhr.status} ${xhr.statusText} ${xhr.responseText || ""}`;
            setLog((l) => [line, ...l]);
            if (ok) resolve();
            else reject(new Error(`Upload failed (${xhr.status})`));
          };

          xhr.onerror = () => reject(new Error("Network error"));
          xhr.send(form);
        });

        await refetch();
        window.dispatchEvent(new Event("vault:uploaded"));

        setStatus("Uploaded.");
        setProgress(100);
        setTimeout(() => {
          setBusy(false);
          setProgress(0);
          setStatus("");
        }, 1200);
      } catch (e: any) {
        setStatus(`Upload failed: ${e.message || e}`);
        setBusy(false);
        setTimeout(() => {
          setProgress(0);
          setStatus("");
        }, 1500);
      }
    },
    [currentUser, refetch]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop });

  return (
    <div>
      <div
        {...getRootProps()}
        style={{
          border: "2px dashed #888",
          padding: 24,
          borderRadius: 8,
          textAlign: "center",
          background: isDragActive ? "#f0f7ff" : "transparent",
          cursor: "pointer",
        }}
      >
        <input {...getInputProps()} />
        {isDragActive ? <p>Drop to upload…</p> : <p>Drag & drop files here, or click to choose</p>}
      </div>

      {/* NEW: progress bar that auto-hides after completion */}
      {(busy || progress > 0) && (
        <div style={{ marginTop: 12 }}>
          <div
            style={{
              height: 10,
              background: "#e9ecef",
              borderRadius: 6,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${progress}%`,
                height: "100%",
                background: "#1a73e8",
                transition: "width 120ms linear",
              }}
            />
          </div>
          <div style={{ fontSize: 12, color: "#555", marginTop: 6 }}>{status}</div>
        </div>
      )}

      <details style={{ marginTop: 16 }}>
        <summary>Upload log</summary>
        <pre style={{ whiteSpace: "pre-wrap" }}>{log.join("\n")}</pre>
      </details>
    </div>
  );
}
