import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

const font = Schibsted_Grotesk({ variable: "--font-kairos", subsets: ["latin"] });

const description = "Agenda de turnos para el equipo de Consultorios Kairos.";

export const metadata: Metadata = {
  metadataBase: new URL("https://consultorios-kairos.vercel.app"),
  title: { default: "Consultorios Kairos", template: "%s · Kairos" },
  description,
  // Lo que se ve al compartir el link. La imagen es opengraph-image.png.
  openGraph: {
    type: "website",
    locale: "es_AR",
    siteName: "Consultorios Kairos",
    title: "Consultorios Kairos",
    description,
  },
  twitter: { card: "summary_large_image" },
  // Es un sistema interno: no debe aparecer en buscadores.
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-AR" className={font.variable}>
      <body className="min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
