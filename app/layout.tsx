import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Family Forest",
  description: "A local family tree.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full antialiased">{children}</body>
    </html>
  );
}
