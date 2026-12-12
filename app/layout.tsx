import type { Metadata } from "next";
import { Gabarito, Hanken_Grotesk, Quicksand } from "next/font/google";
import "./globals.css";

const display = Gabarito({ variable: "--font-gabarito", subsets: ["latin"] });
const body = Hanken_Grotesk({ variable: "--font-hanken", subsets: ["latin"] });
const logo = Quicksand({ variable: "--font-quicksand", subsets: ["latin"], weight: "700" }); // Wordmark only

export const metadata: Metadata = {
  title: "Local Table: know what a market booth really costs",
  description: "Find local markets in New York City, see the real cost of a booth, and know how many you must sell to break even.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${logo.variable}`}>
      <body>{children}</body>
    </html>
  );
}
