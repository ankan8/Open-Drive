/**
 * App is the root component that sets up routes, layout, and global state providers.
 * It connects all pages such as Dashboard, FoldersPage, and AdminPanel.
 * 
 * @component
 * @returns {JSX.Element} The root application layout and routes
 */
import React, { useEffect, useMemo, useState } from "react";
import { BrowserRouter, Routes, Route, NavLink } from "react-router-dom";
import "./App.css";
import {gql, useMutation } from "@apollo/client";
import UploadZone from "./components/UploadZone";
import FilesTable from "./components/FilesTable";
import StatsCard from "./components/StatsCard";
import AdminPanel from "./AdminPanel";
import FoldersPage from "./pages/FoldersPage";
const DELETE_USER = gql`
  mutation DeleteUser($userID: String!, $requesterID: String!) {
    deleteUser(userID: $userID, requesterID: $requesterID)
  }
`;


function loadKnownUsers(): string[] {
  try {
    const raw = localStorage.getItem("vault_known_users");
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}
function rememberUser(u: string) {
  const set = new Set(loadKnownUsers());
  set.add(u);
  localStorage.setItem("vault_known_users", JSON.stringify([...set]));
}
function forgetKnownUser(id: string) {
  const filtered = loadKnownUsers().filter((u) => u !== id);
  localStorage.setItem("vault_known_users", JSON.stringify(filtered));
  if (localStorage.getItem("vault_user") === id) {
    localStorage.setItem("vault_user", "admin");
  }
  window.dispatchEvent(new CustomEvent("vault:userDeleted", { detail: id }));
}

export default function App() {
  const committed = localStorage.getItem("vault_user") || "user1";
  const [user, setUser] = useState<string>(committed);
  const [users, setUsers] = useState<string[]>(() => {
    const defaults = ["user1", "user2", "someone_else", "admin"];
    const custom = loadKnownUsers();
    return Array.from(new Set([...defaults, ...custom]));
  });

  const commitUser = (u: string) => {
    const clean = (u || "").trim() || "user1";
    setUser(clean);
    localStorage.setItem("vault_user", clean);
    rememberUser(clean);
    setUsers((prev) => Array.from(new Set([...prev, clean])));
    window.dispatchEvent(new CustomEvent("vault:userChanged", { detail: clean }));
  };

  const addUser = () => {
    const u = prompt("New user id (e.g. kevin):", "");
    if (!u) return;
    commitUser(u);
  };
  const [deleteUserMutation] = useMutation(DELETE_USER, {
  onError: (e) => alert(e.message),
});

const deleteUser = async () => {
  const u = prompt("Enter user ID to delete:");
  if (!u) return;
  if (!window.confirm(`Delete user "${u}" and their files?`)) return;

  try {
    const res = await deleteUserMutation({ variables: { userID: u, requesterID: user } });
    if (!res?.data?.deleteUser) throw new Error("deleteUser returned false");
    forgetKnownUser(u);
    setUsers((prev) => prev.filter((x) => x !== u));
    if (user === u) {
      const fallback = "admin";
      localStorage.setItem("vault_user", fallback);
      setUser(fallback);
    }
    window.dispatchEvent(new Event("vault:userChanged"));
    alert(`User "${u}" deleted`);
    window.dispatchEvent(new CustomEvent("vault:dataChanged"));
  } catch (err: any) {
    alert(`Failed to delete: ${err?.message || err}`);
  }
};

  const linkStyle: React.CSSProperties = {
    padding: "8px 12px",
    textDecoration: "none",
    borderRadius: 8,
  };
  const activeStyle: React.CSSProperties = {
    background: "#eef3ff",
    border: "1px solid #c9d6ff",
  };

  useEffect(() => {
    const onStorage = () => {
      const u = localStorage.getItem("vault_user") || "user1";
      setUser(u);
      setUsers((prev) => Array.from(new Set([...prev, u, ...loadKnownUsers()])));
      window.dispatchEvent(new CustomEvent("vault:userChanged", { detail: u }));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
useEffect(() => {
  const onDeleted = (e: Event) => {
    const id = (e as CustomEvent<string>).detail;
    setUsers((prev) => prev.filter((x) => x !== id));
    if (user === id) {
      const fallback = "admin";
      localStorage.setItem("vault_user", fallback);
      setUser(fallback);
    }
  };
  window.addEventListener("vault:userDeleted", onDeleted as any);
  return () => window.removeEventListener("vault:userDeleted", onDeleted as any);
}, [user]);
  return (
    <BrowserRouter>
      <header
        style={{
          borderBottom: "1px solid #eee",
          marginBottom: 12,
          padding: "10px 16px",
          display: "flex",
          gap: 10,
          alignItems: "center",
        }}
      >
        <h3 style={{ margin: 0, marginRight: "auto" }}>Open-Drive</h3>

        <nav style={{ display: "flex", gap: 8 }}>
          <NavLink to="/" end style={({ isActive }) => ({ ...linkStyle, ...(isActive ? activeStyle : {}) })}>
            Home
          </NavLink>
          <NavLink to="/folders" style={({ isActive }) => ({ ...linkStyle, ...(isActive ? activeStyle : {}) })}>
            Folders
          </NavLink>
          <NavLink to="/admin" style={({ isActive }) => ({ ...linkStyle, ...(isActive ? activeStyle : {}) })}>
            Admin
          </NavLink>
        </nav>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span>User:</span>
          <select value={user} onChange={(e) => commitUser(e.target.value)} style={{ padding: "6px 8px", minWidth: 160 }}>
            {users.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
          <button onClick={addUser} title="Add user id">＋</button>
          <button onClick={deleteUser} title="Delete user id" style={{ marginLeft: 6 }}>🗑</button>
        </div>
      </header>

      <main className="container" style={{ maxWidth: 1000, margin: "0 auto", padding: 20 }}>
        <Routes>
          <Route
            path="/"
            element={
              <div>
                <UploadZone currentUser={user} />
                <StatsCard ownerID={user} />
                <FilesTable currentUser={user}  />
              </div>
            }
          />
          <Route path="/folders" element={<FoldersPage currentUser={user} />} />
          <Route path="/admin" element={<AdminPanel />} />
          <Route path="*" element={<div style={{ padding: 24 }}>Not Found</div>} />
        </Routes>
      </main>
    </BrowserRouter>
  );
}