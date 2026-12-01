export function SecurityBanner() {
  return (
    <p className="border-b bg-muted/70 px-4 py-2 text-center text-xs leading-5 text-muted-foreground">
      대화는 Supabase에 저장됩니다. 로그인 없는 공유 프로젝트이므로 민감정보는 남기지 마세요.
    </p>
  );
}
