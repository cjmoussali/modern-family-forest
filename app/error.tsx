"use client";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="grid h-full place-items-center px-6">
      <div className="max-w-sm text-center">
        <h1 className="text-lg font-semibold text-stone-900">The family tree could not be loaded.</h1>
        <p className="mt-2 text-sm text-stone-600">The local database may be unavailable. Try again.</p>
        <button
          type="button"
          onClick={reset}
          className="mt-5 rounded-full bg-stone-900 px-4 py-2 text-sm text-stone-50"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
