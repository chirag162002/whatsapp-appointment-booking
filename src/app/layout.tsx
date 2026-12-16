import type { Metadata } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = { title: "Clinic bookings", robots: { index: false } };

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Every page is rendered per request, so its scripts can carry that request's CSP nonce.
  await connection();
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
