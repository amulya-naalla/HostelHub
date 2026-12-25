import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { ROLE_HOME } from "@/lib/constants";
import { LandingPage } from "@/components/landing/landing-page";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (user) {
    redirect(ROLE_HOME[user.role] ?? "/dashboard");
  }
  return <LandingPage />;
}
