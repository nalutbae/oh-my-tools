import { toolMetadata } from "@/lib/tools";

export const metadata = toolMetadata("image");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
