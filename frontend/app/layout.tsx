import "./globals.css";

export const metadata = {
  title: "NEXA CX",
  description: "AI Customer Experience Operating System"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
