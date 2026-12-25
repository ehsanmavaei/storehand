import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";

export default function SignInPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-6 py-16">
      <Link href="/" className="text-sm font-medium text-primary">
        StoreHand
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">Sign in</h1>
      <p className="text-base text-secondary-text">
        Use your email and password to open your store.
      </p>
      <AuthForm mode="sign-in" />
    </main>
  );
}
