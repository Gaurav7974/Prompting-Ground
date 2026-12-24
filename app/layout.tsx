import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Geist, DM_Mono, Newsreader } from "next/font/google";
import "./globals.css";
import "./spinner.css";

const serif = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
});

const display = Geist({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const mono = DM_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Prompting Ground",
  description:
    "Spin one word and compare how it changes an AI answer.",
};

export const viewport: Viewport = {
  themeColor: "#f8f9f7",
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${serif.variable} ${mono.variable} ${display.variable}`}>{children}</body>
    </html>
  );
}
