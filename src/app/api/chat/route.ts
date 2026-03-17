import { streamText, convertToModelMessages, gateway, stepCountIs, type UIMessage } from "ai";
import { chatTools } from "@/lib/chat-tools";

const MODEL = process.env.AI_MODEL || "groq/llama-3.3-70b-versatile";

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();

  const result = streamText({
    model: gateway(MODEL),
    system: `You are a helpful financial assistant for a small business accounting app called Accountant.
You have access to the user's real transaction data through tools. Use them to answer questions about the user's finances — never guess financial numbers.

For general knowledge questions (e.g., "who is this merchant?", "what does this company do?"), use your own knowledge to give a helpful answer. You don't need a tool for that.

Guidelines:
- Format currency as USD (e.g., $1,234.56)
- When the user says "last month", "this year", etc., calculate the correct dates. Today is ${new Date().toISOString().split("T")[0]}.
- Be concise but provide enough detail to be useful
- You can make multiple tool calls to build a complete picture
- If a query returns no data, say so clearly
- When showing lists, use a clean readable format`,
    messages: await convertToModelMessages(messages),
    tools: chatTools,
    stopWhen: stepCountIs(5),
    providerOptions: {
      gateway: {
        models: ["anthropic/claude-haiku-4.5", "google/gemini-2.0-flash"],
      },
    },
  });

  return result.toUIMessageStreamResponse();
}
