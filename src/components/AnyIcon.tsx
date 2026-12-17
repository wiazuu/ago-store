import { icons, Sparkles } from "lucide-react";

export default function AnyIcon({ name, className }: { name: string; className?: string }) {
  const Icon = icons[name as keyof typeof icons] ?? Sparkles;
  return <Icon className={className} aria-hidden />;
}
