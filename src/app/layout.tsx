import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kairo — Your personal intelligence",
  description:
    "A personal AI workspace for clear answers, live research, runnable code, visual creation, and permission-based Mac actions.",
};

export const viewport: Viewport = {
  themeColor: "#11130f",
  colorScheme: "light dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
