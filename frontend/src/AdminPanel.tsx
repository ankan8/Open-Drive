/**
 * AdminPanel provides administrative controls to view all files,
 * manage users, set quotas, and monitor system usage statistics.
 * 
 * @component
 * @param {Object} props - Component props
 * @param {string} props.currentUser - ID of the admin user
 * @returns {JSX.Element} Rendered admin panel with management actions
 */
import { gql, useMutation, useQuery } from "@apollo/client";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import React, { useEffect, useMemo, useRef, useState } from "react";



const ADMIN_FILES = gql`
  query AdminFiles($requesterID: String!, $filter: FileFilter, $page: Page!) {
    adminFiles(requesterID: $requesterID, filter: $filter, page: $page) {
      total
      items {
        id
        filename
        ownerID
        size
        downloadCount
        createdAt
      }
    }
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


const FOLDERS = gql`
  query Folders($ownerID: String!) {
    folders(ownerID: $ownerID) {
      id
      name
      createdAt
    }
  }
`;

const CREATE_FOLDER = gql`
  mutation CreateFolder($name: String!, $ownerID: String!, $requesterID: String!) {
    createFolder(name: $name, ownerID: $ownerID, requesterID: $requesterID) {
      id
      name
      ownerID
      createdAt
    }
  }
`;

const MOVE_FILE = gql`
  mutation Move($fileID: String!, $folderID: String, $requesterID: String!) {
    moveFileToFolder(fileID: $fileID, folderID: $folderID, requesterID: $requesterID)
  }
`;


type FileItem = {
  id: string;
  filename: string;
  ownerID: string;
  size: number;
  downloadCount: number;
  createdAt: string;
};

type Folder = { id: string; name: string; createdAt: string };


const ADMIN_IDS =
  (import.meta.env.VITE_ADMIN_IDS as string)?.split(",").map((s) => s.trim()) ?? ["admin"];
const isFrontendAdmin = (uid: string) => ADMIN_IDS.includes(uid);

const COLORS = ["#4caf50", "#2196f3", "#ff9800", "#e91e63", "#9c27b0", "#00bcd4", "#8bc34a", "#ffc107"];
function loadKnownUsers(): string[] {
  try {
    const raw = localStorage.getItem("vault_known_users");
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function forgetKnownUser(id: string) {
  const filtered = loadKnownUsers().filter((u: string) => u !== id);
  localStorage.setItem("vault_known_users", JSON.stringify(filtered));
  if (localStorage.getItem("vault_user") === id) {
    localStorage.setItem("vault_user", "admin");
  }
  window.dispatchEvent(new CustomEvent("vault:userDeleted", { detail: id }));
}


export default function AdminPanel() {
  const requesterID =
    (typeof window !== "undefined" && localStorage.getItem("vault_user")) || "admin";

  if (!isFrontendAdmin(requesterID)) {
    return (
      <div style={{ maxWidth: 900, margin: "40px auto", padding: 20 }}>
        <h2>Admin area</h2>
        <p style={{ color: "crimson" }}>
          You are signed in as <b>{requesterID}</b>, which is not in the admin list (
          <code>VITE_ADMIN_IDS</code>). Switch to an admin user to view this page.
        </p>
      </div>
    );
  }

  const [ownerLike, setOwnerLike] = useState<string>("");
  const [folderID, setFolderID] = useState<string>(""); 

  const { data, loading, error, refetch } = useQuery(ADMIN_FILES, {
    variables: {
      requesterID,
      filter: null,
      page: { limit: 500, offset: 0 },
    },
    fetchPolicy: "cache-and-network",
  });
  useEffect(() => {
  const h = () => refetch();
  window.addEventListener("vault:dataChanged", h);
  return () => window.removeEventListener("vault:dataChanged", h);
}, [refetch]);

  const ownerForFolders = ownerLike || requesterID;
  const { data: foldersData, refetch: refetchFolders } = useQuery(FOLDERS, {
    variables: { ownerID: ownerForFolders },
    skip: !ownerForFolders,
    fetchPolicy: "cache-and-network",
  });
  const folders: Folder[] = foldersData?.folders ?? [];

  const [newFolderOwner, setNewFolderOwner] = useState<string>(requesterID);
  const [newFolderName, setNewFolderName] = useState<string>("");
  const [createFolder] = useMutation(CREATE_FOLDER, {
    onCompleted: () => {
      setNewFolderName("");
      refetchFolders();
    },
  });

  const [share] = useMutation(SHARE_PUBLIC, { onCompleted: () => refetch() });
  const [grant] = useMutation(GRANT, { onCompleted: () => refetch() });
  const [revoke] = useMutation(REVOKE, { onCompleted: () => refetch() });
  const [moveFile] = useMutation(MOVE_FILE, { onCompleted: () => refetch() });

  const items: FileItem[] = data?.adminFiles?.items ?? [];

  const { uploadsByDay, topDownloads, storageByOwner, totals } = useMemo(() => {
  const dayMap = new Map<string, number>();
  const ownerMap = new Map<string, number>();
  let totalBytes = 0;
  let totalDownloads = 0;

  for (const f of items) {
    const d = new Date(f.createdAt);
    const dayKey = isNaN(d.getTime()) ? "unknown" : d.toISOString().slice(0, 10);
    dayMap.set(dayKey, (dayMap.get(dayKey) ?? 0) + 1);
    ownerMap.set(f.ownerID, (ownerMap.get(f.ownerID) ?? 0) + (f.size || 0));
    totalBytes += f.size || 0;
    totalDownloads += f.downloadCount || 0;
  }

  const uploadsByDay = Array.from(dayMap.entries())
    .map(([date, uploads]) => ({ date, uploads }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const topDownloads = [...items]
    .sort((a, b) => (b.downloadCount || 0) - (a.downloadCount || 0))
    .slice(0, 10)
    .map((f) => ({
      name: f.filename.length > 22 ? f.filename.slice(0, 22) + "…" : f.filename,
      downloads: f.downloadCount || 0,
    }));

  const defaults = ["user1", "user2", "someone_else", "admin"];
  const knownUsers = new Set<string>([...defaults, ...loadKnownUsers()]);
  const filteredOwnerEntries = Array.from(ownerMap.entries()).filter(
    ([owner, bytes]) => knownUsers.has(owner) && (bytes || 0) > 0
  );

  const storageByOwner = filteredOwnerEntries
    .map(([owner, bytes]) => ({ owner, bytes }))
    .sort((a, b) => b.bytes - a.bytes);

  return {
    uploadsByDay,
    topDownloads,
    storageByOwner,
    totals: {
      files: items.length,
      owners: storageByOwner.length, 
      bytes: totalBytes,
      downloads: totalDownloads,
    },
  };
}, [items]);

  if (loading) return <p>Loading…</p>;
  if (error) return <p style={{ color: "crimson" }}>Error: {error.message}</p>;

  const applyFilters = () => {
    const filter: Record<string, any> = {};
    if (ownerLike) filter.ownerLike = ownerLike;
    if (folderID) filter.folderID = folderID;

    refetch({
      requesterID,
      filter: Object.keys(filter).length ? filter : null,
      page: { limit: 500, offset: 0 },
    });
  };

  const clearFilters = () => {
    setOwnerLike("");
    setFolderID("");
    refetch({ requesterID, filter: null, page: { limit: 500, offset: 0 } });
  };

  return (
    <div style={{ maxWidth: 1200, margin: "0 auto", padding: 20 }}>
      <h2 style={{ marginBottom: 8 }}>Admin Panel</h2>
      <p style={{ marginTop: 0, color: "#666" }}>
        Signed in as <strong>{requesterID}</strong>
      </p>

      <Card title="Controls">
        <div style={{ display: "flex", gap: 16, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div>
            <label style={{ display: "block", fontSize: 12, color: "#666", marginBottom: 4 }}>
              Filter by uploader (fuzzy)
            </label>
            <input
              value={ownerLike}
              onChange={(e) => setOwnerLike(e.target.value)}
              placeholder="e.g. user"
              style={{ padding: "6px 8px", borderRadius: 8, border: "1px solid #ddd", minWidth: 180 }}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: 12, color: "#666", marginBottom: 4 }}>
              Filter by folder
            </label>
            <select
              value={folderID}
              onChange={(e) => setFolderID(e.target.value)}
              style={{ padding: "6px 8px", borderRadius: 8, border: "1px solid #ddd", minWidth: 200 }}
            >
              <option value="">(All files)</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <button onClick={applyFilters} style={{ height: 36 }}>
            Apply
          </button>
          <button onClick={clearFilters} style={{ height: 36 }}>
            Clear
          </button>

          <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
            <div>
              <label style={{ display: "block", fontSize: 12, color: "#666", marginBottom: 4 }}>
                Create folder for owner
              </label>
              <input
                value={newFolderOwner}
                onChange={(e) => setNewFolderOwner(e.target.value)}
                placeholder="owner id (e.g. user1)"
                style={{ padding: "6px 8px", borderRadius: 8, border: "1px solid #ddd", minWidth: 160 }}
              />
            </div>
            <div>
              <label style={{ display: "block", fontSize: 12, color: "#666", marginBottom: 4 }}>
                Folder name
              </label>
              <input
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="e.g. Invoices"
                style={{ padding: "6px 8px", borderRadius: 8, border: "1px solid #ddd", minWidth: 160 }}
              />
            </div>
            <button
              onClick={async () => {
                if (!newFolderOwner || !newFolderName) return alert("Owner and name required");
                try {
                  await createFolder({
                    variables: { name: newFolderName.trim(), ownerID: newFolderOwner.trim(), requesterID },
                  });
                  alert("Folder created");
                } catch (e: any) {
                  alert(e.message);
                }
              }}
              style={{ height: 34 }}
            >
              Create Folder
            </button>
          </div>

          <AdminUploader
            currentUser={requesterID}
            onDone={() => {
              refetch();
              refetchFolders();
            }}
          />
        </div>
      </Card>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
          gap: 12,
          margin: "16px 0",
        }}
      >
        <KPI label="Total files" value={totals.files.toLocaleString()} />
        <KPI label="Unique owners" value={totals.owners.toLocaleString()} />
        <KPI label="Total downloads" value={totals.downloads.toLocaleString()} />
        <KPI label="Total storage (dedup view)" value={prettyBytes(totals.bytes)} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 16, alignItems: "stretch" }}>
        <Card title="Uploads over time (count/day)">
          <ChartSizer height={260}>
            {(w, h) => (
              <LineChart width={w} height={h} data={uploadsByDay}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Line type="monotone" dataKey="uploads" />
              </LineChart>
            )}
          </ChartSizer>
        </Card>

        <Card title="Top downloads (files)">
          <ChartSizer height={260}>
            {(w, h) => (
              <BarChart width={w} height={h} data={topDownloads}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" hide={topDownloads.length > 8} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="downloads" />
              </BarChart>
            )}
          </ChartSizer>
        </Card>
      </div>

      <div style={{ marginTop: 16 }}>
        <Card title="Storage by owner">
          <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 12 }}>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid #eee" }}>
                    <th style={{ textAlign: "left", padding: "8px 6px" }}>Owner</th>
                    <th style={{ textAlign: "right", padding: "8px 6px" }}>Bytes</th>
                    <th style={{ textAlign: "right", padding: "8px 6px" }}>Pretty</th>
                  </tr>
                </thead>
                <tbody>
                  {storageByOwner.map((r) => (
                    <tr key={r.owner} style={{ borderBottom: "1px solid #fafafa" }}>
                      <td style={{ padding: "8px 6px" }}>{r.owner}</td>
                      <td style={{ padding: "8px 6px", textAlign: "right" }}>{r.bytes.toLocaleString()}</td>
                      <td style={{ padding: "8px 6px", textAlign: "right" }}>{prettyBytes(r.bytes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <ChartSizer height={260}>
                {(w, h) => (
                  <PieChart width={w} height={h}>
                    <Pie
                      data={storageByOwner.map((r) => ({ name: r.owner, value: r.bytes || 0 }))}
                      dataKey="value"
                      nameKey="name"
                      outerRadius={Math.min(100, Math.floor(Math.min(w, h) / 2) - 10)}
                      label={storageByOwner.length <= 8}
                    >
                      {storageByOwner.map((_, idx) => (
                        <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                )}
              </ChartSizer>
            </div>
          </div>
        </Card>
      </div>

      <div style={{ marginTop: 18 }}>
        <Card title={`Files ${folderID ? "in selected folder" : "(all files)"}`}>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #eaeaea" }}>
                  <th style={{ textAlign: "left", padding: "8px 6px" }}>ID</th>
                  <th style={{ textAlign: "left", padding: "8px 6px" }}>Filename</th>
                  <th style={{ padding: "8px 6px" }}>Owner</th>
                  <th style={{ padding: "8px 6px" }}>Size</th>
                  <th style={{ padding: "8px 6px" }}>Downloads</th>
                  <th style={{ padding: "8px 6px" }}>Created</th>
                  <th style={{ padding: "8px 6px" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((f) => (
                  <tr key={f.id} style={{ borderBottom: "1px solid #fafafa" }}>
                    <td style={{ padding: "8px 6px", fontFamily: "monospace" }}>{f.id}</td>
                    <td style={{ padding: "8px 6px" }}>{f.filename}</td>
                    <td style={{ textAlign: "center" }}>{f.ownerID}</td>
                    <td style={{ textAlign: "right" }}>
                      {prettyBytes(f.size)} <span style={{ color: "#999" }}>({f.size.toLocaleString()} B)</span>
                    </td>
                    <td style={{ textAlign: "center" }}>{f.downloadCount ?? 0}</td>
                    <td style={{ textAlign: "center" }}>
                      {f.createdAt ? new Date(f.createdAt).toLocaleString() : "-"}
                    </td>
                    <td
                      style={{
                        textAlign: "center",
                        display: "flex",
                        gap: 8,
                        justifyContent: "center",
                        flexWrap: "wrap",
                      }}
                    >
                      <button
  onClick={async () => {
    try {
      const res = await share({
        variables: {
          fileID: f.id,
          requesterID, 
        },
      });

     
      const gqlErrors = res?.errors || (res as any)?.error?.graphQLErrors;
      if (gqlErrors?.length) {
        throw new Error(gqlErrors.map((e: any) => e.message).join("; "));
      }

      const token: string | undefined = res.data?.shareFilePublic?.shareToken || undefined;
      if (!token) {
        throw new Error("Server did not return a share token.");
      }

      const rawBase = (import.meta.env.VITE_PUBLIC_BASE as string) || (import.meta.env.VITE_API_BASE as string) || "http://localhost:8080";
      const publicBase = rawBase.replace(/\/+$/, "").replace(/\/public$/, "");
      const url = `${publicBase}/public/${token}`;

      await navigator.clipboard.writeText(url).catch(() => {});
      alert("Public link copied to clipboard:\n" + url);
    } catch (e: any) {
      const msg =
        e?.message ||
        e?.graphQLErrors?.map((x: any) => x.message).join("; ") ||
        "unknown error";
      console.error("shareFilePublic failed:", e);
      alert("Share failed: " + msg);
    }
  }}
>
  Share & copy link
</button>

                      <select
                        defaultValue=""
                        onChange={async (e) => {
                          const dest = e.target.value; 
                          try {
                            await moveFile({
                              variables: { fileID: f.id, folderID: dest || null, requesterID },
                            });
                            alert("Moved");
                          } catch (err: any) {
                            alert(err.message);
                          }
                        }}
                      >
                        <option value="">(no folder)</option>
                        {folders.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>

                      <button
                        onClick={async () => {
                          const target = prompt("Grant access to user ID:");
                          if (!target) return;
                          try {
                            await grant({ variables: { fileID: f.id, userID: target, requesterID } });
                            window.dispatchEvent(new CustomEvent("vault:aclChanged", { detail: { fileID: f.id } }));
                            alert(`Granted access to ${target}`);
                          } catch (e: any) {
                            alert(`Grant failed: ${e.message}`);
                          }
                        }}
                      >
                        Grant
                      </button>

                      <button
                        onClick={async () => {
                          const target = prompt("Revoke access from user ID:");
                          if (!target) return;
                          try {
                            await revoke({ variables: { fileID: f.id, userID: target, requesterID } });
                            window.dispatchEvent(new CustomEvent("vault:aclChanged", { detail: { fileID: f.id } }));
                            alert(`Revoked access from ${target}`);
                          } catch (e: any) {
                            alert(`Revoke failed: ${e.message}`);
                          }
                        }}
                      >
                        Revoke
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p style={{ marginTop: 8, color: "#666" }}>
            Showing {items.length.toLocaleString()} of {data?.adminFiles?.total?.toLocaleString() ?? 0}
          </p>
        </Card>
      </div>
    </div>
  );
}



function AdminUploader({ currentUser, onDone }: { currentUser: string; onDone: () => void }) {
  const [owner, setOwner] = useState<string>(currentUser);
  const [files, setFiles] = useState<FileList | null>(null);
  const [busy, setBusy] = useState(false);

  const base = (import.meta.env.VITE_API_BASE as string) || "http://localhost:8080";

  const submit = async () => {
    if (!files || files.length === 0) return alert("Choose a file");
    setBusy(true);
    try {
      const f = files[0];
      const form = new FormData();
      form.append("owner_id", owner);
      form.append("filename", f.name);
      form.append("file", f);
      const resp = await fetch(`${base.replace(/\/+$/, "")}/api/upload`, {
        method: "POST",
        headers: { "X-User-Id": currentUser },
        body: form,
      });
      if (!resp.ok) {
        const txt = await resp.text().catch(() => "");
        throw new Error(`${resp.status}: ${txt}`);
      }
      await resp.json();
      setFiles(null);
      const inputEl = document.getElementById("admin-uploader-input") as HTMLInputElement | null;
      if (inputEl) inputEl.value = "";
      onDone();
      alert("Uploaded.");
    } catch (e: any) {
      alert(`Upload failed: ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
      <div>
        <label style={{ display: "block", fontSize: 12, color: "#666", marginBottom: 4 }}>
          Upload as (owner)
        </label>
        <input
          value={owner}
          onChange={(e) => setOwner(e.target.value)}
          placeholder="owner id (e.g. user1)"
          style={{ padding: "6px 8px", borderRadius: 8, border: "1px solid #ddd", minWidth: 180 }}
        />
      </div>
      <div>
        <label style={{ display: "block", fontSize: 12, color: "#666", marginBottom: 4 }}>
          File
        </label>
        <input id="admin-uploader-input" type="file" onChange={(e) => setFiles(e.target.files)} />
      </div>
      <button onClick={submit} disabled={busy} style={{ height: 34 }}>
        {busy ? "Uploading…" : "Upload"}
      </button>
    </div>
  );
}



function ChartSizer({
  height,
  children,
}: {
  height: number;
  children: (width: number, height: number) => React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState<number>(0);

  useEffect(() => {
    if (!ref.current) return;
    const el = ref.current;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        const w = Math.floor(e.contentRect.width);
        setWidth(w);
      }
    });
    ro.observe(el);
    setWidth(Math.floor(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);

  return <div ref={ref} style={{ width: "100%", height }}>{width > 0 ? children(width, height) : null}</div>;
}



function KPI({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        border: "1px solid #eee",
        borderRadius: 12,
        padding: "12px 14px",
        background: "#fff",
        boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
      }}
    >
      <div style={{ fontSize: 13, color: "#666", marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700 }}>{value}</div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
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
      <h3 style={{ margin: "0 0 10px 0" }}>{title}</h3>
      {children}
    </section>
  );
}

function prettyBytes(bytes: number) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const num = bytes / Math.pow(1024, i);
  return `${num.toFixed(num >= 100 || num % 1 === 0 ? 0 : 1)} ${units[i]}`;
}
