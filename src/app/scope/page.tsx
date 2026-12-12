import type { Metadata } from "next";
import { ScopeView } from "@/components/ScopeView";

export const metadata: Metadata = {
  title: "Scope check — BriefReady",
  description: "Check each line of your project scope, in your own words, and send the reply to your freelancer.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** Static shell: the scope itself lives in the link's #fragment and never reaches the server. */
export default function ScopePage() {
  return <ScopeView />;
}
