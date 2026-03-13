"use client";

import { HeroUIProvider } from "@heroui/react";
import { ToastContainer } from "react-toastify";
import AuthProvider from "@/components/AuthProvider";

export default function Providers({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <HeroUIProvider>
            <AuthProvider>{children}</AuthProvider>
            <ToastContainer
                position="top-left"
                autoClose={3000}
                newestOnTop
                pauseOnHover
                closeOnClick
                draggable
                limit={4}
                theme="light"
                toastClassName="rounded-xl border border-slate-200 shadow-md"
            />
        </HeroUIProvider>
    );
}
