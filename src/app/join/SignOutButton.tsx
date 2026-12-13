"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "@/app/login/actions";

export default function SignOutButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" className="btn sm ghost block" disabled={pending}
      onClick={() => start(async () => { await signOut(); router.replace("/login"); router.refresh(); })}>
      別のアカウントでログインする
    </button>
  );
}
