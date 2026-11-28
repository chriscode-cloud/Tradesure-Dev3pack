"use client";

/** Last-resort boundary: if the root layout fails, inline styles are the only safe styling. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#f6f2e9", color: "#14231c", fontFamily: "system-ui, sans-serif", padding: 24 }}>
        <div style={{ maxWidth: 480, textAlign: "center" }}>
          <p style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.14em", textTransform: "uppercase", color: "#0f3d2e" }}>TradeSure</p>
          <h1 style={{ fontSize: 28, margin: "12px 0 8px" }}>We couldn&rsquo;t start the app</h1>
          <p style={{ fontSize: 14, lineHeight: 1.6, color: "#69705f" }}>
            Refresh the page. If it keeps happening, check your connection and try again in a few minutes.
          </p>
          {error.digest && <p style={{ fontSize: 11, fontFamily: "monospace", color: "#69705f" }}>Reference: {error.digest}</p>}
          <button
            type="button"
            onClick={reset}
            style={{ marginTop: 24, border: 0, borderRadius: 999, background: "#0f3d2e", color: "#f6f2e9", padding: "12px 22px", fontSize: 14, fontWeight: 600, cursor: "pointer" }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
