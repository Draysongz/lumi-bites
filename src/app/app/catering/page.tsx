import type { Metadata } from "next";
import CateringForm from "./CateringForm";

export const metadata: Metadata = {
  title: "Lumi's Bites — Catering & Events",
};

export default function CateringPage() {
  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-8 py-6 lg:py-8 space-y-6 lg:space-y-8">
      <CateringForm />
    </div>
  );
}
