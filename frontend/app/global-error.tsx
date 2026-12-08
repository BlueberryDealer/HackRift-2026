"use client";

// Last-resort boundary: catches errors in the root layout itself, so it renders its own <html>.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", maxWidth: 560, margin: "4rem auto", padding: "0 1rem" }}>
        <h1>Scholaria hit a problem</h1>
        <p>Sorry about that. Please try again in a moment.</p>
        <p>
          <button type="button" onClick={reset}>
            Try again
          </button>{" "}
          or <a href="/check">go back to the form</a>.
        </p>
      </body>
    </html>
  );
}
