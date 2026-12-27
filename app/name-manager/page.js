"use client";

import { useState, useEffect, useRef } from "react";
import { AnimatePresence, motion, useAnimation } from "framer-motion";
import { supabase } from "../../lib/supabaseClient";
import AppBackground from "../components/AppBackground";
import { fetchAllNames } from "../utils/fetchAllNames";
import AppCard from "../components/AppCard";
import BackButton from "../components/BackButton";
import AppButton from "../components/AppButton";
import { useRoleGuard } from "../hooks/useRoleGuard";

export default function NameManagerPage() {
  const { user, loading: authLoading, allowed } = useRoleGuard();
  const [names, setNames] = useState([]);
  const [letter, setLetter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [sortOrder, setSortOrder] = useState("asc"); // "asc" | "desc"
  const [selectedName, setSelectedName] = useState(null);
  const [decisionMap, setDecisionMap] = useState({});
  const [actionBusy, setActionBusy] = useState(false);
  const [showOnlyOpen, setShowOnlyOpen] = useState(false);
  const dragActiveRef = useRef(false);

  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

  // ----------------------------------------
  // LOAD NAMES
  // ----------------------------------------
  useEffect(() => {
    if (authLoading || !allowed) return;

    let cancelled = false;

    async function load() {
      const all = await fetchAllNames("all");
      if (!cancelled) setNames(all);
    }

    load();

    const reload = localStorage.getItem("reload-names");
    if (reload) {
      load().then(() => localStorage.removeItem("reload-names"));
    }

    return () => {
      cancelled = true;
    };
  }, [authLoading, allowed]);

  // ----------------------------------------
  // LOAD DECISIONS
  // ----------------------------------------
  useEffect(() => {
    if (authLoading || !allowed || !user?.id) return;

    let cancelled = false;

    async function loadAllDecisions() {
      const pageSize = 1000;
      let from = 0;
      const latest = {};

      while (true) {
        const { data, error } = await supabase
          .from("decisions")
          .select("id, name_id, decision")
          .eq("user_id", user.id)
          .order("id", { ascending: false })
          .range(from, from + pageSize - 1);

        if (error) {
          console.error("name-manager decisions load error:", error);
          break;
        }

        if (!data || data.length === 0) break;

        for (const entry of data) {
          if (!latest[entry.name_id]) {
            latest[entry.name_id] = entry.decision;
          }
        }

        if (data.length < pageSize) break;
        from += pageSize;
      }

      if (!cancelled) {
        setDecisionMap(latest);
      }
    }

    loadAllDecisions();

    return () => {
      cancelled = true;
    };
  }, [authLoading, allowed, user?.id]);

  // Close modal on ESC
  useEffect(() => {
    if (!selectedName) return;

    function handleKey(e) {
      if (e.key === "Escape") {
        setSelectedName(null);
      }
    }

    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [selectedName]);

  const swipeThreshold = 80;

  async function handleDecision(decision, targetName = selectedName) {
    if (!targetName || !user?.id) return;
    if (decisionMap[targetName.id] === decision) return;

    setActionBusy(true);

    const { error } = await supabase
      .from("decisions")
      .upsert(
        {
          user_id: user.id,
          name_id: targetName.id,
          decision,
        },
        { onConflict: "user_id,name_id" }
      );

    if (error) {
      console.error("save decision error:", error);
    } else {
      setDecisionMap((prev) => ({
        ...prev,
        [targetName.id]: decision,
      }));
    }

    setActionBusy(false);
  }

  async function handleClearDecision(targetName = selectedName) {
    if (!targetName || !user?.id) return;
    if (!decisionMap[targetName.id]) return;

    setActionBusy(true);

    const { error } = await supabase
      .from("decisions")
      .delete()
      .eq("user_id", user.id)
      .eq("name_id", targetName.id);

    if (error) {
      console.error("delete decision error:", error);
    } else {
      setDecisionMap((prev) => {
        const next = { ...prev };
        delete next[targetName.id];
        return next;
      });
    }

    setActionBusy(false);
  }

  if (authLoading || !allowed) {
    return <AppBackground>Loading…</AppBackground>;
  }

  // ----------------------------------------
  // FILTER + SEARCH + SORT
  // ----------------------------------------
  const filteredNames = names
    .filter((n) => {
      if (letter !== "ALL" && !n.name.toUpperCase().startsWith(letter))
        return false;
      if (search.trim() !== "" && !n.name.toLowerCase().includes(search.toLowerCase()))
        return false;
      if (showOnlyOpen && decisionMap[n.id]) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortOrder === "asc") return a.name.localeCompare(b.name);
      return b.name.localeCompare(a.name);
    });

  return (
    <AppBackground>
      <AppCard
        style={{
          paddingBottom: 40,
          maxHeight: "90vh",
          overflow: "hidden",
          width: "100%",
          maxWidth: 560,
          position: "relative",
        }}
      >
        <BackButton />

        <h1
          style={{
            color: "#3f464d",
            fontSize: 28,
            marginBottom: 16,
            marginTop: 6,
            textAlign: "center",
            fontWeight: 800,
          }}
        >
          Namensmanager
        </h1>

        {/* SEARCH + ADD */}
        <div
          style={{
            width: "100%",
            display: "grid",
            gridTemplateColumns: "minmax(0, 1fr) auto",
            gap: 8,
            marginBottom: 10,
          }}
        >
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Namen suchen…"
            aria-label="Namen suchen"
            style={{
              width: "100%",
              minWidth: 0,
              padding: "10px 12px",
              borderRadius: 10,
              border: "1px solid #dbe5ec",
              fontSize: 15,
              outline: "none",
              background: "#ffffff",
              color: "#3f464d",
            }}
          />
          <AppButton
            href="/add-name"
            style={{
              background: "#cee1d3",
              color: "#355844",
              fontSize: 14,
              padding: "10px 12px",
              borderRadius: 10,
              whiteSpace: "nowrap",
              boxShadow: "none",
            }}
          >
            + Hinzufügen
          </AppButton>
        </div>

        {/* COMPACT FILTERS */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 8,
            width: "100%",
            marginBottom: 10,
          }}
        >
          <button
            onClick={() => setShowOnlyOpen((prev) => !prev)}
            style={{
              padding: "8px 10px",
              borderRadius: 10,
              border: "1px solid rgba(95,145,112,0.12)",
              background: showOnlyOpen ? "#cee1d3" : "#edf3f8",
              color: showOnlyOpen ? "#355844" : "#526275",
              fontWeight: 700,
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            {showOnlyOpen ? "Nur offene: An" : "Nur offene"}
          </button>

          <button
            onClick={() => setSortOrder(sortOrder === "asc" ? "desc" : "asc")}
            style={{
              padding: "8px 10px",
              borderRadius: 10,
              border: "1px solid rgba(95,145,112,0.12)",
              background: "#edf3f8",
              color: "#526275",
              fontWeight: 700,
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            {sortOrder === "asc" ? "A–Z" : "Z–A"}
          </button>
        </div>

        {/* HORIZONTAL LETTERS */}
        <div
          style={{
            width: "100%",
            display: "flex",
            gap: 5,
            overflowX: "auto",
            paddingBottom: 8,
            marginBottom: 4,
          }}
        >
          <button
            onClick={() => setLetter("ALL")}
            style={{
              minWidth: 44,
              height: 34,
              borderRadius: 9,
              border: "1px solid rgba(95,145,112,0.12)",
              fontWeight: 700,
              background: letter === "ALL" ? "#cee1d3" : "#edf3f8",
              color: letter === "ALL" ? "#355844" : "#526275",
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            Alle
          </button>
          {letters.map((l) => (
            <button
              key={l}
              onClick={() => setLetter(l)}
              style={{
                minWidth: 34,
                height: 34,
                borderRadius: 9,
                border: "1px solid rgba(95,145,112,0.12)",
                fontWeight: 700,
                background: letter === l ? "#cee1d3" : "#ffffff",
                color: letter === l ? "#355844" : "#526275",
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              {l}
            </button>
          ))}
        </div>

        {/* NAME LIST */}
        <div
          style={{
            width: "100%",
            flex: 1,
            maxHeight: "58vh",
            overflowY: "auto",
            paddingRight: 2,
          }}
        >
          {filteredNames.length === 0 ? (
            <p
              style={{
                color: "#526275",
                textAlign: "center",
                marginTop: 24,
              }}
            >
              Keine Namen gefunden.
            </p>
          ) : (
            <AnimatePresence presenceAffectsLayout>
              {filteredNames.map((n) => {
                const status = decisionMap[n.id] || "open";
                const statusStyle = decisionStatusStyles[status];
                const isOpen = status === "open";
                const canSwipe = showOnlyOpen && isOpen;

                return (
                  <NameListRow
                    key={n.id}
                    nameData={n}
                    statusStyle={statusStyle}
                    isOpen={isOpen}
                    canSwipe={canSwipe}
                    swipeThreshold={swipeThreshold}
                    dragActiveRef={dragActiveRef}
                    onSelect={() => setSelectedName(n)}
                    onSwipeDecision={(decision) => handleDecision(decision, n)}
                    onQuickDecision={
                      isOpen
                        ? (decision) => handleDecision(decision, n)
                        : undefined
                    }
                    decisionMap={decisionMap}
                  />
                );
              })}
            </AnimatePresence>
          )}
        </div>
        
        {selectedName && (
          <NameDecisionModal
            name={selectedName}
            decision={decisionMap[selectedName.id] || null}
            busy={actionBusy}
            onSelect={(decision) => handleDecision(decision, selectedName)}
            onRemove={() => handleClearDecision(selectedName)}
            onClose={() => setSelectedName(null)}
          />
        )}
      </AppCard>

    </AppBackground>
  );
}

const decisionStatusStyles = {
  like: { label: "Like", bg: "#e2efe6", color: "#355844" },
  maybe: { label: "Maybe", bg: "#f6edc9", color: "#725d18" },
  nope: { label: "Nope", bg: "#f7dfdb", color: "#6f3029" },
  open: { label: "Offen", bg: "#edf3f8", color: "#526275" },
};

function NameListRow({
  nameData,
  statusStyle,
  isOpen,
  canSwipe,
  swipeThreshold,
  dragActiveRef,
  onSelect,
  onSwipeDecision,
  onQuickDecision,
  decisionMap,
}) {
  const controls = useAnimation();
  const pendingRef = useRef(null);
  const [pendingDecision, setPendingDecision] = useState(null);

  useEffect(() => {
    if (!canSwipe && pendingRef.current !== null) {
      pendingRef.current = null;
      setPendingDecision(null);
    }
  }, [canSwipe]);

  const baseBackground = isOpen ? "#f7fbff" : "white";
  const highlightBackground =
    pendingDecision && swipeHighlight[pendingDecision]
      ? swipeHighlight[pendingDecision]
      : baseBackground;

  return (
    <motion.div
      layout
      layoutId={`name-${nameData.id}`}
      role="button"
      tabIndex={0}
      onClick={() => {
        if (dragActiveRef.current) return;
        onSelect();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      animate={controls}
      exit={{ x: 220, opacity: 0 }}
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        background: highlightBackground,
        padding: "10px 12px",
        marginBottom: 6,
        borderRadius: 8,
        border: "1px solid rgba(95,145,112,0.12)",
        boxShadow: "none",
        cursor: "pointer",
        transition: "background 0.15s ease",
      }}
      drag={canSwipe ? "x" : false}
      dragConstraints={canSwipe ? { left: -120, right: 120 } : undefined}
      dragElastic={0.2}
      dragMomentum={false}
      transition={{
        layout: { type: "spring", stiffness: 400, damping: 32 },
      }}
      whileTap={{ scale: canSwipe ? 0.98 : 1 }}
      onDrag={(event, info) => {
        if (!canSwipe) return;
        if (info.offset.x < -swipeThreshold) {
          setPendingDecision("nope");
          pendingRef.current = "nope";
          controls.start({ x: -200, opacity: 0 });
        } else if (info.offset.x > swipeThreshold) {
          setPendingDecision("like");
          pendingRef.current = "like";
          controls.start({ x: 200, opacity: 0 });
        } else {
          setPendingDecision(null);
          controls.start({ x: 0, opacity: 1 });
        }
      }}
      onDragEnd={(event, info) => {
        if (!canSwipe) return;
        if (info.offset.x < -swipeThreshold) {
          onSwipeDecision("nope");
        } else if (info.offset.x > swipeThreshold) {
          onSwipeDecision("like");
        } else {
          controls.start({ x: 0, opacity: 1 });
        }
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          flex: 1,
          minWidth: 0,
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: "50%",
            overflow: "hidden",
            flexShrink: 0,
            position: "relative",
          }}
        >
          <motion.div
            layoutId={`avatar-${nameData.id}`}
            style={{
              width: "100%",
              height: "100%",
              borderRadius: "50%",
              position: "absolute",
              top: 0,
              left: 0,
              background:
                nameData.gender === "m"
                  ? "#edf3f8"
                  : nameData.gender === "w"
                  ? "#f1edf5"
                  : "#edf0ed",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 18,
              fontWeight: 600,
              color: "#1663a6",
              textTransform: "uppercase",
            }}
          >
            {nameData.name.charAt(0)}
          </motion.div>
        </div>

        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <motion.div
            style={{
              fontSize: 16,
              fontWeight: 500,
              color: "#333",
              overflow: "hidden",
              whiteSpace: "nowrap",
              textOverflow: "ellipsis",
            }}
          >
            {nameData.name}
          </motion.div>

          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <motion.div
              style={{
                fontSize: 14,
                fontWeight: 400,
                color: "#666",
                overflow: "hidden",
                whiteSpace: "nowrap",
                textOverflow: "ellipsis",
                flex: 1,
              }}
            >
              {/* GENDER INDICATOR */}
              {nameData.gender === "m" && (
                <span
                  style={{
                    display: "inline-block",
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: "#4caf50",
                    marginRight: 4,
                  }}
                />
              )}
              {nameData.gender === "w" && (
                <span
                  style={{
                    display: "inline-block",
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: "#f50057",
                    marginRight: 4,
                  }}
                />
              )}
              {nameData.gender === "d" && (
                <span
                  style={{
                    display: "inline-block",
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: "#2196f3",
                    marginRight: 4,
                  }}
                />
              )}
              {nameData.gender === "nb" && (
                <span
                  style={{
                    display: "inline-block",
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: "#9c27b0",
                    marginRight: 4,
                  }}
                />
              )}

              <span
                style={{
                  fontSize: 14,
                  fontWeight: 500,
                  color: "#333",
                }}
              >
                {statusStyle.label}
              </span>
            </motion.div>

            <motion.div
              style={{
                fontSize: 14,
                fontWeight: 600,
                color: statusStyle.color,
                padding: "4px 8px",
                borderRadius: 12,
                background: statusStyle.bg,
                whiteSpace: "nowrap",
              }}
            >
              {/* DECISION CHIP */}
              {decisionMap[nameData.id] === "like" && "Gefällt mir"}
              {decisionMap[nameData.id] === "maybe" && "Vielleicht"}
              {decisionMap[nameData.id] === "nope" && "Gefällt mir nicht"}
              {decisionMap[nameData.id] === undefined && "Entscheidung offen"}
            </motion.div>
          </div>
        </div>
      </div>

      {/* SWIPE PENDING INDICATOR */}
      {canSwipe && pendingDecision && (
        <motion.div
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            width: 120,
            height: 120,
            borderRadius: "50%",
            background:
              pendingDecision === "like"
                ? "rgba(76,175,80,0.2)"
                : "rgba(244,0,87,0.2)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 32,
            fontWeight: 800,
            color:
              pendingDecision === "like"
                ? "rgba(76,175,80,0.8)"
                : "rgba(244,0,87,0.8)",
            translate: "-50% -50%",
            zIndex: 10,
          }}
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          exit={{ scale: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
        >
          {pendingDecision === "like" ? "👍" : "👎"}
        </motion.div>
      )}
    </motion.div>
  );
}

const swipeHighlight = {
  like: "rgba(76,175,80,0.1)",
  nope: "rgba(244,0,87,0.1)",
};

const decisionStyles = {
  like: {
    label: "Like",
    color: "#cee1d3",
    textColor: "#355844",
    inactiveColor: "#edf5ef",
  },
  maybe: {
    label: "Maybe",
    color: "#f4e7ad",
    textColor: "#725d18",
    inactiveColor: "#faf4dc",
  },
  nope: {
    label: "Nope",
    color: "#f3c7c0",
    textColor: "#6f3029",
    inactiveColor: "#fae8e4",
  },
};

function NameDecisionModal({ name, decision, busy, onSelect, onRemove, onClose }) {
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(47,59,69,0.28)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
        padding: 16,
      }}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 360,
          background: "white",
          borderRadius: 18,
          border: "1px solid rgba(95,145,112,0.18)",
          padding: "28px 22px 22px",
          position: "relative",
          textAlign: "center",
        }}
      >
        <button
          onClick={onClose}
          style={{
            position: "absolute",
            top: 12,
            right: 12,
            border: "none",
            background: "transparent",
            fontSize: 20,
            cursor: "pointer",
            color: "#526275",
          }}
          aria-label="Schließen"
        >
          ×
        </button>

        <p
          style={{
            fontSize: 13,
            textTransform: "uppercase",
            letterSpacing: 1,
            color: "#7d8fa6",
            marginBottom: 6,
          }}
        >
          Entscheidung für
        </p>
        <h2
          style={{
            fontSize: 30,
            color: "#3f464d",
            marginBottom: 22,
            fontWeight: 800,
          }}
        >
          {name.name}
        </h2>

        <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
          {Object.entries(decisionStyles).map(([key, config]) => {
            const active = decision === key;
            return (
              <button
                key={key}
                onClick={() => onSelect(key)}
                disabled={busy}
                style={{
                  flex: 1,
                  padding: "12px 8px",
                  borderRadius: 10,
                  border: active
                    ? `1px solid ${config.color}`
                    : `1px solid ${config.inactiveColor}`,
                  background: active ? config.color : config.inactiveColor,
                  color: active ? config.textColor : config.textColor,
                  opacity: busy ? 0.6 : 1,
                }}
              >
                {config.label}
              </button>
            );
          })}
        </div>

        <button
          onClick={onRemove}
          disabled={!decision || busy}
          style={{
            width: "100%",
            padding: "10px 14px",
            borderRadius: 10,
            border: "1px solid #e4d9d6",
            background: decision ? "#f7dfdb" : "#f6f3ef",
            color: decision ? "#6f3029" : "#9aa7bb",
            fontWeight: 600,
            cursor: !decision || busy ? "not-allowed" : "pointer",
            marginBottom: 12,
          }}
        >
          Entscheidung verwerfen
        </button>

        <button
          onClick={onClose}
          style={{
            width: "100%",
            padding: "10px 14px",
            borderRadius: 10,
            border: "1px solid #e5dfd4",
            background: "#f7f2e8",
            color: "#526275",
            fontWeight: 700,
            fontSize: 15,
            cursor: "pointer",
          }}
        >
          Schließen
        </button>
      </div>
    </div>
  );
}
