import { Composio } from "composio-core";

let composioClient: Composio | null = null;

export function getComposio(): Composio {
  if (!composioClient) {
    composioClient = new Composio({
      apiKey: process.env.COMPOSIO_API_KEY!,
    });
  }
  return composioClient;
}
