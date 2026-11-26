import type { Metadata, Viewport } from "next";
import "@fontsource/outfit/400.css";
import "@fontsource/outfit/500.css";
import "@fontsource/outfit/600.css";
import "@fontsource/outfit/700.css";
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/600.css";
import "@fontsource/dm-sans/700.css";
import "./globals.css";
import { ToastProvider } from "@/components/Toast";

export const metadata: Metadata = {
  title: { default: "ConsorIA", template: "%s · ConsorIA" },
  description: "Central digital do consultor de consórcio: planejamento com IA, artes, vídeos com avatar e publicação nas redes.",
  icons: { icon: "/logo-mark.png" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#8E4CC6" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
