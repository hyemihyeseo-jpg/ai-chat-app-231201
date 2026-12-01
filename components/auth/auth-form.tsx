"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { createBrowserSupabase } from "@/lib/supabase/browser";

type AuthFormProps = {
  mode: "login" | "signup";
  notice?: string;
};

const fieldClass =
  "h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function AuthForm({ mode, notice }: AuthFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const signup = mode === "signup";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!email.includes("@") || password.length < 8) {
      setError("이메일과 8자 이상의 비밀번호를 입력해 주세요.");
      return;
    }

    setPending(true);
    try {
      const supabase = createBrowserSupabase();
      if (signup) {
        const { data, error: signError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
        });
        if (signError) {
          setError(authMessage(signError.message, true));
          return;
        }
        if (!data.session) {
          setSent(true);
          return;
        }
      } else {
        const { error: signError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signError) {
          setError(authMessage(signError.message, false));
          return;
        }
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="flex h-full items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <h1 className="text-lg font-semibold tracking-tight">{signup ? "회원가입" : "로그인"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {signup ? "가입 메일을 확인한 뒤에 채팅을 사용할 수 있습니다." : "인증이 끝난 계정으로 채팅방에 들어갑니다."}
        </p>
        {sent ? (
          <p role="status" className="mt-6 rounded-xl border bg-muted px-3 py-3 text-sm leading-6">
            메일을 확인하세요. 인증 링크를 누르면 채팅으로 이동합니다.
          </p>
        ) : (
          <form className="mt-6 space-y-3" onSubmit={submit}>
            <label className="block text-sm">
              <span className="mb-1 block text-muted-foreground">이메일</span>
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={fieldClass}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-muted-foreground">비밀번호</span>
              <input
                type="password"
                autoComplete={signup ? "new-password" : "current-password"}
                required
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={fieldClass}
              />
            </label>
            {notice ? (
              <p role="status" className="text-sm text-muted-foreground">
                {notice}
              </p>
            ) : null}
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? "처리 중…" : signup ? "가입하기" : "로그인"}
            </Button>
          </form>
        )}
        <p className="mt-4 text-sm text-muted-foreground">
          {signup ? (
            <Link href="/login" className="underline-offset-4 hover:underline">
              이미 계정이 있으면 로그인
            </Link>
          ) : (
            <Link href="/signup" className="underline-offset-4 hover:underline">
              계정이 없으면 회원가입
            </Link>
          )}
        </p>
      </div>
    </main>
  );
}

function authMessage(message: string, signup: boolean): string {
  const text = message.toLowerCase();
  if (text.includes("already")) return "이미 가입한 이메일입니다. 로그인해 주세요.";
  if (text.includes("confirm") || text.includes("not confirmed")) {
    return "메일 인증이 아직 끝나지 않았습니다. 받은 메일의 링크를 눌러 주세요.";
  }
  if (signup && (text.includes("invalid") || text.includes("email"))) {
    return "이 이메일로는 가입할 수 없습니다. 다른 주소를 사용해 주세요.";
  }
  if (text.includes("invalid") || text.includes("credential")) {
    return "이메일 또는 비밀번호가 올바르지 않습니다.";
  }
  if (text.includes("password")) return "비밀번호 조건을 확인해 주세요.";
  return "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";
}
