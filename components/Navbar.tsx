"use client";


import { Navbar, NavbarBrand, NavbarContent, NavbarItem } from "@heroui/react";
import { motion } from "framer-motion";
import Link from "next/link";


export default function AppNavbar() {
    return (
        <Navbar maxWidth="xl" isBordered>
            <NavbarBrand>
                <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
                    <span className="text-xl font-bold">Radhika</span>
                </motion.div>
            </NavbarBrand>
            <NavbarContent justify="end">
                <NavbarItem><Link href="/">Home</Link></NavbarItem>
                <NavbarItem><Link href="/watches">Watches</Link></NavbarItem>
            </NavbarContent>
        </Navbar>
    );
} 
