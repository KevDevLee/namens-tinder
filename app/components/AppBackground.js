export default function AppBackground({ children, background }) {
  return (
    <main
      className="app-background"
      style={{
        minHeight: "100dvh",
        width: "100%",
        background: background
          ? background
          : "linear-gradient(180deg, #3a8de0 0%, #6fbaff 100%)",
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
