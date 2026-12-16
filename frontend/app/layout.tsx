import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CareBridge – Continuity of Care Across Hospitals",
  description:
    "Patient-controlled healthcare history platform with PaddleOCR prescription reading, Groq structured extraction, and instant 30-second doctor briefings.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
