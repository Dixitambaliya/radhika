export async function createWatch(data: { name: string; price: string }) {
    const res = await fetch("/api/watches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
    });
    return res.json();
}


export async function getWatches() {
    const res = await fetch("/api/watches");
    return res.json();
}
