import type { Metadata } from "next";
import { Inter, Noto_Sans_Devanagari } from "next/font/google";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { ReactNode } from "react";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const devanagari = Noto_Sans_Devanagari({ subsets: ["devanagari"], variable: "--font-devanagari" });

export const metadata: Metadata = { title: "Clinic bookings", robots: { index: false } };

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Every page is rendered per request, so its scripts can carry that request's CSP nonce.
  await connection();
  // No cookie: follow the system.
  const theme = (await cookies()).get("theme")?.value;
  const chosen = theme === "dark" || theme === "light" ? theme : "";
  return (
    <html lang="en" className={`${inter.variable} ${devanagari.variable} ${chosen}`}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
