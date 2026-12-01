import { connection } from "next/server";
import { redirect } from "next/navigation";
import { ChatScreen } from "@/components/chat/chat-screen";
import { currentUser } from "@/lib/auth/user";

export const instant = false;

export default async function Home() {
  await connection();
  const user = await currentUser();
  if (!user) redirect("/login");
  const model = process.env.GEMINI_MODEL?.trim() || "Gemini";
  return <ChatScreen model={model} email={user.email || "계정"} />;
}
