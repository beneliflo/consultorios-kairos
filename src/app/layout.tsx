import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

const font = Schibsted_Grotesk({ variable: "--font-kairos", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Kairos", template: "%s · Kairos" },
  description: "Turnos del consultorio",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-AR" className={font.variable}>
      <body className="min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
