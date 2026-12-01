import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { currentUser } from "@/lib/auth/user";

export const instant = false;

type LoginPageProps = {
  searchParams: Promise<{ error?: string | string[] }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  await connection();
  const user = await currentUser();
  if (user) redirect("/");
  const params = await searchParams;
  const error = Array.isArray(params.error) ? params.error[0] : params.error;
  const notice = error === "confirm" ? "메일 확인에 실패했습니다. 링크를 다시 눌러 주세요." : undefined;
  return <AuthForm mode="login" notice={notice} />;
}
