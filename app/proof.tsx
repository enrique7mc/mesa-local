"use client";

import { Popover } from "@base-ui/react/popover";
import type { Cite } from "@/lib/contract";

export const host = (u: string) => {
  const h = new URL(u).hostname.replace(/^www\./, "");
  if (/^(bit\.ly|forms\.gle|docs\.google\.com)$/.test(h)) return "application form";
  return /\.pdf$/i.test(u) ? `${h} PDF` : h;
};

/** Shows the exact words on the organizer's page that support a fact. */
export function Proof({ quote, url, label }: Cite & { label?: string }) {
  return (
    <Popover.Root>
      <Popover.Trigger className="link whitespace-nowrap text-[15px] text-soft">{label ?? host(url)}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={8} collisionPadding={16} className="z-10">
          <Popover.Popup className="w-[min(360px,calc(100vw-32px))] rounded-xl border-[1.5px] border-ink bg-white p-4 shadow-lg outline-none">
            <Popover.Title className="text-[15px] text-soft">The page says</Popover.Title>
            <Popover.Description className="my-2 text-lg font-semibold leading-snug">“{quote}”</Popover.Description>
            <a href={url} target="_blank" rel="noreferrer" className="link font-semibold">
              Open {host(url) === "application form" ? "the application form" : host(url)}
            </a>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
