import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";

function createServer() {
  const server = new McpServer({ name: "inspector-fixture", version: "1.0.0" });

  server.registerTool(
    "echo",
    {
      description: "입력한 메시지를 그대로 돌려줍니다.",
      inputSchema: z.object({ message: z.string() }),
    },
    async ({ message }) => ({
      content: [{ type: "text", text: message }],
    }),
  );

  server.registerResource(
    "welcome",
    "memo://welcome",
    { title: "환영 메모", description: "고정 안내", mimeType: "text/plain" },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: "text/plain", text: "inspector fixture\n" }],
    }),
  );

  server.registerPrompt(
    "summarize",
    {
      description: "주제를 요약 요청으로 바꿉니다.",
      argsSchema: z.object({ topic: z.string() }),
    },
    ({ topic }) => ({
      messages: [
        {
          role: "user",
          content: { type: "text", text: `다음 주제를 요약해 주세요.\n\n${topic}` },
        },
      ],
    }),
  );

  return server;
}

serveStdio(createServer);
