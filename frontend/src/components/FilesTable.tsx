/**
 * FilesTable displays a paginated list of files with metadata like filename, size, uploader, and upload date.
 * Allows actions such as delete, share, and download on files.
 * 
 * @component
 * @param {Object} props - Component props
 * @param {string} props.currentUser - ID of the logged-in user to filter files
 * @returns {JSX.Element} Rendered file table with actions
 */
import React, { useEffect, useMemo, useState } from "react";
import { gql, useMutation, useQuery } from "@apollo/client";

const FILES = gql`
  query Files($filter: FileFilter, $page: Page!) {
    files(filter: $filter, page: $page) {
      total
      items {
        id
        filename
        ownerID
        size
        downloadCount
        createdAt
        tags
        declaredMime
        mime   
      }
    }
  }
`;

const FOLDERS = gql`
  query Folders($ownerID: String!) {
    folders(ownerID: $ownerID) {
      id
      name
    }
  }
`;

const MOVE_FILE = gql`
  mutation Move($fileID: String!, $folderID: String, $requesterID: String!) {
    moveFileToFolder(fileID: $fileID, folderID: $folderID, requesterID: $requesterID)
  }
`;

const SHARE_PUBLIC = gql`
  mutation Share($fileID: String!, $requesterID: String!) {
    shareFilePublic(fileID: $fileID, requesterID: $requesterID) {
      id
      visibility
      shareToken
    }
  }
`;

const GRANT = gql`
  mutation Grant($fileID: String!, $userID: String!, $requesterID: String!) {
    grantAccess(fileID: $fileID, userID: $userID, requesterID: $requesterID)
  }
`;

const REVOKE = gql`
  mutation Revoke($fileID: String!, $userID: String!, $requesterID: String!) {
    revokeAccess(fileID: $fileID, userID: $userID, requesterID: $requesterID)
  }
`;

const ADD_TAGS = gql`
  mutation AddTags($fileID: String!, $tags: [String!]!, $requesterID: String!) {
    addTags(fileID: $fileID, tags: $tags, requesterID: $requesterID)
  }
`;

const REMOVE_TAGS = gql`
  mutation RemoveTags($fileID: String!, $tags: [String!]!, $requesterID: String!) {
    removeTags(fileID: $fileID, tags: $tags, requesterID: $requesterID)
  }
`;

const API_BASE = (import.meta.env.VITE_API_BASE as string) || "http://localhost:8080";

async function downloadWithHeader(fileID: string, filename: string, currentUser: string) {
  const root = API_BASE.replace(/\/+$/, "");
  const candidates = [
    `${root}/api/files/${fileID}/download`,
    `${root}/api/download/${fileID}`,
    `${root}/api/file/${fileID}`,
  ];

  let lastStatus = 0;
  for (const url of candidates) {
    try {
      const resp = await fetch(url, { method: "GET", headers: { "X-User-Id": currentUser } });
      lastStatus = resp.status;
      if (!resp.ok) continue;

      const blob = await resp.blob();
      let finalName = filename || fileID;
      const disp = resp.headers.get("content-disposition");
      const m = disp && /filename\*=UTF-8''([^;]+)|filename="?([^"]+)"?/i.exec(disp);
      if (m) finalName = decodeURIComponent(m[1] || m[2] || finalName);

      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = finalName;
      document.body.appendChild(a);
      a.click();
      URL.revokeObjectURL(a.href);
      a.remove();
      return;
    } catch {
  
    }
  }
  alert(`Download failed (last status ${lastStatus}). Check API base or permissions.`);
}
/** Preview: fetch blob (with header) and open image/PDF in a new tab */
async function previewInNewTab(
  fileID: string,
  filename: string,
  currentUser: string,
  mimeHint?: string | null
) {
  const root = API_BASE.replace(/\/+$/, "");
  const url = `${root}/api/files/${fileID}/download`;
  try {
    const resp = await fetch(url, { method: "GET", headers: { "X-User-Id": currentUser } });
    if (!resp.ok) throw new Error(`${resp.status}`);
    const blob = await resp.blob();

    const type = mimeHint || blob.type || guessMime(filename);
    const objectUrl = URL.createObjectURL(new Blob([blob], { type }));

    const win = window.open();
    if (!win) {
      URL.revokeObjectURL(objectUrl);
      alert("Pop-up blocked — allow pop-ups for preview.");
      return;
    }

    if (type?.startsWith("image/")) {
      win.document.write(
        `<html><head><title>Preview: ${escapeHTML(filename)}</title></head>
         <body style="margin:0;background:#111;display:flex;align-items:center;justify-content:center;">
           <img src="${objectUrl}" style="max-width:100vw;max-height:100vh;object-fit:contain"/>
         </body></html>`
      );
    } else if (type === "application/pdf" || filename.toLowerCase().endsWith(".pdf")) {
      win.location.href = objectUrl; // let browser PDF viewer render it
    } else {
      win.document.write(
        `<html><head><title>Preview: ${escapeHTML(filename)}</title></head>
         <body style="font-family:sans-serif;padding:16px;">
           <p>No inline preview available for <code>${escapeHTML(type || "unknown mime")}</code>.</p>
           <p><a href="${objectUrl}" download="${escapeAttr(filename)}">Download ${escapeHTML(filename)}</a></p>
         </body></html>`
      );
    }

    const timer = setInterval(() => {
      if (win.closed) {
        URL.revokeObjectURL(objectUrl);
        clearInterval(timer);
      }
    }, 2000);
  } catch (e: any) {
    alert(`Preview failed: ${e.message || e}`);
  }
}

function guessMime(name: string): string {
  const n = name.toLowerCase();
  if (/\.(png|jpg|jpeg|gif|webp|bmp|svg)$/i.test(n)) return "image/*";
  if (n.endsWith(".pdf")) return "application/pdf";
  return "";
}

function escapeHTML(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}
function escapeAttr(s: string) {
  return s.replace(/"/g, "&quot;");
}

export default function FilesTable({
  currentUser,
  folderID, 
  ownerOnly = false, 
}: {
  currentUser: string;
  folderID?: string;
  ownerOnly?: boolean;
}) {
  const [nameDraft, setNameDraft] = useState("");
  const [mimeDraft, setMimeDraft] = useState("");
  const [sizeMinDraft, setSizeMinDraft] = useState("");
  const [sizeMaxDraft, setSizeMaxDraft] = useState("");
  const [dateFromDraft, setDateFromDraft] = useState("");
  const [dateToDraft, setDateToDraft] = useState("");
  const [tagsDraft, setTagsDraft] = useState("");
  const [ownerLikeDraft, setOwnerLikeDraft] = useState("");

  const [applied, setApplied] = useState({
    name: "",
    mime: "",
    sizeMin: "",
    sizeMax: "",
    dateFrom: "",
    dateTo: "",
    tags: [] as string[],
    ownerLike: "",
  });

  const filter = useMemo(() => {
    const f: any = ownerOnly ? { ownerID: currentUser } : { ownedOrAccessibleBy: currentUser };
    if (folderID) f.folderID = folderID;
    if (applied.name) f.filename = applied.name;
    if (applied.mime) f.mime = applied.mime;
    if (applied.sizeMin) f.sizeMin = Number(applied.sizeMin);
    if (applied.sizeMax) f.sizeMax = Number(applied.sizeMax);
    if (applied.dateFrom) f.dateFrom = new Date(applied.dateFrom);
    if (applied.dateTo) f.dateTo = new Date(applied.dateTo);
    if (applied.tags.length) f.tagsAny = applied.tags;
    if (applied.ownerLike) f.ownerLike = applied.ownerLike;
    return f;
  }, [currentUser, folderID, applied, ownerOnly]);

  const { data, loading, error, refetch } = useQuery(FILES, {
    variables: { filter, page: { limit: 500, offset: 0 } },
    fetchPolicy: "cache-and-network",
  });

  useEffect(() => {
  const rerun = () => refetch();
  window.addEventListener("vault:userChanged", rerun as any);
  window.addEventListener("vault:uploaded", rerun as any);
  window.addEventListener("vault:aclChanged", rerun as any);
  return () => {
    window.removeEventListener("vault:userChanged", rerun as any);
    window.removeEventListener("vault:uploaded", rerun as any);
    window.removeEventListener("vault:aclChanged", rerun as any);
  };
}, [refetch]);

  const items = data?.files?.items ?? [];

  const { data: foldersData } = useQuery(FOLDERS, { variables: { ownerID: currentUser } });
  const myFolders = foldersData?.folders ?? [];

  const [rowFolder, setRowFolder] = useState<Record<string, string>>({});
  const [rowTags, setRowTags] = useState<Record<string, string>>({}); 

  const [moveFile, { loading: moving }] = useMutation(MOVE_FILE, {
    onCompleted: () => refetch(),
    onError: (e) => alert(e.message),
  });

  const [share] = useMutation(SHARE_PUBLIC);
  const [grant] = useMutation(GRANT);
  const [revoke] = useMutation(REVOKE);
  const [addTags] = useMutation(ADD_TAGS, { onCompleted: () => refetch(), onError: (e) => alert(e.message) });
  const [removeTags] = useMutation(REMOVE_TAGS, { onCompleted: () => refetch(), onError: (e) => alert(e.message) });

  const apply = () =>
    setApplied({
      name: nameDraft.trim(),
      mime: mimeDraft.trim(),
      sizeMin: sizeMinDraft.trim(),
      sizeMax: sizeMaxDraft.trim(),
      dateFrom: dateFromDraft,
      dateTo: dateToDraft,
      tags: tagsDraft
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      ownerLike: ownerLikeDraft.trim(),
    });

  const clear = () => {
    setNameDraft("");
    setMimeDraft("");
    setSizeMinDraft("");
    setSizeMaxDraft("");
    setDateFromDraft("");
    setDateToDraft("");
    setTagsDraft("");
    setOwnerLikeDraft("");
    setApplied({
      name: "",
      mime: "",
      sizeMin: "",
      sizeMax: "",
      dateFrom: "",
      dateTo: "",
      tags: [],
      ownerLike: "",
    });
  };

  return (
    <section
      style={{
        border: "1px solid #eee",
        borderRadius: 12,
        padding: 12,
        background: "#fff",
        boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
      }}
    >
    
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 10,
        }}
      >
        <L label="Filename">
          <input value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} placeholder="e.g. report" />
        </L>
        <L label="MIME">
          <input value={mimeDraft} onChange={(e) => setMimeDraft(e.target.value)} placeholder="e.g. application/pdf" />
        </L>
        <L label="Size min (bytes)">
          <input value={sizeMinDraft} onChange={(e) => setSizeMinDraft(e.target.value)} inputMode="numeric" />
        </L>
        <L label="Size max (bytes)">
          <input value={sizeMaxDraft} onChange={(e) => setSizeMaxDraft(e.target.value)} inputMode="numeric" />
        </L>
        <L label="Date from">
          <input type="date" value={dateFromDraft} onChange={(e) => setDateFromDraft(e.target.value)} />
        </L>
        <L label="Date to">
          <input type="date" value={dateToDraft} onChange={(e) => setDateToDraft(e.target.value)} />
        </L>
        <L label="Tags (comma-separated)">
          <input value={tagsDraft} onChange={(e) => setTagsDraft(e.target.value)} placeholder="e.g. work,invoice" />
        </L>
        <L label="Uploader’s name (fuzzy)">
          <input value={ownerLikeDraft} onChange={(e) => setOwnerLikeDraft(e.target.value)} placeholder="e.g. user" />
        </L>
      </div>

      <div style={{ marginTop: 8 }}>
        <button onClick={apply}>Apply</button>
        <button onClick={clear} style={{ marginLeft: 6 }}>
          Clear
        </button>
      </div>

      {loading && <div>Loading…</div>}
      {error && <div style={{ color: "crimson" }}>Error: {error.message}</div>}

      <div style={{ overflowX: "auto", marginTop: 10 }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ borderBottom: "1px solid #eaeaea" }}>
              <th style={{ textAlign: "left", padding: "8px 6px" }}>ID</th>
              <th style={{ textAlign: "left", padding: "8px 6px" }}>Filename</th>
              <th style={{ padding: "8px 6px" }}>Owner</th>
              <th style={{ padding: "8px 6px" }}>Size</th>
              <th style={{ padding: "8px 6px" }}>Downloads</th>
              <th style={{ padding: "8px 6px" }}>Created</th>
              <th style={{ padding: "8px 6px" }}>Tags</th>
              <th style={{ padding: "8px 6px" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((f: any) => (
              <tr key={f.id} style={{ borderBottom: "1px solid #fafafa" }}>
                <td style={{ padding: "8px 6px", fontFamily: "monospace" }}>{f.id}</td>
                <td style={{ padding: "8px 6px" }}>{f.filename}</td>
                <td style={{ textAlign: "center" }}>{f.ownerID}</td>
                <td style={{ textAlign: "right" }}>{prettyBytes(f.size)}</td>
                <td style={{ textAlign: "center" }}>{f.downloadCount ?? 0}</td>
                <td style={{ textAlign: "center" }}>
                  {f.createdAt ? new Date(f.createdAt).toLocaleString() : "-"}
                </td>
                <td style={{ padding: "8px 6px" }}>{f.tags?.length ? f.tags.join(", ") : "—"}</td>
                <td className="actions" style={{ textAlign: "center" }}>
                  <div style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                    <button onClick={() => previewInNewTab(f.id,f.filename,currentUser, f.mime || f.declaredMime)}>Preview</button>

                    <button onClick={() => downloadWithHeader(f.id, f.filename, currentUser)}>Download</button>

                    {f.ownerID === currentUser && (
                      <button
                        onClick={async () => {
                          const res = await share({ variables: { fileID: f.id, requesterID: currentUser } });
                          const token: string | undefined = res.data?.shareFilePublic?.shareToken || undefined;
                          if (!token) return alert("Could not get token");
                          const rawBase = (import.meta.env.VITE_PUBLIC_BASE as string) || API_BASE;
                          const publicBase = rawBase.replace(/\/+$/, "").replace(/\/public$/, "");
                          const url = `${publicBase}/public/${token}`;
                          await navigator.clipboard.writeText(url).catch(() => {});
                          alert("Public link copied to clipboard.");
                        }}
                      >
                        Share
                      </button>
                    )}

                    {f.ownerID === currentUser ? (
                      <>
                        <select
                          value={rowFolder[f.id] ?? ""}
                          onChange={(e) => setRowFolder((prev) => ({ ...prev, [f.id]: e.target.value }))}
                        >
                          <option value="">(No folder)</option>
                          {myFolders.map((fo: any) => (
                            <option key={fo.id} value={fo.id}>
                              {fo.name}
                            </option>
                          ))}
                        </select>
                        <button
                          disabled={moving}
                          onClick={() =>
                            moveFile({
                              variables: {
                                fileID: f.id,
                                folderID: (rowFolder[f.id] ?? "") || null,
                                requesterID: currentUser,
                              },
                            })
                          }
                        >
                          {moving ? "Moving…" : "Move"}
                        </button>
                      </>
                    ) : (
                      <span style={{ color: "#999" }}>—</span>
                    )}

                    {f.ownerID === currentUser && (
                      <>
                        <button
                          onClick={async () => {
                            const target = prompt("Grant access to user ID:");
                            if (!target) return;
                            await grant({ variables: { fileID: f.id, userID: target, requesterID: currentUser } });
                            window.dispatchEvent(new CustomEvent("vault:aclChanged", { detail: { fileID: f.id } }));
                            alert(`Granted access to ${target}`);
                          }}
                        >
                          Grant
                        </button>
                        <button
                          onClick={async () => {
                            const target = prompt("Revoke access from user ID:");
                            if (!target) return;
                            await revoke({ variables: { fileID: f.id, userID: target, requesterID: currentUser } });
                            window.dispatchEvent(new CustomEvent("vault:aclChanged", { detail: { fileID: f.id } }));
                            alert(`Revoked access from ${target}`);
                          }}
                        >
                          Revoke
                        </button>
                      </>
                    )}

                    {f.ownerID === currentUser && (
                      <div style={{ display: "inline-flex", gap: 6 }}>
                        <input
                          placeholder="tags (a,b)"
                          value={rowTags[f.id] ?? ""}
                          onChange={(e) => setRowTags((prev) => ({ ...prev, [f.id]: e.target.value }))}
                          style={{ width: 140 }}
                        />
                        <button
                          onClick={async () => {
                            const tags = (rowTags[f.id] ?? "")
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean);
                            if (!tags.length) return;
                            await addTags({ variables: { fileID: f.id, tags, requesterID: currentUser } });
                            setRowTags((prev) => ({ ...prev, [f.id]: "" }));
                          }}
                        >
                          + Tags
                        </button>
                        <button
                          onClick={async () => {
                            const tags = (rowTags[f.id] ?? "")
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean);
                            if (!tags.length) return;
                            await removeTags({ variables: { fileID: f.id, tags, requesterID: currentUser } });
                            setRowTags((prev) => ({ ...prev, [f.id]: "" }));
                          }}
                        >
                          – Tags
                        </button>
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p style={{ marginTop: 8, color: "#666" }}>
        Showing {items.length.toLocaleString()} file(s)
        {folderID ? " in this folder." : " (all you own or can access)."}
      </p>
    </section>
  );
}

function L({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: "grid", gap: 4 }}>
      <span style={{ fontSize: 12, color: "#666" }}>{label}</span>
      {children}
    </label>
  );
}

function prettyBytes(bytes: number) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const num = bytes / Math.pow(1024, i);
  return `${num.toFixed(num >= 100 || num % 1 === 0 ? 0 : 1)} ${units[i]}`;
}