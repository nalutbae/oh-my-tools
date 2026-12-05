import { toolMetadata } from "@/lib/tools";

export const metadata = toolMetadata("declarative");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
