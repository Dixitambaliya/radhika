import ImageKit from "imagekit";

let imagekitClient: ImageKit | null = null;

function readRequiredEnv(name: "NEXT_IMAGEKIT_PUBLIC_KEY" | "NEXT_IMAGEKIT_PRIVATE_KEY" | "NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT"): string {
  const value = process.env[name];

  if (!value || !value.trim()) {
    throw new Error(`Missing ${name} during ImageKit initialization`);
  } 

  return value;
}

export function getImagekitClient(): ImageKit {
  if (!imagekitClient) {
    imagekitClient = new ImageKit({
      publicKey: readRequiredEnv("NEXT_IMAGEKIT_PUBLIC_KEY"),
      privateKey: readRequiredEnv("NEXT_IMAGEKIT_PRIVATE_KEY"),
      urlEndpoint: readRequiredEnv("NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT"),
    });
  }

  return imagekitClient;
}
