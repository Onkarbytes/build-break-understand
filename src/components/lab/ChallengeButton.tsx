"use client";

import Delta from "@/components/Delta";
import { openChallenge, type ChallengeTarget } from "@/lib/challenge";

/** Opens the Challenge composer for a whole post or page (selected words open it with a quote instead). */
export default function ChallengeButton({ target, label = "Challenge this", className = "tool-btn" }: { target: Omit<ChallengeTarget, "range">; label?: string; className?: string }) {
  return (
    <button type="button" className={className} onClick={() => openChallenge(target)}>
      <Delta />{label}
    </button>
  );
}
