import LoginForm from "@/components/LoginForm";

type LoginPageProps = {
  searchParams?: Promise<{ next?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const nextPath = typeof params?.next === "string" && params.next.startsWith("/")
    ? params.next
    : "/dashboard";

  return <LoginForm nextPath={nextPath} />;
}

