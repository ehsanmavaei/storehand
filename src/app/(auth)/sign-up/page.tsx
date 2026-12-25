import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";

export default function SignUpPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-6 py-16">
      <Link href="/" className="text-sm font-medium text-primary">
        StoreHand
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">Create an account</h1>
      <p className="text-base text-secondary-text">
        Sign up with email and password, then create your store.
      </p>
      <AuthForm mode="sign-up" />
    </main>
  );
}
