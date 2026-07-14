"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

import { Sidebar } from "@/components/sidebar";
import { SubTabs } from "@/components/sub-tabs";
import { Topbar } from "@/components/topbar";
import { PageTransition } from "@/components/ui/page-transition";
import { useAuth } from "@/lib/auth-context";
import { canAccess, landingFor } from "@/lib/nav-config";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading, mfaVerified } = useAuth();

  // Hiding a sidebar link is not a guard — a user can still type the URL and
  // land on a page whose endpoints 403 for their role, leaving a broken shell.
  // Bounce them to their own landing page instead.
  const permitted = !user || canAccess(user.role, pathname);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/login");
    else if (!mfaVerified) router.replace("/2fa");
    else if (!permitted) router.replace(landingFor(user.role));
  }, [loading, user, mfaVerified, permitted, router]);

  if (loading || !user || !mfaVerified || !permitted) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="h-8 w-8 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex flex-1">
      <Sidebar />
      <div className="flex-1 min-w-0 flex flex-col">
        <Topbar />
        <main className="flex-1 min-w-0 overflow-x-hidden">
          <div className="max-w-7xl mx-auto px-6 py-8">
            <SubTabs />
            <PageTransition>{children}</PageTransition>
          </div>
        </main>
      </div>
    </div>
  );
}
