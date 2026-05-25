import type { Metadata } from "next";
import { Manrope, Sora } from "next/font/google";
import AppNavbar from "@/components/Navbar";
import UpdateBanner from "@/components/UpdateBanner";
import Providers from "./providers";
import "./globals.css";


const headingFont = Sora({
    subsets: ["latin"],
    variable: "--font-heading",
});

const bodyFont = Manrope({
    subsets: ["latin"],
    variable: "--font-body",
});

export const metadata: Metadata = {
    title: "Radhika Stock Manager",
    description: "Modern stock management with MySQL and HeroUI",
};
    
export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en">
            <body className={`${headingFont.variable} ${bodyFont.variable}`}>
                <UpdateBanner />
                <Providers>
                    <div className="dashboard-shell">
                        <div className="flex min-h-screen w-full flex-col gap-4 px-3 py-3 sm:px-4 lg:flex-row lg:gap-6 lg:px-6 lg:py-6">
                            <AppNavbar />
                            <main className="min-w-0 flex-1">{children}</main>
                        </div>
                    </div>
                </Providers>
            </body>
        </html>
    );
}
