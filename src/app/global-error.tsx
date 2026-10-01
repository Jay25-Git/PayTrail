"use client";

/** Last-resort boundary when the root layout itself fails. It must render its own <html> and <body>. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
          padding: 24,
          textAlign: "center",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <h1 style={{ fontSize: 20, margin: 0 }}>Something went wrong</h1>
        <p style={{ margin: 0, maxWidth: 320, color: "#6b7280", fontSize: 14 }}>
          PayTrail could not load. Your saved payments are safe. Try again in a moment.
        </p>
        <button
          onClick={reset}
          style={{ background: "#1d4ed8", color: "#fff", border: 0, borderRadius: 8, padding: "10px 20px", fontSize: 16 }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
