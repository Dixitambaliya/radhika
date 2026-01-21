"use client";


import { Input, Button, Card, CardBody } from "@heroui/react";
import { useState } from "react";
import MotionWrapper from "./MotionWrapper";


export default function WatchForm({ onSubmit }: { onSubmit: (data: any) => Promise<void> }) {
    const [name, setName] = useState("");
    const [price, setPrice] = useState("");


    return (
        <MotionWrapper>
            <Card className="max-w-md">
                <CardBody className="space-y-4">
                    <Input label="Watch Name" value={name} onChange={(e) => setName(e.target.value)} />
                    <Input label="Price" value={price} onChange={(e) => setPrice(e.target.value)} />
                    <Button onPress={() => onSubmit({ name, price })}>Save Watch</Button>
                </CardBody>
            </Card>
        </MotionWrapper>
    );
}
