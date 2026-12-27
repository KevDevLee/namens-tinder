export default function AppButton({
  href,
  onClick,
  children,
  style = {},
  disabled = false,
}) {
  const baseStyle = {
    background: "#4a90e2",
    color: "white",
    fontSize: 20,
    padding: "14px 18px",
    borderRadius: 12,
    textAlign: "center",
    textDecoration: "none",
    fontWeight: "600",
    border: "1px solid rgba(95, 145, 112, 0.14)",
    boxShadow: "0 3px 10px rgba(65, 74, 67, 0.10)",
    cursor: "pointer",
    display: "block",
  };

  if (href) {
    return (
      <a href={href} style={{ ...baseStyle, ...style }}>
        {children}
      </a>
    );
  }

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        ...baseStyle,
        opacity: disabled ? 0.5 : baseStyle.opacity,
        cursor: disabled ? "not-allowed" : baseStyle.cursor,
        ...style,
      }}
    >
      {children}
    </button>
  );
}
