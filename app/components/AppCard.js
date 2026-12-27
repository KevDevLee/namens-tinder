export default function AppCard({ children, style = {} }) {
  return (
    <div
      style={{
        background: "white",
        width: "100%",
        maxWidth: 380,
        borderRadius: 20,
        padding: "32px 28px",
        border: "1px solid rgba(95, 145, 112, 0.14)",
        boxShadow: "0 8px 22px rgba(65, 74, 67, 0.10)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        ...style,
      }}
    >
      {children}
    </div>
  );
}
