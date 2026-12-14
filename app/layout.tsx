import "./globals.css";
import { WorkspaceGuard } from "@/components/workspace-guard";
import { ForegroundNotifications } from "@/components/foreground-notifications";
import { createSiteMetadata } from "@/lib/site-metadata";

export const metadata = createSiteMetadata({
  title: "SolarShareX | Shared solar services for farms",
  description: "Book, operate, and oversee solar-powered farm services.",
});

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <WorkspaceGuard>{children}</WorkspaceGuard>
        <ForegroundNotifications />
      </body>
    </html>
  );
}
