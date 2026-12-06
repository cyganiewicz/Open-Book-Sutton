import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";
import { isStaging } from "@/lib/environment";

export const dynamic = "force-dynamic"; // read APP_ENV at request time, not frozen at build time

export function generateMetadata(): Metadata {
  return {
    title: "OpenBook — Municipal Budget Transparency",
    description: "A budget transparency platform for Massachusetts municipalities.",
    // Staging must never appear in search results
    ...(isStaging() ? { robots: { index: false, follow: false } } : {}),
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const GA_ID = "G-YNYBDJ25XK"; // Replace with your Google Analytics Measurement ID
  const staging = isStaging();

  return (
    <html lang="en" className="h-full">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400&family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,500;12..96,600;12..96,700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full flex flex-col">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2 focus:bg-blue-600 focus:text-white focus:rounded-md focus:text-sm focus:font-medium"
        >
          Skip to main content
        </a>
        {staging && (
          <div role="status" style={{ background: "#b45309", color: "#fff", textAlign: "center", fontSize: 13, fontWeight: 600, padding: "6px 12px" }}>
            STAGING – test copy. Not the live site. Data here is not real and email does not go to real people.
          </div>
        )}
        {children}

        {/* Google Analytics (skipped on staging so test visits don't pollute the real numbers) */}
        {!staging && <>
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', '${GA_ID}');
          `}
        </Script>
        </>}
      </body>
    </html>
  );
}
