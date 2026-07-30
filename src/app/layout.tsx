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

export const metadata = {
  title: "LOM Novel Reader",
  description: "İngilizce ve Türkçe özel novel okuma kütüphanesi",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr" className="bg-[#262626]">
      <meta name="theme-color" content="#262626" />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta
        name="apple-mobile-web-app-status-bar-style"
        content="black-translucent"
      />
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-[#262626]`}
      >
        {children}
      </body>
    </html>
  );
}
