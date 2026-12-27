"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import AppBackground from "../components/AppBackground";
import AppCard from "../components/AppCard";
import BackButton from "../components/BackButton";
import { useRoleGuard } from "../hooks/useRoleGuard";

const tabs = [
  { key: "like", label: "Likes" },
  { key: "maybe", label: "Maybe" },
  { key: "nope", label: "Nopes" },
];

export default function MyDecisionsPage() {
  const { user, loading, allowed } = useRoleGuard();
  const [entries, setEntries] = useState({
    like: [],
    maybe: [],
    nope: [],
  });
  const [busy, setBusy] = useState(true);
  const [activeTab, setActiveTab] = useState("like");

  useEffect(() => {
    if (loading || !allowed || !user?.id) return;

    async function load() {
      setBusy(true);

      async function fetchAllMyDecisions() {
        const pageSize = 1000;
        let all = [];
        let from = 0;

        while (true) {
          const { data, error } = await supabase
            .from("decisions")
            .select("id, name_id, decision, names(name, gender)")
            .eq("user_id", user.id)
            .order("id", { ascending: false })
            .range(from, from + pageSize - 1);

          if (error) {
            console.error("my-decisions load error:", error);
            break;
          }

          if (!data || data.length === 0) break;

          all = all.concat(data);

          if (data.length < pageSize) break;

          from += pageSize;
        }

        return all;
      }

      const data = await fetchAllMyDecisions();

      if (data) {
        const latestByName = new Map();
        data.forEach((row) => {
          if (!latestByName.has(row.name_id)) {
            latestByName.set(row.name_id, row);
          }
        });

        const grouped = { like: [], maybe: [], nope: [] };
        latestByName.forEach((row) => {
          const decision = row.decision;
          if (!grouped[decision]) grouped[decision] = [];
          const normalizedGender = (row.names?.gender || "").toLowerCase();
          grouped[decision].push({
            id: row.id,
            name_id: row.name_id,
            name: row.names?.name || "Unbekannt",
            gender:
              normalizedGender === "m" || normalizedGender === "w"
                ? normalizedGender
                : normalizedGender || null,
          });
        });

        Object.keys(grouped).forEach((key) => {
          grouped[key].sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
          );
        });

        setEntries(grouped);
      }

      setBusy(false);
    }

    load();
  }, [loading, allowed, user?.id]);

  if (loading || !allowed || busy) {
    return <AppBackground>Loading…</AppBackground>;
  }

  const list = entries[activeTab] || [];

  async function removeDecision(idToDelete) {
    if (!user?.id) return;

    const target = entries[activeTab].find((item) => item.id === idToDelete);
    if (!target) return;

    await supabase
      .from("decisions")
      .delete()
      .eq("user_id", user.id)
      .eq("name_id", target.name_id);

    setEntries((prev) => {
      const copy = structuredClone(prev);
      ["like", "maybe", "nope"].forEach((type) => {
        copy[type] = copy[type].filter((item) => item.id !== idToDelete);
      });
      return copy;
    });
  }

  return (
    <AppBackground>
      <AppCard
        style={{
          gap: 18,
          paddingBottom: 32,
          width: "100%",
          maxHeight: "90vh",
          overflow: "hidden",
          position: "relative",
        }}
      >
        <BackButton />
        <h1
          style={{
            fontSize: 26,
            color: "#1663a6",
            fontWeight: 800,
            marginBottom: 4,
          }}
        >
          Meine Entscheidungen
        </h1>
        <p style={{ color: "#4a4a4a", marginBottom: 8 }}>
          Hier findest du alle Namen, die du bereits bewertet hast.
        </p>

        <div
          style={{
            display: "flex",
            marginBottom: 4,
            gap: 6,
            width: "100%",
          }}
        >
          {tabs.map((tab) => (
            <TabButton
              key={tab.key}
              tabKey={tab.key}
              active={activeTab === tab.key}
              label={`${tab.label} (${entries[tab.key]?.length || 0})`}
              onClick={() => setActiveTab(tab.key)}
            />
          ))}
        </div>

        <div
          style={{
            width: "100%",
            flex: 1,
            overflowY: "auto",
            paddingRight: 6,
          }}
        >
          {list.length === 0 ? (
            <p style={{ color: "#777", fontSize: 14 }}>Keine Einträge.</p>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 12,
              }}
            >
              <GenderList
                title="Jungen"
                items={list.filter((i) => i.gender === "m")}
                onRemove={removeDecision}
              />
              <GenderList
                title="Mädchen"
                items={list.filter((i) => i.gender === "w")}
                onRemove={removeDecision}
              />

              {list.some((i) => i.gender !== "m" && i.gender !== "w") && (
                <div style={{ gridColumn: "1 / span 2" }}>
                  <GenderList
                    title="✨ Ohne Zuordnung"
                    items={list.filter((i) => i.gender !== "m" && i.gender !== "w")}
                    onRemove={removeDecision}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </AppCard>
    </AppBackground>
  );
}

function GenderList({ title, items, onRemove }) {
  return (
    <div>
      <h3 style={{ color: "#1663a6", marginBottom: 8 }}>{title}</h3>
      {items.length === 0 ? (
        <p style={{ color: "#999", fontSize: 13 }}>Keine Einträge</p>
      ) : (
        items.map((item) => (
          <div
            key={item.id}
            style={{
              background: "#ffffff",
              borderRadius: 8,
              padding: "10px 12px",
              marginBottom: 8,
              boxShadow: "0 4px 10px rgba(0,0,0,0.1)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              color: "#1663a6",
              fontWeight: 600,
              gap: 12,
            }}
          >
            <span>{item.name}</span>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {/* {item.gender && (
                <span style={{ opacity: 0.7 }}>
                  {item.gender === "m" ? "👦" : item.gender === "w" ? "👧" : "✨"}
                </span>
              )} */}
              <button
                onClick={() => onRemove?.(item.id)}
                style={{
                  background: "#f3c7c0",
                  border: "1px solid rgba(111,48,41,0.12)",
                  padding: "4px 8px",
                  borderRadius: 6,
                  color: "#6f3029",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                X
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

function TabButton({ active, tabKey, label, onClick }) {
  const tabColors = {
    like: {
      activeBackground: "#cee1d3",
      activeColor: "#355844",
      inactiveBackground: "#eef5f0",
      inactiveColor: "#355844",
    },
    maybe: {
      activeBackground: "#f4e7ad",
      activeColor: "#725d18",
      inactiveBackground: "#faf4d7",
      inactiveColor: "#725d18",
    },
    nope: {
      activeBackground: "#f3c7c0",
      activeColor: "#6f3029",
      inactiveBackground: "#fae8e4",
      inactiveColor: "#6f3029",
    },
  };

  const colors = tabColors[tabKey] || tabColors.like;

  return (
    <button
      onClick={onClick}
      style={{
        flex: 1,
        padding: "10px 12px",
        border: "none",
        borderRadius: 10,
        background: active ? colors.activeBackground : colors.inactiveBackground,
        color: active ? colors.activeColor : colors.inactiveColor,
        fontSize: 16,
        fontWeight: 600,
        cursor: "pointer",
      }}
    >
      {label}
    </button>
  );
}
