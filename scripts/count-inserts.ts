import fs from "fs";

const content = fs.readFileSync("radhika (1).sql", "utf8");
const matches = content.match(/INSERT INTO `inventory_images`/g);
console.log("Found matches:", matches ? matches.length : 0);
