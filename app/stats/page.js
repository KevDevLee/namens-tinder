"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";

import AppBackground from "../components/AppBackground";
import AppCard from "../components/AppCard";
import BackButton from "../components/BackButton";
import HomeButton from "../components/HomeButton";
import AppButton from "../components/AppButton";
import { useRoleGuard } from "../hooks/useRoleGuard";
import { getOwnCoupleId } from "../utils/couple";

export default function StatsPage() {
  const [stats, setStats] = useState(null);
  const { loading: authLoading, allowed } = useRoleGuard();

  useEffect(() => {
    if (authLoading || !allowed) return;
    loadStats();
  }, [authLoading, allowed]);

  async function loadStats() {
    async function fetchAllDecisions() {
      const pageSize = 1000;
      let all = [];
      let from = 0;

      while (true) {
        const { data, error } = await supabase
          .from("decisions")
          .select("id, user_id, decision, name_id")
          .order("id")
          .range(from, from + pageSize - 1);

        if (error) {
          console.error("stats load error:", error);
          break;
        }

        if (!data || data.length === 0) break;

        all = all.concat(data);

        if (data.length < pageSize) break;

        from += pageSize;
      }

      return all;
    }

    const coupleId = await getOwnCoupleId();
    if (!coupleId) {
      setStats({ papa: { like: 0, nope: 0, maybe: 0 }, mama: { like: 0, nope: 0, maybe: 0 } });
      return;
    }

    const [{ data: profileRows }, data] = await Promise.all([
      supabase.from("profiles").select("id, role").eq("couple_id", coupleId),
      fetchAllDecisions(),
    ]);

    if (!data || !profileRows) return;

    const roleMap = profileRows.reduce((acc, row) => {
      const key = (row.role || "").toLowerCase();
      acc[key] = row.id;
      return acc;
    }, {});

    const papaId = roleMap.papa;
    const mamaId = roleMap.mama;

    const latestPerUserName = new Map();
    data.forEach((row) => {
      const key = `${row.user_id}-${row.name_id}`;
      const existing = latestPerUserName.get(key);
      if (!existing || row.id > existing.id) {
        latestPerUserName.set(key, row);
      }
    });

    const makeCount = (userId, type) => {
      let count = 0;
      latestPerUserName.forEach((row) => {
        if (row.user_id === userId && row.decision === type) count += 1;
      });
      return count;
    };

    setStats({
      papa: {
        like: makeCount(papaId, "like"),
        nope: makeCount(papaId, "nope"),
        maybe: makeCount(papaId, "maybe"),
      },
      mama: {
        like: makeCount(mamaId, "like"),
        nope: makeCount(mamaId, "nope"),
        maybe: makeCount(mamaId, "maybe"),
      },
    });
  }

  if (authLoading || !allowed) {
    return <AppBackground>Loading…</AppBackground>;
  }

  if (!stats) {
    return <AppBackground>Loading…</AppBackground>;
  }

  return (
    <AppBackground>
      <AppCard
        style={{
          paddingBottom: 40,
          textAlign: "center",
          color: "#1663a6",
          fontWeight: 600,
          position: "relative",
        }}
      >
        <BackButton />
        <HomeButton />

        <h1
          style={{
            fontSize: 26,
            fontWeight: 800,
            color: "#1663a6",
            marginBottom: 20,
          }}
        >
          Statistik
        </h1>

        {/* PAPA */}
        <h2 style={{ fontSize: 20, marginBottom: 8, color: "#1663a6" }}>
          Papa
        </h2>

        <p>Likes: {stats.papa.like}</p>
        <p>Nopes: {stats.papa.nope}</p>
        <p>Vielleicht: {stats.papa.maybe}</p>

        <div style={{ height: 20 }} />

        {/* MAMA */}
        <h2 style={{ fontSize: 20, marginBottom: 8, color: "#1663a6" }}>
          Mama
        </h2>

        <p>Likes: {stats.mama.like}</p>
        <p>Nopes: {stats.mama.nope}</p>
        <p>Vielleicht: {stats.mama.maybe}</p>

        <div style={{ height: 30 }} />

        <AppButton href="/stats-details">
          Details anzeigen
        </AppButton>
      </AppCard>
    </AppBackground>
  );
}
