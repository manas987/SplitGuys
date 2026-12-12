// The mess of a group trip, drawn in HTML: Rahul's bill, Priya's UPI screenshot, the villa booking,
// a polaroid, a sticky note and a coin. Amounts come from trip.ts so they match the ledger rows.
import { formatMoney } from "@repo/core";
import { Check } from "lucide-react";
import { BILL, TRIP } from "./trip";

const inr = (n: bigint) => formatMoney(n, "INR");
const paper = "bg-[#FFFDF8] text-[#1d1c1a] shadow-[0_1px_2px_rgba(20,20,19,.08),0_12px_32px_rgba(20,20,19,.12)]";
/** Torn-paper zigzag along the bottom edge. */
const zigzag = { maskImage: "linear-gradient(135deg,#000 6px,transparent 0) 0 100%/12px 12px repeat-x, linear-gradient(225deg,#000 6px,transparent 0) 0 100%/12px 12px repeat-x, linear-gradient(#000,#000) 0 0/100% calc(100% - 6px) no-repeat" };

export function Bill() {
  return (
    <div className={`${paper} w-44 px-4 pb-6 pt-4 font-mono text-[10px] leading-[15px] sm:w-52 sm:text-[11px]`} style={zigzag}>
      <p className="text-center text-[12px] font-bold tracking-[0.2em]">THALASSA</p>
      <p className="text-center opacity-60">VAGATOR · TABLE 12</p>
      <div className="my-2 border-t border-dashed border-current opacity-40" />
      {BILL.map(([item, v]) => (
        <p key={item} className="flex justify-between gap-2"><span className="truncate">{item}</span><span>{inr(v)}</span></p>
      ))}
      <div className="my-2 border-t border-dashed border-current opacity-40" />
      <p className="flex justify-between font-bold"><span>TOTAL</span><span>{inr(TRIP.dinner.total)}</span></p>
      <p className="mt-2 text-center opacity-60">PAID · CARD **21</p>
    </div>
  );
}

export function UpiScreen() {
  return (
    <div className="w-40 rounded-[22px] bg-[#141413] p-1.5 shadow-[0_16px_40px_rgba(20,20,19,.25)] sm:w-44">
      <div className="rounded-[17px] bg-white px-3 pb-4 pt-5 text-center text-[#141413]">
        <span className="mx-auto flex size-9 items-center justify-center rounded-full bg-[#1F8A5B] text-white"><Check className="size-5" strokeWidth={3} /></span>
        <p className="mt-2 text-[11px] text-[#6B675F]">Paid to {TRIP.scuba.payee}</p>
        <p className="mt-1 text-[20px] font-semibold tabular-nums tracking-tight">{inr(TRIP.scuba.total)}</p>
        <p className="mt-2 font-mono text-[9px] text-[#9C978D]">UPI REF 4821 0973 5512</p>
      </div>
    </div>
  );
}

export function Booking() {
  return (
    <div className={`${paper} w-48 rounded-md p-3.5 sm:w-56`}>
      <p className="font-mono text-[9px] tracking-[0.18em] text-[#1F8A5B]">BOOKING CONFIRMED</p>
      <p className="mt-1.5 text-[14px] font-semibold leading-tight">{TRIP.villa.what}, Vagator</p>
      <p className="mt-0.5 text-[11px] text-[#6B675F]">4–7 Dec · {TRIP.villa.nights} nights · 4 guests</p>
      <div className="mt-3 flex items-end justify-between border-t border-[#E4E0D7] pt-2">
        <span className="text-[10px] text-[#6B675F]">Total charged</span>
        <span className="text-[15px] font-semibold tabular-nums">{inr(TRIP.villa.total)}</span>
      </div>
    </div>
  );
}

export function Polaroid() {
  const sky = { backgroundImage: "radial-gradient(circle at 70% 38%, #FFE7A8 0 14%, transparent 15%), radial-gradient(#E0592A 1.3px, transparent 1.6px), linear-gradient(#F6B06B, #E0592A 60%, #7A3B2E 61%, #3E2A26)", backgroundSize: "100% 100%, 5px 5px, 100% 100%" };
  return (
    <div className={`${paper} w-36 p-2 pb-1 sm:w-40`}>
      <div className="aspect-square" style={sky} />
      <p className="py-1.5 text-center font-script text-[18px] leading-none">goa, dec &rsquo;26</p>
    </div>
  );
}

export function StickyNote() {
  return (
    <div className="w-36 bg-[#F7E7A1] px-3 py-3 text-[#3b3324] shadow-[0_10px_24px_rgba(20,20,19,.14)] sm:w-40">
      <p className="font-script text-[19px] leading-[22px]">who paid for scuba??</p>
      <p className="mt-2 text-right font-script text-[16px]">– kabir</p>
    </div>
  );
}

export function Coin() {
  return (
    <div className="flex size-14 items-center justify-center rounded-full border-4 border-[#C9A24A] bg-[#E3C26E] font-semibold text-[#7A5B16] shadow-[inset_0_-3px_0_rgba(0,0,0,.12),0_6px_16px_rgba(20,20,19,.18)]">
      ₹10
    </div>
  );
}
