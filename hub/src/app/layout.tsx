import type { Metadata, Viewport } from "next";
import "@fontsource/poppins/300.css";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Central de Solicitações de Marketing · Santíssimo Resort", template: "%s · Santíssimo Marketing Hub" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#faf8f5" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        {/* Hides the opening before first paint when already seen in this session. */}
        <script dangerouslySetInnerHTML={{ __html: `try{if(sessionStorage.getItem("intro"))document.documentElement.dataset.intro="seen"}catch(e){}` }} />
      </head>
      <body className="flex min-h-dvh flex-col">{children}</body>
    </html>
  );
}
