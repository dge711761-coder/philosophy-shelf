import { useEffect, useMemo, useState } from "react";
import {
  BookMarked,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Download,
  ExternalLink,
  Heart,
  Layers,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import {
  PHILOSOPHY_BOOKS,
  PHILOSOPHY_CATEGORIES,
  PHILOSOPHY_STATS,
  READING_ROADMAP,
  type PhilosophyBook,
  type PhilosophyCategoryId,
} from "../data/philosophyCatalog";
import type { ThemeId } from "./DashboardPage";
import { GlassButton, GlassTabs } from "@/components/liquid-glass";

interface Props {
  theme: ThemeId;
  notify: (text: string, type?: "success" | "error" | "info") => void;
}

type ReadStatus = "unread" | "reading" | "done";
type FilterCategory = "all" | "recommended" | PhilosophyCategoryId;
type ShelfFilter = "all" | "fav" | "reading" | "done";
type ViewMode = "books" | "authors";

interface ReadingRecord {
  status: ReadStatus;
  favorite: boolean;
}

const STORAGE_KEY = "ag-philosophy-shelf-v1";

function loadRecords(): Record<string, ReadingRecord> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as Record<string, ReadingRecord>;
  } catch {}
  return {};
}

function getDirectLinks(book: PhilosophyBook) {
  const gutenbergHtml = book.gutenbergId
    ? `https://www.gutenberg.org/ebooks/${book.gutenbergId}.html.images`
    : undefined;
  const gutenbergHub = book.gutenbergId
    ? `https://www.gutenberg.org/ebooks/${book.gutenbergId}`
    : undefined;
  const wereadUrl = book.wereadKeyword
    ? `https://weread.qq.com/web/search/books?keyword=${encodeURIComponent(book.wereadKeyword)}`
    : undefined;

  // Primary direct click-to-read target
  const primary = book.zhDirectUrl
    ? { url: book.zhDirectUrl, label: book.zhDirectLabel || "中文全本直读", kind: "zh" as const }
    : gutenbergHtml
    ? { url: gutenbergHtml, label: "免费在线直读", kind: "gutenberg" as const }
    : wereadUrl
    ? { url: wereadUrl, label: "微信读书搜中文", kind: "weread" as const }
    : null;

  return { primary, gutenbergHtml, gutenbergHub, wereadUrl };
}

function DifficultyStars({ level, isDark }: { level: 1 | 2 | 3; isDark: boolean }) {
  const labels = { 1: "入门好读", 2: "进阶思考", 3: "硬核经典" };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${
        level === 1
          ? isDark
            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-400/25"
            : "bg-emerald-50 text-emerald-700 border border-emerald-200/80"
          : level === 2
          ? isDark
            ? "bg-amber-500/15 text-amber-300 border border-amber-400/25"
            : "bg-amber-50 text-amber-700 border border-amber-200/80"
          : isDark
          ? "bg-violet-500/15 text-violet-300 border border-violet-400/25"
          : "bg-violet-50 text-violet-700 border border-violet-200/80"
      }`}
    >
      <span>{"★".repeat(level)}{"☆".repeat(3 - level)}</span>
      <span>{labels[level]}</span>
    </span>
  );
}

export function PhilosophyPage({ theme, notify }: Props) {
  const isDark = theme === "obsidian";
  const isBlush = theme === "blush";

  const [category, setCategory] = useState<FilterCategory>("all");
  const [shelfFilter, setShelfFilter] = useState<ShelfFilter>("all");
  const [onlyDirectFree, setOnlyDirectFree] = useState(false);
  const [difficulty, setDifficulty] = useState<0 | 1 | 2 | 3>(0);
  const [viewMode, setViewMode] = useState<ViewMode>("authors");
  const [query, setQuery] = useState("");
  const [showRoadmap, setShowRoadmap] = useState(false);
  const [expandedAuthors, setExpandedAuthors] = useState<Record<string, boolean>>({});
  const [records, setRecords] = useState<Record<string, ReadingRecord>>(() => loadRecords());

  const toggleAuthorExpand = (author: string) => {
    setExpandedAuthors((prev) => ({ ...prev, [author]: !prev[author] }));
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {}
  }, [records]);

  const toggleFavorite = (book: PhilosophyBook) => {
    setRecords((prev) => {
      const cur = prev[book.id] || { status: "unread" as ReadStatus, favorite: false };
      const nextFav = !cur.favorite;
      notify(nextFav ? `已收藏 ${book.title}` : `已取消收藏 ${book.title}`, "info");
      return { ...prev, [book.id]: { ...cur, favorite: nextFav } };
    });
  };

  const cycleStatus = (book: PhilosophyBook) => {
    setRecords((prev) => {
      const cur = prev[book.id] || { status: "unread" as ReadStatus, favorite: false };
      const next: ReadStatus =
        cur.status === "unread" ? "reading" : cur.status === "reading" ? "done" : "unread";
      const msg =
        next === "reading"
          ? `已标记 ${book.title} 为「在读」`
          : next === "done"
          ? `太棒了！${book.title} 已标记「读完」`
          : `已重置 ${book.title} 阅读状态`;
      notify(msg, next === "done" ? "success" : "info");
      return { ...prev, [book.id]: { ...cur, status: next } };
    });
  };

  const stats = useMemo(() => {
    const authors = new Set(PHILOSOPHY_BOOKS.map((b) => b.author));
    let fav = 0;
    let reading = 0;
    let done = 0;
    for (const r of Object.values(records)) {
      if (r.favorite) fav++;
      if (r.status === "reading") reading++;
      if (r.status === "done") done++;
    }
    return {
      authorCount: authors.size,
      bookCount: PHILOSOPHY_BOOKS.length,
      fav,
      reading,
      done,
    };
  }, [records]);

  const categoryMetaMap = useMemo(() => {
    const map = new Map<PhilosophyCategoryId, (typeof PHILOSOPHY_CATEGORIES)[number]>();
    for (const c of PHILOSOPHY_CATEGORIES) map.set(c.id, c);
    return map;
  }, []);

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PHILOSOPHY_BOOKS.filter((b) => {
      if (category === "recommended" && !b.recommended) return false;
      if (category !== "all" && category !== "recommended" && b.category !== category) return false;
      if (difficulty !== 0 && b.difficulty !== difficulty) return false;
      if (onlyDirectFree && !b.zhDirectUrl && !b.gutenbergId) return false;

      const rec = records[b.id];
      if (shelfFilter === "fav" && !rec?.favorite) return false;
      if (shelfFilter === "reading" && rec?.status !== "reading") return false;
      if (shelfFilter === "done" && rec?.status !== "done") return false;

      if (!q) return true;
      const catLabel = categoryMetaMap.get(b.category)?.label || "";
      const hay = `${b.title} ${b.author} ${b.authorEn || ""} ${b.origin} ${b.school} ${catLabel} ${b.summary}`.toLowerCase();
      return q.split(/\s+/).every((tok) => hay.includes(tok));
    });
  }, [category, difficulty, onlyDirectFree, shelfFilter, query, records, categoryMetaMap]);

  const groupedByAuthor = useMemo(() => {
    const map = new Map<
      string,
      {
        author: string;
        authorEn?: string;
        origin: string;
        school: string;
        category: PhilosophyCategoryId;
        books: PhilosophyBook[];
      }
    >();
    for (const b of filteredBooks) {
      const existing = map.get(b.author);
      if (existing) {
        existing.books.push(b);
      } else {
        map.set(b.author, {
          author: b.author,
          authorEn: b.authorEn,
          origin: b.origin,
          school: b.school,
          category: b.category,
          books: [b],
        });
      }
    }
    return Array.from(map.values());
  }, [filteredBooks]);

  const accentPrimaryBtn = isBlush
    ? "bg-gradient-to-r from-pink-500 via-rose-500 to-fuchsia-400 hover:from-pink-600 hover:to-fuchsia-500 text-white shadow-sm shadow-pink-500/25"
    : "bg-gradient-to-r from-blue-500 via-indigo-500 to-violet-500 hover:from-blue-600 hover:to-violet-600 text-white shadow-sm shadow-blue-500/25";

  const activePillClass = isDark
    ? "bg-white/16 text-white border-white/25 shadow-sm"
    : isBlush
    ? "bg-gradient-to-r from-pink-500 to-rose-400 text-white border-pink-400/50 shadow-sm shadow-pink-500/20"
    : "bg-slate-900 text-white border-slate-900 shadow-sm";

  const idlePillClass = isDark
    ? "bg-white/[0.05] text-slate-300 border-white/10 hover:bg-white/10"
    : isBlush
    ? "bg-white/75 text-slate-700 border-pink-200/70 hover:bg-pink-50/90"
    : "bg-white/75 text-slate-700 border-slate-200/80 hover:bg-white";

  const renderBookActions = (book: PhilosophyBook, compact = false) => {
    const { primary, gutenbergHtml, gutenbergHub, wereadUrl } = getDirectLinks(book);
    const rec = records[book.id] || { status: "unread" as ReadStatus, favorite: false };

    return (
      <div className={`flex flex-wrap items-center gap-2 ${compact ? "pt-2" : "pt-3 mt-auto border-t border-black/[0.05] dark:border-white/[0.07]"}`}>
        {primary && (
          <a
            href={primary.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              primary.kind === "zh"
                ? "bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white shadow-sm shadow-emerald-500/25"
                : accentPrimaryBtn
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>{primary.label}</span>
            <ExternalLink className="w-3 h-3 opacity-80 shrink-0" />
          </a>
        )}

        {/* If primary was Chinese direct link AND there's also a Gutenberg English copy (e.g. Mill On Liberty) */}
        {book.zhDirectUrl && gutenbergHtml && (
          <a
            href={gutenbergHtml}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium border transition ${idlePillClass}`}
          >
            <span>英文原版</span>
            <ExternalLink className="w-3 h-3 opacity-65" />
          </a>
        )}

        {book.wikisourceUrl && (
          <a
            href={book.wikisourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium border transition ${idlePillClass}`}
          >
            <span>维基文库</span>
            <ExternalLink className="w-3 h-3 opacity-65" />
          </a>
        )}

        {gutenbergHub && (
          <a
            href={gutenbergHub}
            target="_blank"
            rel="noopener noreferrer"
            title="前往古登堡计划免费下载 EPUB / Kindle / TXT"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium border transition ${idlePillClass}`}
          >
            <Download className="w-3 h-3 opacity-75" />
            <span>电子书</span>
          </a>
        )}

        {wereadUrl && primary?.kind !== "weread" && (
          <a
            href={wereadUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium border transition ${idlePillClass}`}
          >
            <span>微信读书搜中文</span>
            <ExternalLink className="w-3 h-3 opacity-65" />
          </a>
        )}

        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => cycleStatus(book)}
            title="点击切换阅读进度（未读 → 在读 → 已读）"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
              rec.status === "done"
                ? isDark
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/35"
                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
                : rec.status === "reading"
                ? isDark
                  ? "bg-sky-500/20 text-sky-300 border-sky-400/35"
                  : isBlush
                  ? "bg-pink-50 text-pink-700 border-pink-200"
                  : "bg-blue-50 text-blue-700 border-blue-200"
                : idlePillClass
            }`}
          >
            {rec.status === "done" ? (
              <>
                <CheckCircle2 className="w-3 h-3" />
                <span>已读</span>
              </>
            ) : rec.status === "reading" ? (
              <>
                <BookMarked className="w-3 h-3" />
                <span>在读</span>
              </>
            ) : (
              <span>未读</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => toggleFavorite(book)}
            aria-label={rec.favorite ? "取消收藏" : "收藏这本书"}
            title={rec.favorite ? "取消收藏" : "加入收藏"}
            className={`w-7 h-7 rounded-full flex items-center justify-center border transition cursor-pointer ${
              rec.favorite
                ? "bg-rose-500 text-white border-rose-400 shadow-xs shadow-rose-500/30"
                : idlePillClass
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${rec.favorite ? "fill-current" : ""}`} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Top Hero Glass Header */}
      <section className="glass-card rounded-[28px] p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <div
                className={`w-9 h-9 squircle bg-gradient-to-br ${
                  isBlush ? "from-pink-400 via-rose-400 to-purple-400" : "from-violet-500 via-indigo-500 to-sky-500"
                } flex items-center justify-center shadow-md`}
              >
                <BookOpen className="w-4.5 h-4.5 text-white" />
              </div>
              <h1 className={`text-xl sm:text-2xl font-bold tracking-tight ${isDark ? "text-white" : "text-slate-900"}`}>
                哲学免费书架
              </h1>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  isDark
                    ? "bg-violet-500/20 text-violet-200 border border-violet-400/25"
                    : isBlush
                    ? "bg-pink-100/90 text-pink-700 border border-pink-200"
                    : "bg-indigo-50 text-indigo-700 border border-indigo-200/80"
                }`}
              >
                {stats.authorCount} 位名家 · {stats.bookCount} 部经典（含 {PHILOSOPHY_STATS.directFreeCount} 部免费直读）
              </span>
            </div>
            <p className={`text-xs sm:text-sm leading-relaxed max-w-3xl ${isDark ? "text-slate-300" : "text-slate-600"}`}>
              每位哲学家名下均已补全最火、最具代表性的全套名作；有合法免费全文渠道的标有绿色/蓝色直读按钮，其余经典也可一键跳转微信读书搜中文版。
              <span className="opacity-80">（古登堡英文原著在 Chrome / Edge 右键点「翻译成中文」即可整本读中文）</span>
            </p>
          </div>

          {/* Right Controls: View Mode + Beginner Roadmap */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <GlassTabs
              aria-label="书架浏览方式"
              value={viewMode}
              onValueChange={setViewMode}
              size="sm"
              surface="hybrid"
              options={[
                { value: "authors", label: "按哲学家", icon: <Users className="w-3.5 h-3.5" /> },
                { value: "books", label: "按书目", icon: <Layers className="w-3.5 h-3.5" /> },
              ]}
            />
            <GlassButton
              size="sm"
              surface="hybrid"
              pull={false}
              onClick={() => setShowRoadmap((v) => !v)}
              icon={<Compass className={`w-3.5 h-3.5 ${isBlush ? "text-pink-500" : "text-violet-500"}`} />}
              iconPosition="start"
            >
              <span>{showRoadmap ? "收起路线" : "入门路线"}</span>
            </GlassButton>
          </div>
        </div>

        {/* Collapsible 4-Step Beginner Roadmap */}
        {showRoadmap && (
          <div
            className={`mt-4 pt-4 border-t grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 ${
              isDark ? "border-white/10" : "border-slate-900/[0.06]"
            }`}
          >
            {READING_ROADMAP.map((stage) => (
              <div
                key={stage.step}
                className={`rounded-2xl p-3.5 border ${
                  isDark
                    ? "bg-white/[0.04] border-white/10"
                    : isBlush
                    ? "bg-white/75 border-pink-200/70"
                    : "bg-white/75 border-slate-200/75"
                }`}
              >
                <div className={`text-xs font-bold ${isBlush ? "text-pink-600 dark:text-pink-300" : "text-indigo-600 dark:text-sky-300"}`}>
                  {stage.step}
                </div>
                <div className={`text-[11px] mt-1 mb-2.5 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                  {stage.desc}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {stage.picks.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => {
                        setCategory("all");
                        setShelfFilter("all");
                        setDifficulty(0);
                        setQuery(name);
                      }}
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium border transition cursor-pointer ${idlePillClass}`}
                    >
                      《{name}》
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Search + Personal Reading Filter Bar */}
        <div className="mt-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${
                isDark ? "text-slate-400" : "text-slate-400"
              }`}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜作者、书名或主题（如：缪塞、罪与罚、加缪、尼采、庄子、反内耗）..."
              className={`w-full pl-10 pr-9 py-2.5 rounded-2xl text-sm border outline-none transition ${
                isDark
                  ? "bg-white/[0.06] border-white/12 text-white placeholder:text-slate-400 focus:border-sky-400/60"
                  : isBlush
                  ? "bg-white/85 border-pink-200/80 text-slate-900 placeholder:text-slate-400 focus:border-pink-400"
                  : "bg-white/85 border-slate-200/85 text-slate-900 placeholder:text-slate-400 focus:border-blue-400"
              }`}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="清空搜索"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded-full opacity-60 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Personal Shelf Progress Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: `全部 ${stats.bookCount}` },
                { id: "fav", label: `♥ 收藏 ${stats.fav}` },
                { id: "reading", label: `在读 ${stats.reading}` },
                { id: "done", label: `已读 ${stats.done}` },
              ] as Array<{ id: ShelfFilter; label: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setShelfFilter(item.id)}
                className={`px-3 py-2 rounded-full text-xs font-semibold border transition cursor-pointer whitespace-nowrap ${
                  shelfFilter === item.id ? activePillClass : idlePillClass
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Category Chips + Difficulty Filter */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCategory("all")}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
              category === "all" ? activePillClass : idlePillClass
            }`}
          >
            全部分类
          </button>
          <button
            type="button"
            onClick={() => setCategory("recommended")}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
              category === "recommended" ? activePillClass : idlePillClass
            }`}
          >
            <Sparkles className="w-3 h-3" />
            <span>新手精选</span>
          </button>
          {PHILOSOPHY_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                category === c.id ? activePillClass : idlePillClass
              }`}
            >
              {c.shortLabel}
            </button>
          ))}

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setOnlyDirectFree((v) => !v)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                onlyDirectFree
                  ? "bg-emerald-500 text-white border-emerald-400 shadow-xs"
                  : idlePillClass
              }`}
            >
              {onlyDirectFree ? "✓ 仅看免费直读" : "仅看免费直读"}
            </button>
            {([0, 1, 2, 3] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setDifficulty(lvl)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                  difficulty === lvl ? activePillClass : idlePillClass
                }`}
              >
                {lvl === 0 ? "不限难度" : lvl === 1 ? "★ 入门" : lvl === 2 ? "★★ 进阶" : "★★★ 硬核"}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Active Category Hint + Match Counter */}
      <div className="flex items-center justify-between px-1 text-xs">
        <div className={isDark ? "text-slate-400" : "text-slate-500"}>
          {category !== "all" && category !== "recommended"
            ? categoryMetaMap.get(category)?.subtitle
            : category === "recommended"
            ? "零基础最不劝退、读完立刻有收获的 17 本口碑入门经典"
            : "点击每本书底部的按钮即可直接免费在线阅读或搜中文版"}
        </div>
        <div className={`font-mono tabular-nums shrink-0 ml-3 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
          当前显示 {filteredBooks.length} 本 / {groupedByAuthor.length} 位作者
        </div>
      </div>

      {/* Empty State */}
      {filteredBooks.length === 0 ? (
        <div className="glass-card rounded-[26px] p-10 text-center space-y-3">
          <BookOpen className="w-9 h-9 mx-auto opacity-35" />
          <div className="text-sm font-semibold">当前筛选条件下没有找到匹配的书籍</div>
          <button
            type="button"
            onClick={() => {
              setCategory("all");
              setShelfFilter("all");
              setOnlyDirectFree(false);
              setDifficulty(0);
              setQuery("");
            }}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${accentPrimaryBtn}`}
          >
            重置全部筛选
          </button>
        </div>
      ) : viewMode === "books" ? (
        /* Book Card Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredBooks.map((book) => {
            const catMeta = categoryMetaMap.get(book.category);
            return (
              <article
                key={book.id}
                className="bento-tile rounded-[24px] p-5 flex flex-col gap-3"
              >
                {/* Top Meta Row */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span
                        className={`inline-block w-2 h-2 rounded-full bg-gradient-to-r ${
                          catMeta?.badgeColor || "from-indigo-500 to-sky-500"
                        }`}
                      />
                      <span className={`text-[11px] font-semibold ${isDark ? "text-slate-300" : "text-slate-600"}`}>
                        {catMeta?.label}
                      </span>
                      {book.recommended && (
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                            isBlush
                              ? "bg-pink-500/15 text-pink-600 dark:text-pink-300"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          推荐入门
                        </span>
                      )}
                    </div>
                    <h2 className={`text-lg font-bold tracking-tight leading-snug ${isDark ? "text-white" : "text-slate-900"}`}>
                      {book.title}
                    </h2>
                  </div>
                  <DifficultyStars level={book.difficulty} isDark={isDark} />
                </div>

                {/* Author Pill */}
                <div
                  className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs px-3 py-2 rounded-2xl ${
                    isDark
                      ? "bg-white/[0.045] text-slate-200 border border-white/[0.07]"
                      : isBlush
                      ? "bg-pink-50/70 text-slate-800 border border-pink-100/90"
                      : "bg-slate-900/[0.035] text-slate-800 border border-slate-900/[0.05]"
                  }`}
                >
                  <span className="font-bold">{book.author}</span>
                  {book.authorEn && <span className="opacity-60 text-[11px]">{book.authorEn}</span>}
                  <span className="opacity-35">·</span>
                  <span className="opacity-75 text-[11px]">{book.origin}</span>
                  <span className="opacity-35">·</span>
                  <span className="opacity-80 text-[11px]">{book.school}</span>
                </div>

                {/* Plain-Chinese Summary */}
                <p className={`text-xs sm:text-[13px] leading-relaxed ${isDark ? "text-slate-300" : "text-slate-600"}`}>
                  {book.summary}
                </p>

                {book.availabilityNote && (
                  <div className={`text-[11px] ${isDark ? "text-amber-300/80" : "text-amber-700/90"}`}>
                    注：{book.availabilityNote}
                  </div>
                )}

                {renderBookActions(book)}
              </article>
            );
          })}
        </div>
      ) : (
        /* Author Grouped View */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {groupedByAuthor.map((group) => {
            const catMeta = categoryMetaMap.get(group.category);
            const isSearching = query.trim().length > 0;
            const isExpanded = Boolean(expandedAuthors[group.author]) || isSearching || group.books.length <= 3;
            const visibleBooks = isExpanded ? group.books : group.books.slice(0, 3);
            const hiddenCount = group.books.length - visibleBooks.length;

            return (
              <section key={group.author} className="glass-card rounded-[26px] p-5 flex flex-col gap-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className={`text-lg font-bold ${isDark ? "text-white" : "text-slate-900"}`}>
                        {group.author}
                      </h2>
                      {group.authorEn && (
                        <span className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                          {group.authorEn}
                        </span>
                      )}
                    </div>
                    <div className={`text-xs mt-0.5 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                      {group.origin} · {group.school}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold text-white bg-gradient-to-r ${
                      catMeta?.badgeColor || "from-indigo-500 to-sky-500"
                    }`}
                  >
                    {catMeta?.shortLabel} · {group.books.length} 本
                  </span>
                </div>

                {/* Complete Book Title Shelf Strip for this Author */}
                {group.books.length > 1 && (
                  <div
                    className={`rounded-2xl px-3 py-2.5 border ${
                      isDark
                        ? "bg-white/[0.03] border-white/[0.07]"
                        : isBlush
                        ? "bg-pink-50/55 border-pink-100/90"
                        : "bg-slate-900/[0.025] border-slate-900/[0.05]"
                    }`}
                  >
                    <div className={`text-[10px] font-semibold mb-1.5 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                      收录全部代表作（绿点 = 免费全文直读，点书名可展开查看）
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {group.books.map((b) => {
                        const hasFree = Boolean(b.zhDirectUrl || b.gutenbergId);
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => {
                              if (!isExpanded) setExpandedAuthors((prev) => ({ ...prev, [group.author]: true }));
                              setTimeout(() => {
                                const el = document.getElementById(`book-${b.id}`);
                                if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
                              }, 60);
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border transition cursor-pointer ${idlePillClass}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                hasFree ? "bg-emerald-500" : isBlush ? "bg-pink-400" : "bg-slate-400"
                              }`}
                            />
                            <span>{b.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  {visibleBooks.map((book) => (
                    <div
                      id={`book-${book.id}`}
                      key={book.id}
                      className={`rounded-2xl p-3.5 border ${
                        isDark
                          ? "bg-white/[0.04] border-white/[0.08]"
                          : isBlush
                          ? "bg-white/75 border-pink-100/90"
                          : "bg-white/75 border-slate-200/70"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className={`font-bold text-sm ${isDark ? "text-white" : "text-slate-900"}`}>
                            {book.title}
                          </span>
                          {(book.zhDirectUrl || book.gutenbergId) ? (
                            <span
                              className={`px-1.5 py-0.2 rounded-full text-[10px] font-semibold ${
                                isDark
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : "bg-emerald-50 text-emerald-700 border border-emerald-200/70"
                              }`}
                            >
                              免费直读
                            </span>
                          ) : (
                            <span
                              className={`px-1.5 py-0.2 rounded-full text-[10px] font-semibold ${
                                isDark
                                  ? "bg-white/[0.08] text-slate-300"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              代表名作
                            </span>
                          )}
                          {book.recommended && (
                            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                              推荐
                            </span>
                          )}
                        </div>
                        <DifficultyStars level={book.difficulty} isDark={isDark} />
                      </div>
                      <p className={`text-xs mt-1.5 leading-relaxed ${isDark ? "text-slate-300" : "text-slate-600"}`}>
                        {book.summary}
                      </p>
                      {renderBookActions(book, true)}
                    </div>
                  ))}
                </div>

                {group.books.length > 3 && !isSearching && (
                  <button
                    type="button"
                    onClick={() => toggleAuthorExpand(group.author)}
                    className={`w-full py-2 rounded-2xl text-xs font-semibold border transition flex items-center justify-center gap-1.5 cursor-pointer ${idlePillClass}`}
                  >
                    {isExpanded ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" />
                        <span>收起部分书目（保留前 3 本详解）</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" />
                        <span>展开该作者其余 {hiddenCount} 本书的导读与链接</span>
                      </>
                    )}
                  </button>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
