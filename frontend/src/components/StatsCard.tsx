/**
 * StatsCard displays storage statistics for the user, including used storage,
 * original storage size, and deduplication savings in bytes and percentages.
 * 
 * @component
 * @param {Object} props - Component props
 * @param {string} props.currentUser - ID of the logged-in user
 * @returns {JSX.Element} Rendered stats card with storage details
 */
import React from "react";
import { useQuery } from "@apollo/client";
import { Q_STATS } from "../graphql";

const USER_ID = import.meta.env.VITE_USER_ID as string;

export default function StatsCard({ownerID}:{ownerID: string}) {
  const { data, loading } = useQuery(Q_STATS, { variables: { ownerID: USER_ID }});
  if (loading) return <p>Loading stats…</p>;

  const s = data?.storageStats;
  if (!s) return null;

  return (
    <div style={{ padding: 12, border: "1px solid #eee", borderRadius: 8, marginTop: 12 }}>
      <b>Storage</b>
      <div>Used (deduped): {s.usedBytes} bytes</div>
      <div>Original: {s.originalBytes} bytes</div>
      <div>Savings: {s.savingsBytes} bytes ({(s.savingsPercent*100).toFixed(2)}%)</div>
    </div>
  );
}
