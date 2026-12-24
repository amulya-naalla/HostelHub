import { LoginClient } from "./login-client";
import { DEMO_MODE } from "@/lib/constants";
import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { ROLE_HOME } from "@/lib/constants";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect(ROLE_HOME[user.role] ?? "/dashboard");
  }
  return <LoginClient demoMode={DEMO_MODE} />;
}
