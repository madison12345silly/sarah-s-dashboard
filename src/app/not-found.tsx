import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-[60vh] place-items-center p-6">
      <div className="max-w-sm text-center">
        <h1 className="text-lg font-semibold">Page not found</h1>
        <p className="mt-1 text-muted">It doesn&apos;t exist, or your role can&apos;t open it.</p>
        <Link href="/" className="mt-3 inline-block text-link underline-offset-2 hover:underline">
          Go to your home page
        </Link>
      </div>
    </main>
  );
}
