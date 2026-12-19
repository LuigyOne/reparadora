import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ReparaDORA Santo Domingo — Red Técnica Verificada",
  description:
    "Diagnóstico con IA, técnicos certificados por avales (3/3) y muro B2B privado en Telegram (@ReparaDoraSD_bot).",
  openGraph: {
    title: "ReparaDORA Santo Domingo",
    description:
      "Red Técnica Verificada y Marketplace B2B en Telegram. Pruébalo en vivo en @ReparaDoraSD_bot.",
    url: "https://reparadora.vercel.app",
    siteName: "ReparaDORA",
    locale: "es_EC",
    type: "website",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}