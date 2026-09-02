import Link from "next/link";

export default function Home() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-24 text-center">
      <h1 className="text-4xl font-semibold text-neutral-900">
        Good food, before it&apos;s gone.
      </h1>
      <p className="mt-4 text-lg text-neutral-600">
        EcoBite connects local restaurants, bakeries, and grocers with
        nearby shoppers to sell surplus food at a discount — before
        it&apos;s thrown out.
      </p>

      <div className="mt-8 flex justify-center gap-4">
        <Link
          href="/browse"
          className="rounded-md bg-green-700 px-5 py-3 font-medium text-white"
        >
          Browse nearby listings
        </Link>
        <Link
          href="/signup"
          className="rounded-md border border-green-700 px-5 py-3 font-medium text-green-700"
        >
          List surplus as a vendor
        </Link>
      </div>
    </div>
  );
}
