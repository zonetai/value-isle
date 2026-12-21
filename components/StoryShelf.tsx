"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { STORIES } from "@/data/stories";
import { NPCS } from "@/data/walk";
import { layerOf } from "@/lib/site";
import { StoryBook, READ_KEY } from "./StoryBook";

/* 首頁的「島民故事」書架：九本書並排，書背顏色＝這位島民最常碰到的那一層。
   點書背直接翻開故事書（跟走進島上點島民聊天時是同一本），讀完會記成已讀。 */
const BOOKS = NPCS.filter((n) => STORIES[n.id]).map((n, i) => ({ id: n.id, who: n.who, layer: n.layer, h: [92, 100, 88, 96, 104, 90, 98, 86, 94][i % 9] }));

export function StoryShelf() {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [read, setRead] = useState<string[]>([]);
  useEffect(() => { try { setRead(JSON.parse(localStorage.getItem(READ_KEY) || "[]")); } catch { /* 沒有就算了 */ } }, [open]);
  const markRead = (id: string) => {
    setRead((r) => { const n = r.includes(id) ? r : [...r, id]; try { localStorage.setItem(READ_KEY, JSON.stringify(n)); } catch { /* 私密模式存不了 */ } return n; });
  };
  const cur = open ? NPCS.find((n) => n.id === open) : null;
  return (
    <>
      <div className="shelf" role="list">
        {BOOKS.map((b) => {
          const done = read.includes(b.id);
          return (
            <button key={b.id} role="listitem" className={"book book-" + b.layer + (done ? " read" : "")} style={{ "--bh": b.h + "%" } as React.CSSProperties}
              onClick={() => setOpen(b.id)} aria-label={`翻開《${STORIES[b.id].title}》，${b.who}的故事，屬於${layerOf(b.layer).name}${done ? "（已讀）" : ""}`}>
              <span className="book-t">{STORIES[b.id].title}</span>
              <span className="book-w">{b.who}</span>
            </button>
          );
        })}
      </div>
      {cur && (
        <StoryBook id={cur.id} who={cur.who} color={layerOf(cur.layer).hex}
          onClose={() => setOpen(null)} onRead={markRead}
          onGo={(href) => { setOpen(null); router.push(href); }} />
      )}
    </>
  );
}
