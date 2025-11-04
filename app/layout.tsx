export const metadata = {
  title: "Chinese Dota 2 Players 2025 Tier 1",
  description: "Aggregates Chinese players who played in Liquipedia Tier 1 tournaments in 2025.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial', margin: 0 }}>
        {children}
      </body>
    </html>
  );
}
