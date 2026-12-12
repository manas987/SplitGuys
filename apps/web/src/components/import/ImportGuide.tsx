"use client";
// How to get the Splitwise export file, for laptop and phone. Shown on /import and in onboarding.
import { Laptop, Smartphone } from "lucide-react";
import { useState } from "react";
import { Segmented } from "../ui/segmented";

const STEPS = {
  laptop: [
    <>Open <b>splitwise.com</b> in your browser and sign in.</>,
    <>In the left sidebar, open the <b>group</b> you want to bring over (or a <b>friend</b>, for expenses outside groups).</>,
    <>Click <b>Export as spreadsheet</b> on the group page. A <b>.csv</b> file downloads.</>,
    <>Drop that file here. Repeat for each group.</>,
  ],
  phone: [
    <>The Splitwise app can&apos;t export, so open <b>splitwise.com</b> in Chrome or Safari and sign in.</>,
    <>Switch to the desktop site: in Chrome tap <b>⋮ → Desktop site</b>; in Safari tap <b>aA → Request Desktop Website</b>.</>,
    <>Open the group and tap <b>Export as spreadsheet</b>. The file is saved to <b>Downloads</b> (the <b>Files</b> app on iPhone).</>,
    <>Come back here, tap <b>Choose file</b> and pick it from Downloads.</>,
  ],
};

export function ImportGuide({ className }: { className?: string }) {
  const [device, setDevice] = useState<keyof typeof STEPS>("laptop");
  return (
    <div className={className}>
      <Segmented value={device} onChange={setDevice} testIdPrefix="import-guide"
        options={[
          { value: "laptop", label: <span className="inline-flex items-center gap-1.5"><Laptop className="size-4" /> On a laptop</span> },
          { value: "phone", label: <span className="inline-flex items-center gap-1.5"><Smartphone className="size-4" /> On a phone</span> },
        ]} />
      <ol className="mt-4 space-y-3">
        {STEPS[device].map((s, i) => (
          <li key={i} className="flex gap-3">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-ink text-[12px] font-semibold text-on-ink">{i + 1}</span>
            <span className="pt-0.5 text-[15px] leading-[22px]">{s}</span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-[13px] text-muted">
        Everyone in the file is matched to a friend, or invited by email. When they join SplitGuys with that email, the balances are theirs.
      </p>
    </div>
  );
}
