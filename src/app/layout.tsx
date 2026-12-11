import type { Metadata } from "next";
import "./globals.css";
import { SnootyExperience } from "@/components/SnootyExperience";

export const metadata: Metadata = {
  title: "SNOOTY RECORDS",
  description:
    "Snooty Records — Independent nocturnal record label, artist roster, and interactive 3D listening highway.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased bg-[#080707] text-[#ece6e0]">
        <SnootyExperience />
        {/* Route leaf slot kept mounted for Next.js metadata & navigation */}
        <div className="sr-only" aria-hidden="true">
          {children}
        </div>
      </body>
    </html>
  );
}
