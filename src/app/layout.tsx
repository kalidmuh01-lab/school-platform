import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getDictionary } from "@/i18n";
import "./globals.css";

const t = getDictionary("en");

export const metadata: Metadata = {
  title: t.app.title,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-white text-slate-900 antialiased">{children}</body>
    </html>
  );
}
