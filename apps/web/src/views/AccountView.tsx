"use client";
// Profile card, grouped settings rows, theme, sign out.
import { isApiError } from "@repo/api-client";
import { CACHE_KEY, useLogout, useMe, usePendingWrites, useUpdateMe } from "@repo/api-client/react";
import { useQueryClient } from "@tanstack/react-query";
import { CURRENCIES } from "@repo/core";
import { useRouter } from "next/navigation";
import { ChartColumn, Coins, ExternalLink, FileUp, List, LogOut, Palette, ShieldCheck, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "../components/Avatar";
import { Card, PageHeader, SectionLabel } from "../components/PageHeader";
import { ListSkeleton } from "../components/States";
import { Button } from "../components/ui/button";
import { FormError, Input, Select } from "../components/ui/field";
import { REPO_URL } from "../lib/format";
import { toast } from "../lib/toast";
import { Segmented } from "../components/ui/segmented";
import { DeleteAccountDialog } from "./DeleteAccountDialog";

type Theme = "system" | "light" | "dark";
function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setTheme] = useState<Theme>("system");
  useEffect(() => {
    try {
      const t = localStorage.getItem("theme");
      if (t === "light" || t === "dark") setTheme(t);
    } catch {}
  }, []);
  return [theme, (t) => {
    setTheme(t);
    try {
      if (t === "system") localStorage.removeItem("theme");
      else localStorage.setItem("theme", t);
    } catch {}
    if (t === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t;
  }];
}

const row = "flex items-center gap-3 px-4 py-3.5";

export function AccountView() {
  const me = useMe();
  const update = useUpdateMe();
  const logout = useLogout();
  const qc = useQueryClient();
  const waiting = usePendingWrites().length;
  const router = useRouter();
  const [theme, setTheme] = useTheme();
  const [name, setName] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  if (!me.data) return <ListSkeleton rows={3} />;
  const u = me.data;
  const signOut = () => {
    if (waiting && !window.confirm(`${waiting} change${waiting > 1 ? "s haven't" : " hasn't"} synced yet and will be lost. Sign out anyway?`)) return;
    // Only leave once the server has ended the session: otherwise the cookie lives on and /login bounces back.
    // Wipe the stored copy now: the throttled cache write may not run before the next page (hunt #29).
    const done = () => { localStorage.removeItem(CACHE_KEY); router.replace("/login"); };
    logout.mutate(undefined, {
      onSuccess: done,
      // A session that already died is as good as signed out.
      onError: (e) => (isApiError(e, "UNAUTHENTICATED") ? (qc.clear(), done()) : toast("Couldn't sign out. Check your connection and try again.")),
    });
  };

  return (
    <div className="max-w-[672px] space-y-8">
      <PageHeader title="Account" />
      <Card className="flex flex-wrap items-center gap-4 p-5">
        <Avatar user={u} size={56} />
        <div className="min-w-0 flex-1">
          {name === null ? (
            <>
              <p className="truncate text-[17px] font-semibold">{u.name}</p>
              <p className="truncate text-[13px] text-muted">{u.email}</p>
            </>
          ) : (
            <Input data-testid="account-name-input" aria-label="Your name" autoFocus value={name} maxLength={100} onChange={(e) => setName(e.target.value)} className="h-10" />
          )}
        </div>
        {name === null ? (
          <Button size="sm" variant="secondary" data-testid="account-edit-name" onClick={() => setName(u.name)}>Edit</Button>
        ) : (
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setName(null)}>Cancel</Button>
            <Button size="sm" data-testid="account-save-name" disabled={!name.trim()} loading={update.isPending} onClick={() => update.mutate({ name: name.trim() }, { onSuccess: () => (setName(null), toast("Name updated")) })}>Save</Button>
          </div>
        )}
      </Card>
      <FormError>{update.error?.message}</FormError>

      <section>
        <SectionLabel>Preferences</SectionLabel>
        <Card className="divide-y divide-border">
          <label className={row}>
            <Coins className="size-5 text-muted" strokeWidth={1.75} />
            <span className="flex-1">Default currency</span>
            <Select pill data-testid="account-currency" aria-label="Default currency" value={u.defaultCurrency} onChange={(e) => update.mutate({ defaultCurrency: e.target.value }, { onSuccess: () => toast("Default currency updated") })}>
              {CURRENCIES.map((c) => <option key={c.code}>{c.code}</option>)}
            </Select>
          </label>
          <div className={row}>
            <Palette className="size-5 text-muted" strokeWidth={1.75} />
            <span className="flex-1">Theme</span>
            <Segmented aria-label="Theme" value={theme} onChange={setTheme} testIdPrefix="theme" options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "system", label: "System" }]} />
          </div>
        </Card>
      </section>

      <section>
        <SectionLabel>About</SectionLabel>
        <Card className="divide-y divide-border">
          <Link href="/spending" data-testid="account-spending" className={`${row} hover:bg-bg-subtle`}>
            <ChartColumn className="size-5 text-muted" strokeWidth={1.75} />
            <span className="flex-1">My spending</span>
          </Link>
          <Link href="/expenses" data-testid="account-expenses" className={`${row} hover:bg-bg-subtle md:hidden`}>
            <List className="size-5 text-muted" strokeWidth={1.75} />
            <span className="flex-1">All expenses</span>
          </Link>
          <Link href="/import" data-testid="account-import" className={`${row} hover:bg-bg-subtle`}>
            <FileUp className="size-5 text-muted" strokeWidth={1.75} />
            <span className="flex-1">Import from Splitwise</span>
          </Link>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className={`${row} hover:bg-bg-subtle`}>
            <ExternalLink className="size-5 text-muted" strokeWidth={1.75} />
            <span className="flex-1">Open source on GitHub</span>
          </a>
          <Link href="/privacy" data-testid="account-privacy" className={`${row} hover:bg-bg-subtle`}>
            <ShieldCheck className="size-5 text-muted" strokeWidth={1.75} />
            <span className="flex-1">Privacy policy</span>
          </Link>
        </Card>
      </section>

      <Card>
        <button data-testid="account-signout" onClick={signOut} disabled={logout.isPending} className="flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3.5 font-semibold text-danger hover:bg-bg-subtle">
          <LogOut className="size-5" strokeWidth={1.75} /> Sign out
        </button>
      </Card>

      <section>
        <Card className="flex flex-wrap items-center gap-3 p-4">
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Delete account</span>
            <span className="block text-[13px] text-muted">Permanently remove your account. You must be settled up first.</span>
          </span>
          <Button variant="danger" data-testid="account-delete" onClick={() => setDeleting(true)}><Trash2 className="size-4" /> Delete account</Button>
        </Card>
      </section>
      {deleting && <DeleteAccountDialog email={u.email} onClose={() => setDeleting(false)} />}
    </div>
  );
}
