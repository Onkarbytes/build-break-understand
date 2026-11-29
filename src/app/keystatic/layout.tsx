import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { keystaticStorage } from "../../../keystatic.config";
import KeystaticApp from "./keystatic";

export const metadata: Metadata = { title: "Posting · BBU", robots: { index: false, follow: false } };

/** The writing desk. In local mode it only exists under `npm run dev`, so a production build never exposes file writes. */
export default function KeystaticLayout() {
  if (keystaticStorage === "local" && process.env.NODE_ENV === "production") notFound();
  return <KeystaticApp />;
}
