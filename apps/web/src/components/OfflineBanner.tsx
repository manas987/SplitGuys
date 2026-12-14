"use client";
import { useOnline } from "@repo/api-client/react";
import { WifiOff } from "lucide-react";

export function OfflineBannerView({ online }: { online: boolean }) {
  if (online) return null;
  return (
    <div role="status" data-testid="offline-banner" className="mb-4 flex items-center gap-2 rounded-lg bg-warning-bg px-4 py-2 text-[14px]">
      <WifiOff className="size-4 shrink-0" /> You&apos;re offline. Showing saved data; new expenses sync when you&apos;re back.
    </div>
  );
}

export const OfflineBanner = () => <OfflineBannerView online={useOnline()} />;
