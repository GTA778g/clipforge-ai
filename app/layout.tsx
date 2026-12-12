import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ClipForge AI — long videos into viral shorts",
  description:
    "Drop a video or paste a link. ClipForge finds the best moments, cuts 9:16 clips under 60s, adds captions, SEO metadata and publishes to YouTube, Instagram, Facebook and WhatsApp.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
