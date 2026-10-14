import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center px-4 text-center">
      <SearchX className="mb-3 h-10 w-10 text-muted-foreground" />
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="mt-1 text-sm text-muted-foreground">The page or record you are looking for does not exist.</p>
      <Button asChild className="mt-5" variant="outline">
        <Link href="/">Go home</Link>
      </Button>
    </div>
  );
}
