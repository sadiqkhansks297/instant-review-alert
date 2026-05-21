import { createFileRoute } from "@tanstack/react-router";
import { ReviewMonitorTool } from "@/components/app/ReviewMonitorTool";
import { AppShell } from "@/components/shell/AppShell";
import { z } from "zod";

const appSearchSchema = z.object({
  businessName: z.string().optional(),
  zip: z.string().optional(),
});

export const Route = createFileRoute("/app")({
  validateSearch: appSearchSchema,
  component: AppRoute,
  head: () => ({
    meta: [
      { title: "SalesSig — Review Monitor" },
      {
        name: "description",
        content: "Monitor reviews from Google, Yelp, Nextdoor, and more with instant alerts.",
      },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter+Tight:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;600&display=swap",
      },
    ],
  }),
});

function AppRoute() {
  return (
    <AppShell>
      <ReviewMonitorTool />
    </AppShell>
  );
}
