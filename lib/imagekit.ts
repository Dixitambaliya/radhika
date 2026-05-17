import ImageKit from "imagekit";

let imagekitClient: ImageKit | null = null;

function readRequiredEnv(...names: string[]): string {
  for (const name of names) {
    const value = process.env[name];
    if (value && value.trim()) {
      return value.trim();
    }
  }

  throw new Error(`Missing required ImageKit env: ${names.join(" or ")}`);
}

export function getImagekitClient(): ImageKit {
  if (!imagekitClient) {
    imagekitClient = new ImageKit({
      publicKey: readRequiredEnv("NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY", "NEXT_IMAGEKIT_PUBLIC_KEY", "IMAGEKIT_PUBLIC_KEY"),
      privateKey: readRequiredEnv("NEXT_IMAGEKIT_PRIVATE_KEY", "IMAGEKIT_PRIVATE_KEY"),
      urlEndpoint: readRequiredEnv("NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT", "IMAGEKIT_URL_ENDPOINT"),
    });
  }

  return imagekitClient;
}
