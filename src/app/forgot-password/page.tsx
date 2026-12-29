import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { DEMO_MODE, ROLE_HOME } from "@/lib/constants";
import { ForgotPasswordClient } from "./forgot-password-client";

export default async function ForgotPasswordPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect(ROLE_HOME[user.role] ?? "/dashboard");
  }
  return <ForgotPasswordClient demoMode={DEMO_MODE} />;
}
