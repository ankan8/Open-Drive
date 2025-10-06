/**
 * FoldersPage displays the list of user-created folders and their files,
 * allowing folder-level file organization, rename, and delete operations.
 * 
 * @component
 * @param {Object} props - Component props
 * @param {string} props.currentUser - ID of the logged-in user
 * @returns {JSX.Element} Rendered folders page with folder actions
 */
import React, { useEffect, useMemo, useState } from "react";
import { gql, useMutation, useQuery } from "@apollo/client";
import { Link } from "react-router-dom";
import FilesTable from "../components/FilesTable";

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

export default function FoldersPage({ currentUser }: { currentUser: string }) {
  const [newName, setNewName] = useState("");
  const [folderID, setFolderID] = useState<string>("");

  const { data, refetch } = useQuery(FOLDERS, { variables: { ownerID: currentUser } });
  const folders = data?.folders ?? [];

  const [createFolder, { loading }] = useMutation(CREATE_FOLDER, {
    onCompleted: () => {
      setNewName("");
      refetch();
    },
    onError: (e) => alert(e.message),
  });

  const selected = useMemo(() => folders.find((f: any) => f.id === folderID), [folders, folderID]);

  useEffect(() => {
    setFolderID("");
    refetch({ ownerID: currentUser });
  }, [currentUser, refetch]);

  useEffect(() => {
    if (!folderID) return;
    const stillExists = folders.some((f: any) => f.id === folderID);
    if (!stillExists) {
      setFolderID("");
    }
  }, [folders, folderID]);

  useEffect(() => {
    const onUserChanged = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail && detail !== currentUser) {
        setFolderID("");
        refetch({ ownerID: detail });
      }
    };
    window.addEventListener("vault:userChanged", onUserChanged as any);
    return () => window.removeEventListener("vault:userChanged", onUserChanged as any);
  }, [currentUser, refetch]);

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
        <h3 style={{ margin: 0 }}>Folders for {currentUser}</h3>
        <Link to="/" style={{ marginLeft: "auto" }}>
          ← Back to All files
        </Link>
      </div>

      <section
        style={{
          border: "1px solid #eee",
          borderRadius: 12,
          padding: 12,
          background: "#fff",
          boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
          marginBottom: 16,
        }}
      >
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
          <div>
            <label style={{ display: "block", fontSize: 12, color: "#666", marginBottom: 4 }}>New folder name</label>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Invoices"
              style={{ padding: "6px 8px", minWidth: 220 }}
            />
            <button
              style={{ marginLeft: 8 }}
              disabled={!newName || loading}
              onClick={() =>
                createFolder({
                  variables: { name: newName.trim(), ownerID: currentUser, requesterID: currentUser },
                })
              }
            >
              {loading ? "Creating…" : "Create Folder"}
            </button>
          </div>

          <div>
            <label style={{ display: "block", fontSize: 12, color: "#666", marginBottom: 4 }}>Pick a folder to view</label>
            <select value={folderID} onChange={(e) => setFolderID(e.target.value)} style={{ padding: "6px 8px", minWidth: 220 }}>
              <option value="">(No folder selected)</option>
              {folders.map((f: any) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {folderID ? (
        <div>
            <h4 style={{ margin: "6px 0 10px 0" }}>Files in “{selected?.name ?? "…"}”</h4>
            <FilesTable key={`${currentUser}:${folderID}`} currentUser={currentUser} folderID={folderID} />
        </div>
        ) : (
        <div style={{ color: "#666" }}>
            {folders.length ? "Choose a folder to see its files." : "No folders yet — create one above."}
        </div>
      )}
    </div>
  );
}