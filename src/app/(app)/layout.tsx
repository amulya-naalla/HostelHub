import { requirePageUser } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";
import { DEMO_MODE } from "@/lib/constants";

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePageUser();
  return (
    <AppShell
      demoMode={DEMO_MODE}
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        hostelName: user.hostelName,
        messName: user.messName,
      }}
    >
      {children}
    </AppShell>
  );
}
