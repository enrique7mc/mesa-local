import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

// One family: normal width for reading, condensed and heavy for prices, like a market sign.
const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: "Mesa Local: know what a booth really costs",
  description: "Find local markets in New York City, see the real cost of a booth, and know how many you must sell to break even.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={archivo.variable}>
      <body>{children}</body>
    </html>
  );
}
