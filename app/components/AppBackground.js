export default function AppBackground({ children, background }) {
  return (
    <main
      className="app-background"
      style={{
        minHeight: "100dvh",
        width: "100%",
        background: background
          ? background
          : "linear-gradient(180deg, #f7f2e8 0%, #eee5d4 100%)",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        padding: 20,
        overflowY: "auto",
      }}
    >
      {children}
    </main>
  );
}
