"use client";


import { useEffect, useState } from "react";
import { getWatches, createWatch } from "@/lib/api";
import WatchForm from "@/components/WatchForm";


export default function WatchesPage() {
    const [watches, setWatches] = useState<any[]>([]);


    useEffect(() => {
        getWatches().then(setWatches);
    }, []);


    return (
        <div className="space-y-6">
            <WatchForm onSubmit={async (data) => {
                await createWatch(data);
                setWatches(await getWatches());
            }} />


            <ul>
                {watches.map((w) => (
                    <li key={w.id}>{w.name}</li>
                ))}
            </ul>
        </div>
    );
}
