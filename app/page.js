"use client";

import { motion } from "framer-motion";
import AppBackground from "./components/AppBackground";
import AppCard from "./components/AppCard";
import AppButton from "./components/AppButton";
import { useState, useEffect } from "react";
import { supabase } from "../lib/supabaseClient";
import { useSessionContext } from "./providers/SupabaseSessionProvider";
import { getProfileIdByRole } from "./utils/getProfileIdByRole";
import {
  acceptCoupleInvitation,
  createCoupleInvitation,
} from "./utils/couple";

const inputStyle = {
  width: "100%",
  padding: "12px 14px",
  fontSize: 16,
  borderRadius: 12,
  border: "1px solid #aac7e8",
  outline: "none",
  textAlign: "center",
};

export default function Home() {
  const [hydrated, setHydrated] = useState(false);
  const [gender, setGender] = useState("all");
  const [lastName, setLastName] = useState("");
  const [showLastName, setShowLastName] = useState(true);
  const { session, role, coupleId, loading, signOut } = useSessionContext();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState("login");
  const [registrationRole, setRegistrationRole] = useState("papa");
  const [authError, setAuthError] = useState("");
  const [authNotice, setAuthNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [matchesCount, setMatchesCount] = useState(null);
  const [maybeCount, setMaybeCount] = useState(null);

  const [invitationCode, setInvitationCode] = useState("");
  const [invitationLink, setInvitationLink] = useState("");
  const [coupleMessage, setCoupleMessage] = useState("");

  // Hydration-Fix → verhindert SSR-Fehler
  useEffect(() => {
    setHydrated(true);
  }, []);

  // Load gender + lastName from localStorage (nur im Browser)
  useEffect(() => {
    if (!hydrated) return;

    const storedGender = localStorage.getItem("genderFilter");
    if (storedGender) setGender(storedGender);

    const storedLastName = localStorage.getItem("babyLastName");
    if (storedLastName) setLastName(storedLastName);

    const storedShowLastName = localStorage.getItem("showBabyLastName");
    if (storedShowLastName !== null) {
      setShowLastName(storedShowLastName === "true");
    }
  }, [hydrated]);

  // Save gender
  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem("genderFilter", gender);
  }, [gender, hydrated]);

  // Save last name
  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem("babyLastName", lastName);
  }, [lastName, hydrated]);

  // Save show last name setting
  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem("showBabyLastName", String(showLastName));
  }, [showLastName, hydrated]);

  async function handleAuthSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    setAuthError("");
    setAuthNotice("");
    setSubmitting(true);

    try {
      const { data, error } =
        authMode === "login"
          ? await supabase.auth.signInWithPassword({ email, password })
          : await supabase.auth.signUp({
              email,
              password,
              options: {
                data: { role: registrationRole },
                emailRedirectTo: `${
                  (process.env.NEXT_PUBLIC_APP_URL || window.location.origin)
                    .replace(/\/$/, "")
                }/`,
              },
            });
      if (error) throw error;

      if (authMode === "signup") {
        setAuthNotice(
          data.session
            ? "Konto erstellt. Du bist jetzt eingeloggt."
            : "Konto erstellt. Bitte prüfe dein E-Mail-Postfach und bestätige deine Adresse."
        );
      }
    } catch (err) {
      setAuthError(err.message ?? "Unbekannter Fehler");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateInvitation() {
    try {
      setCoupleMessage("");
      const invitation = await createCoupleInvitation();
      const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || window.location.origin)
        .replace(/\/$/, "");
      const link = `${baseUrl}/?invite=${encodeURIComponent(invitation.code)}&role=${encodeURIComponent(invitation.role)}`;

      setInvitationCode(invitation.code);
      setInvitationLink(link);

      if (navigator.share) {
        await navigator.share({
          title: "Einladung zur Namens-App",
          text: "Registriere dich und vernetze dich mit mir für gemeinsame Namens-Matches.",
          url: link,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(link);
        setCoupleMessage("Einladungslink wurde in die Zwischenablage kopiert.");
      }
    } catch (err) {
      setCoupleMessage(err.message || "Einladung konnte nicht erstellt werden.");
    }
  }

  useEffect(() => {
    if (!hydrated) return;

    const params = new URLSearchParams(window.location.search);
    const codeFromUrl = params.get("invite")?.trim().toUpperCase();
    const invitedRole = params.get("role")?.toLowerCase();
    const storedCode = localStorage.getItem("pendingCoupleInvitation")?.trim().toUpperCase();
    const code = codeFromUrl || storedCode;

    if (code) {
      setInvitationCode(code);
      setAuthMode("signup");
      localStorage.setItem("pendingCoupleInvitation", code);
      if (invitedRole === "papa") setRegistrationRole("mama");
      if (invitedRole === "mama") setRegistrationRole("papa");
    }
  }, [hydrated]);

  useEffect(() => {
    if (!session?.user?.id) return;

    const code = invitationCode || localStorage.getItem("pendingCoupleInvitation")?.trim();
    if (!code) return;

    acceptCoupleInvitation(code)
      .then(() => {
        localStorage.removeItem("pendingCoupleInvitation");
        setCoupleMessage("Partner erfolgreich verbunden!");
        setInvitationCode("");
      })
      .catch((err) => {
        setCoupleMessage(err.message || "Einladung konnte nicht angenommen werden.");
      });
  }, [session?.user?.id, invitationCode]);

  useEffect(() => {
    if (!session?.user?.id || !role) {
      setMatchesCount(null);
      setMaybeCount(null);
      return;
    }

    async function loadMatchesCount() {
      try {
        const otherRole = role === "papa" ? "mama" : "papa";
        const otherUserId = await getProfileIdByRole(otherRole);
        if (!otherUserId) {
          setMatchesCount(0);
          setMaybeCount(0);
          return;
        }

        const fetchDecisions = async (userId) => {
          const pageSize = 1000;
          let all = [];
          let from = 0;

          while (true) {
            const { data, error } = await supabase
              .from("decisions")
              .select("id, name_id, decision")
              .eq("user_id", userId)
              .order("id", { ascending: false })
              .range(from, from + pageSize - 1);

            if (error) {
              console.error("matches count decisions error:", error);
              break;
            }

            if (!data || data.length === 0) break;

            all = all.concat(data);

            if (data.length < pageSize) break;

            from += pageSize;
          }

          return all;
        };

        const [myRows, otherRows] = await Promise.all([
          fetchDecisions(session.user.id),
          fetchDecisions(otherUserId),
        ]);

        const latestMap = (rows) => {
          const map = new Map();
          (rows || []).forEach((row) => {
            if (!map.has(row.name_id)) {
              map.set(row.name_id, row.decision);
            }
          });
          return map;
        };

        const myLatest = latestMap(myRows);
        const otherLatest = latestMap(otherRows);

        const allIds = new Set([
          ...myLatest.keys(),
          ...otherLatest.keys(),
        ]);

        let confirmed = 0;
        let maybe = 0;

        allIds.forEach((nameId) => {
          const mine = myLatest.get(nameId);
          const other = otherLatest.get(nameId);

          if (mine === "like" && other === "like") {
            confirmed += 1;
          } else if (
            (mine === "like" && other === "maybe") ||
            (mine === "maybe" && other === "like") ||
            (mine === "maybe" && other === "maybe")
          ) {
            maybe += 1;
          }
        });

        setMatchesCount(confirmed);
        setMaybeCount(maybe);
      } catch (err) {
        console.error("loadMatchesCount error:", err);
        setMatchesCount(0);
        setMaybeCount(0);
      }
    }

    loadMatchesCount();
  }, [session?.user?.id, role]);

  // verhindert SSR mismatch
  if (!hydrated || loading) {
    return <AppBackground>Loading…</AppBackground>;
  }

  const styleButton = (activeColor, inactiveColor, active) => ({
    padding: "10px 16px",
    borderRadius: 10,
    border: "none",
    fontSize: 16,
    fontWeight: 600,
    background: active ? activeColor : inactiveColor,
    color: active ? "white" : "#1663a6",
    opacity: active ? 1 : 0.6,
    transition: "0.25s ease",
    boxShadow: active ? `0 0 14px ${activeColor}aa` : "none",
  });

  if (!session) {
    return (
      <AppBackground>
        <motion.div
          initial={{ opacity: 0, y: 40, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        >
          <AppCard style={{ gap: 16 }}>
            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15, duration: 0.35 }}
              style={{
                fontSize: 32,
                fontWeight: "800",
                color: "#1663a6",
              }}
            >
              {authMode === "login" ? "Willkommen zurück!" : "Konto erstellen"}
            </motion.h1>

            <form
              onSubmit={handleAuthSubmit}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 12,
                width: "100%",
              }}
            >
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="E-Mail"
                autoComplete="email"
                aria-label="E-Mail-Adresse"
                style={inputStyle}
              />

              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Passwort"
                autoComplete={authMode === "login" ? "current-password" : "new-password"}
                aria-label="Passwort"
                style={inputStyle}
              />

              {authMode === "signup" && (
                <label style={{ display: "flex", flexDirection: "column", gap: 6, color: "#4a4a4a", textAlign: "left" }}>
                  Deine Rolle
                  <select
                    value={registrationRole}
                    onChange={(e) => setRegistrationRole(e.target.value)}
                    style={{
                      ...inputStyle,
                      background: "white",
                      color: "#1663a6",
                      colorScheme: "light",
                    }}
                  >
                    <option value="papa" style={{ color: "#1663a6" }}>
                      Papa
                    </option>
                    <option value="mama" style={{ color: "#1663a6" }}>
                      Mama
                    </option>
                  </select>
                </label>
              )}

              {authMode === "signup" && (
                <input
                  value={invitationCode}
                  onChange={(e) => setInvitationCode(e.target.value.toUpperCase())}
                  placeholder="Einladungscode (optional)"
                  aria-label="Einladungscode"
                  style={inputStyle}
                />
              )}

              {authError && (
                <p style={{ color: "#d7263d", fontSize: 14 }}>{authError}</p>
              )}
              {authNotice && (
                <p role="status" style={{ color: "#166534", fontSize: 14 }}>
                  {authNotice}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                style={{
                  ...inputStyle,
                  cursor: "pointer",
                  background: "#4a90e2",
                  color: "white",
                  fontWeight: 700,
                }}
              >
                {submitting
                  ? "Bitte warten…"
                  : authMode === "login"
                    ? "Einloggen"
                    : "Registrieren"}
              </button>
            </form>
            <button
              type="button"
              onClick={() => {
                setAuthMode(authMode === "login" ? "signup" : "login");
                setAuthError("");
                setAuthNotice("");
              }}
              style={{ border: 0, background: "none", color: "#1663a6", cursor: "pointer", fontSize: 14, fontWeight: 600 }}
            >
              {authMode === "login"
                ? "Noch kein Konto? Jetzt registrieren"
                : "Schon ein Konto? Zum Login"}
            </button>
          </AppCard>
        </motion.div>
      </AppBackground>
    );
  }

  const roleLabel = role === "papa" ? "Papa" : "Mama";

  return (
    <AppBackground>
      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
      >
        <AppCard>
          <motion.h1
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, duration: 0.35 }}
            style={{
              fontSize: 28,
              fontWeight: "800",
              color: "#1663a6",
              marginBottom: 12,
            }}
          >
            Hallo {roleLabel}! 👋
          </motion.h1>

          <p style={{ color: "#4a4a4a", marginBottom: 12 }}>
            Genderfilter & Nachname gelten für beide Elternteile auf diesem
            Gerät.
          </p>

          {/* Nachname Eingabe */}
          <div style={{ marginBottom: 20, width: "100%" }}>
            <input
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Nachname (optional)"
              aria-label="Nachname"
              style={inputStyle}
            />
            <button
              type="button"
              onClick={() => setShowLastName((current) => !current)}
              aria-pressed={showLastName}
              style={{
                width: "100%",
                marginTop: 10,
                border: "1px solid #aac7e8",
                borderRadius: 12,
                background: showLastName ? "#e4f1ff" : "#f1f1f1",
                color: "#1663a6",
                padding: "10px 12px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {showLastName
                ? "Nachname in Swipe-Karten anzeigen ✓"
                : "Nachname in Swipe-Karten ausblenden"}
            </button>
          </div>

          {/* Gender Filter */}
          <div
            style={{
              background: "#ffffffaa",
              padding: "12px 16px",
              borderRadius: 12,
              marginBottom: 24,
              display: "flex",
              gap: 10,
              justifyContent: "center",
              alignItems: "center",
              boxShadow: "0 6px 16px rgba(0,0,0,0.15)",
              backdropFilter: "blur(6px)",
            }}
          >
            <button
              onClick={() => setGender("m")}
              style={styleButton("#4a90e2", "#dbe9ff", gender === "m")}
            >
              👦 Junge
            </button>

            <button
              onClick={() => setGender("w")}
              style={styleButton("#ff97d1", "#ffe4f4", gender === "w")}
            >
              👧 Mädchen
            </button>

            <button
              onClick={() => setGender("all")}
              style={styleButton("#7ab6ff", "#e1efff", gender === "all")}
            >
              ✨ Alle
            </button>
          </div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.35, duration: 0.4 }}
            style={{
              display: "flex",
              flexDirection: "column",
              width: "100%",
              gap: 16,
            }}
          >
            {role === "papa" ? (
              <AppButton href={`/swipe-me?g=${gender}`}>
                Papa Swipe starten
              </AppButton>
            ) : (
              <AppButton
                href={`/swipe-her?g=${gender}`}
                style={{ background: "#7ab6ff" }}
              >
                Mama Swipe starten
              </AppButton>
            )}

            <AppButton
              href="/my-decisions"
              style={{
                background: "#7ab6ff",
                color: "#ffffff",
                fontSize: 21,
              }}
            >
              Meine Likes
            </AppButton>

            <AppButton
              href="/matches"
              style={{
                background: "#cfe7ff",
                color: "#1663a6",
                marginTop: 10,
              }}
            >
              Matches
              {matchesCount !== null ? (
                <span style={{ fontWeight: 700 }}>{` (${matchesCount})`}</span>
              ) : (
                ""
              )}
              {maybeCount !== null ? (
                <span
                  style={{
                    marginLeft: 4,
                    fontSize: 14,
                    opacity: 0.4,
                  }}
                >
                  {`/${maybeCount}`}
                </span>
              ) : (
                ""
              )}
            </AppButton>

            <AppButton
              href="/name-manager"
              style={{
                background: "#ffffffaa",
                color: "#1663a6",
                fontSize: 16,
                padding: "10px 14px",
                marginTop: 6,
              }}
            >
              Namensmanager
            </AppButton>

          </motion.div>
          <div
            style={{
              marginTop: 24,
              width: "100%",
              display: "flex",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <AppButton
              href="/showcase"
              style={{
                background: "#eef4ff",
                color: "#4a5f7a",
                fontSize: 14,
                padding: "8px 12px",
                opacity: 0.85,
                flex: 1,
              }}
            >
              Demo ansehen
            </AppButton>
            <button
              onClick={signOut}
              style={{
                flex: 1,
                border: "1px solid rgba(215,38,61,0.4)",
                color: "#d7263d",
                borderRadius: 12,
                background: "none",
                fontWeight: 600,
                cursor: "pointer",
                padding: "10px 12px",
              }}
            >
              Logout
            </button>
          </div>

          {/* Partner-Einladung für eingeloggte Elternteile */}
          {role && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15, duration: 0.35 }}
              style={{
                marginTop: 32,
                padding: 16,
                borderRadius: 12,
                background: "#f9f9ff",
                boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
              }}
            >
              <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 12 }}>
                Partner einladen
              </h2>
              <p style={{ color: "#4a4a4a", marginBottom: 16 }}>
                Lade deinen Partner ein, um gemeinsam Namen zu entdecken und zu
                liken!
              </p>

              {!coupleId ? (
                <div style={{ width: "100%", marginBottom: 20 }}>
                  <button
                    type="button"
                    onClick={handleCreateInvitation}
                    style={{
                      width: "100%",
                      border: "none",
                      borderRadius: 12,
                      background: "#1663a6",
                      color: "white",
                      padding: "12px 16px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Partner:in einladen
                  </button>
                  {invitationLink && (
                    <div style={{ marginTop: 10, fontSize: 13, color: "#4a4a4a", wordBreak: "break-all" }}>
                      Einladungscode: <strong>{invitationCode}</strong>
                      <br />
                      <a href={invitationLink} style={{ color: "#1663a6" }}>{invitationLink}</a>
                    </div>
                  )}
                </div>
              ) : (
                <p style={{ marginBottom: 20, color: "#166534", fontWeight: 700 }}>
                  Partner:in verbunden
                </p>
              )}

              {coupleMessage && (
                <p role="status" style={{ marginBottom: 16, color: "#1663a6", fontSize: 14 }}>
                  {coupleMessage}
                </p>
              )}
            </motion.div>
          )}
        </AppCard>
      </motion.div>
    </AppBackground>
  );
}
