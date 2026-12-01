import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { currentUser } from "@/lib/auth/user";

export const instant = false;

export default async function SignupPage() {
  await connection();
  const user = await currentUser();
  if (user) redirect("/");
  return <AuthForm mode="signup" />;
}
