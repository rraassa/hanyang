import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { isAdminUser } from "../lib/reviewApi";
import {
  addInquiryMessage,
  createInquiry,
  deleteInquiry,
  getInquiries,
  updateInquiry,
} from "../lib/inquiryApi_new";
import "./InquiryView_new.css";

const PAGE_SIZE = 10;
const CATEGORIES = [
  { id: "양도", sub: "판매할 때", badge: "bg-[#0E2A7B] text-white" },
  { id: "양수", sub: "구매할 때", badge: "bg-[#4C2E91] text-white" },
  { id: "시세", sub: "가격 문의", badge: "bg-[#FFC94D] text-[#3a2900]" },
  { id: "기타", sub: "그 밖의 질문", badge: "bg-gray-200 text-gray-800" },
];

const primary =
  "inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#0E2A7B] px-6 text-base font-bold text-white shadow-[0_8px_18px_rgba(14,42,123,0.35)] transition hover:-translate-y-0.5 hover:bg-[#0b235f] disabled:opacity-50";
const secondary =
  "inline-flex min-h-[48px] items-center justify-center rounded-xl bg-white px-6 text-base font-bold text-[#0E2A7B] shadow-[0_4px_12px_rgba(0,0,0,0.12)] transition hover:-translate-y-0.5";
const field =
  "mt-2 w-full rounded-xl border border-[#d9d8e6] bg-white px-4 text-base font-normal text-black outline-none transition placeholder:text-gray-500 focus:border-[#0E2A7B] focus:ring-2 focus:ring-[#0E2A7B]/20";
const card = "rounded-2xl bg-white shadow-[0_10px_30px_rgba(14,42,123,0.14)]";

const pad = (n) => String(n).padStart(2, "0");
const formatDate = (value, withTime) => {
  const d = new Date(value);
  const date = `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (withTime) return `${date} ${time}`;
  return d.toDateString() === new Date().toDateString() ? time : date;
};

function Badge({ category }) {
  const style = CATEGORIES.find((item) => item.id === category)?.badge;
  return <span className={`inline-block shrink-0 rounded-md px-2.5 py-0.5 text-sm font-bold ${style}`}>{category}</span>;
}

function Status({ answered }) {
  return (
    <span
      className={`inline-block shrink-0 rounded-full px-3 py-1 text-sm font-bold ${
        answered ? "bg-[#e3e8fa] text-[#0E2A7B]" : "bg-[#fdeedd] text-[#8a4300]"
      }`}
    >
      {answered ? "답변 완료" : "답변 대기"}
    </span>
  );
}

function Lock() {
  return (
    <svg viewBox="0 0 24 24" className="inline h-4 w-4 shrink-0 text-gray-500" role="img" aria-label="비밀글">
      <path fill="none" stroke="currentColor" strokeWidth="2.4" d="M8 11V7.5a4 4 0 0 1 8 0V11" />
      <rect x="5" y="11" width="14" height="10" rx="2.5" fill="currentColor" />
    </svg>
  );
}

/** 글쓰기 · 수정 */
function InquiryForm({ initial, onCancel, onSubmit }) {
  const [form, setForm] = useState(
    () =>
      initial || {
        category: "양도",
        title: "",
        content: "",
        name: sessionStorage.getItem("displayName") || "",
        contact: "",
        secret: true,
      }
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: "" }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!form.name.trim()) next.name = "이름을 입력해 주세요.";
    if (!form.title.trim()) next.title = "제목을 입력해 주세요.";
    if (!form.content.trim()) next.content = "문의 내용을 입력해 주세요.";
    setErrors(next);
    const first = ["name", "title", "content"].find((key) => next[key]);
    if (first) {
      document.getElementById(`inquiry-${first}`)?.focus();
      return;
    }
    setSaving(true);
    await onSubmit({
      category: form.category,
      title: form.title.trim(),
      content: form.content.trim(),
      name: form.name.trim(),
      contact: form.contact.trim(),
      secret: form.secret,
    });
    setSaving(false);
  };

  const error = (key) =>
    errors[key] && (
      <span id={`inquiry-${key}-error`} className="mt-1.5 block text-sm font-semibold text-red-600">
        {errors[key]}
      </span>
    );
  const invalid = (key) => ({
    "aria-invalid": Boolean(errors[key]),
    "aria-describedby": errors[key] ? `inquiry-${key}-error` : undefined,
  });

  return (
    <form onSubmit={submit} noValidate className={`${card} p-5 md:p-10`}>
      <h3 className="text-xl font-extrabold tracking-tight text-black md:text-2xl">
        {initial ? "문의 수정하기" : "무엇이 궁금하신가요?"}
      </h3>
      <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4" role="group" aria-label="문의 종류">
        {CATEGORIES.map((item) => {
          const active = form.category === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => setForm((prev) => ({ ...prev, category: item.id }))}
              className={`rounded-xl px-4 py-3 text-left transition duration-200 hover:-translate-y-0.5 ${
                active
                  ? `${item.id === "양수" ? "bg-[#4C2E91]" : "bg-[#0E2A7B]"} text-white shadow-[0_8px_18px_rgba(14,42,123,0.35)]`
                  : "bg-[#f4f4fa] text-[#0E2A7B]"
              }`}
            >
              <span className="block text-lg font-extrabold">{item.id}</span>
              <span className={`block text-sm ${active ? "text-white/90" : "text-gray-600"}`}>{item.sub}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <label className="block text-base font-bold text-black" htmlFor="inquiry-name">
          이름
          <input id="inquiry-name" value={form.name} maxLength={20} autoComplete="name" onChange={set("name")} className={`${field} h-12`} {...invalid("name")} />
          {error("name")}
        </label>
        <label className="block text-base font-bold text-black" htmlFor="inquiry-contact">
          연락처 <span className="font-normal text-gray-600">(선택, 관리자만 볼 수 있어요)</span>
          <input id="inquiry-contact" type="tel" value={form.contact} maxLength={20} autoComplete="tel" onChange={set("contact")} placeholder="010-0000-0000" className={`${field} h-12`} />
        </label>
      </div>
      <label className="mt-5 block text-base font-bold text-black" htmlFor="inquiry-title">
        제목
        <input id="inquiry-title" value={form.title} maxLength={60} onChange={set("title")} placeholder="제목을 입력해 주세요." className={`${field} h-12`} {...invalid("title")} />
        {error("title")}
      </label>
      <label className="mt-5 block text-base font-bold text-black" htmlFor="inquiry-content">
        내용
        <textarea id="inquiry-content" rows={8} value={form.content} maxLength={2000} onChange={set("content")} placeholder="궁금한 점을 편하게 적어 주세요." className={`${field} resize-y py-3 leading-relaxed`} {...invalid("content")} />
        <span className="flex justify-between gap-4">
          <span>{error("content")}</span>
          <span className="mt-1.5 shrink-0 text-sm font-normal text-gray-600">{form.content.length} / 2000</span>
        </span>
      </label>

      <label className="mt-3 flex min-h-[44px] w-fit cursor-pointer items-center gap-3 text-base text-black" htmlFor="inquiry-secret">
        <input id="inquiry-secret" type="checkbox" checked={form.secret} onChange={set("secret")} className="h-5 w-5 accent-[#0E2A7B]" />
        <span><b>비밀글</b>로 쓰기 (나와 관리자만 볼 수 있어요)</span>
      </label>

      <div className="mt-6 flex justify-end gap-2.5">
        <button type="button" onClick={onCancel} className={secondary}>취소</button>
        <button type="submit" disabled={saving} className={primary}>{initial ? "수정 완료" : "문의 등록"}</button>
      </div>
    </form>
  );
}

/** 글 보기 · 답변 */
function InquiryDetail({ item, isAdmin, onBack, onEdit, onDelete, onReply }) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSaving(true);
    if (await onReply(text.trim())) setText("");
    setSaving(false);
  };

  return (
    <div>
      <button type="button" onClick={onBack} className={`${secondary} mb-4`}>목록으로</button>
      <article className={`${card} overflow-hidden`}>
        <header className="border-b border-[#ecebf4] p-5 md:px-10 md:py-8">
          <div className="flex flex-wrap items-center gap-2">
            <Badge category={item.category} />
            <Status answered={item.answered} />
            {item.secret && <Lock />}
          </div>
          <h3 className="mt-3 break-words text-2xl font-extrabold leading-snug tracking-tight text-black md:text-3xl">{item.title}</h3>
          <p className="mt-2 text-base text-gray-600">
            {item.name} · {formatDate(item.createdAt, true)}
            {item.editedAt && " (수정됨)"}
          </p>
          {isAdmin && item.contact && (
            <p className="mt-1 text-base text-gray-600">
              연락처 <a href={`tel:${item.contact.replace(/[^\d+]/g, "")}`} className="font-bold text-[#0E2A7B] underline underline-offset-4">{item.contact}</a>
            </p>
          )}
        </header>

        <div className="p-5 md:px-10 md:py-8">
          <p className="min-h-[5rem] whitespace-pre-line break-words text-base leading-relaxed text-black md:text-lg">{item.content}</p>
          {(item.canEdit || item.canDelete) && (
            <div className="mt-5 flex gap-5 text-base font-semibold">
              {item.canEdit && <button type="button" onClick={onEdit} className="min-h-[44px] text-[#0E2A7B] underline underline-offset-4">수정</button>}
              {item.canDelete && <button type="button" onClick={onDelete} className="min-h-[44px] text-red-600 underline underline-offset-4">삭제</button>}
            </div>
          )}
        </div>

        <div className="bg-[#EBEAF3] p-5 md:px-10 md:py-8">
          {item.messages.length === 0 && (
            <p className="text-base text-gray-700">
              {isAdmin ? "아직 답변하지 않은 문의입니다." : "문의가 접수되었습니다. 답변이 등록되면 이곳에 표시됩니다."}
            </p>
          )}
          <ul className="space-y-4">
            {item.messages.map((message) => (
              <li key={message.id} className={`reply flex ${message.admin ? "" : "justify-end"}`}>
                <div
                  className={`max-w-[88%] rounded-2xl px-5 py-4 md:max-w-[75%] ${
                    message.admin ? "rounded-tl-[4px] bg-[#0E2A7B] text-white" : "rounded-tr-[4px] bg-white text-black"
                  }`}
                >
                  <p className={`text-sm ${message.admin ? "text-white/85" : "text-gray-600"}`}>
                    <b>{message.admin ? "한양상사" : item.name}</b> · {formatDate(message.createdAt, true)}
                  </p>
                  <p className="mt-1.5 whitespace-pre-line break-words text-base leading-relaxed">{message.text}</p>
                </div>
              </li>
            ))}
          </ul>

          {item.canReply && (
            <form onSubmit={submit} className="mt-6">
              <label htmlFor="inquiry-reply" className="text-base font-bold text-[#0E2A7B]">
                {isAdmin ? "답변 쓰기" : "추가 질문하기"}
              </label>
              <textarea id="inquiry-reply" rows={3} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder={isAdmin ? "손님께 보여 드릴 답변을 적어 주세요." : "더 궁금한 점을 적어 주세요."} className={`${field} resize-y py-3 leading-relaxed`} />
              <div className="mt-3 flex justify-end">
                <button type="submit" disabled={saving || !text.trim()} className={primary}>{isAdmin ? "답변 등록" : "질문 등록"}</button>
              </div>
            </form>
          )}
        </div>
      </article>
    </div>
  );
}

export default function InquiryView() {
  const navigate = useNavigate();
  const isLoggedIn = sessionStorage.getItem("isLoggedIn") === "true";
  const isAdmin = isAdminUser();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  // 메인의 "내가 한 문의"로 들어오면 내 문의부터 보여줌
  const [tab, setTab] = useState(() => (sessionStorage.getItem("inquiryTab") === "mine" ? "mine" : "all"));
  const [category, setCategory] = useState("");
  const [waitingOnly, setWaitingOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [mode, setMode] = useState("list"); // list | write | edit | detail
  const [selectedId, setSelectedId] = useState(null);
  const [notice, setNotice] = useState("");
  const timer = useRef(null);
  const topRef = useRef(null);

  useEffect(() => {
    if (!isLoggedIn) {
      alert("문의하기는 로그인 후 이용할 수 있습니다.");
      navigate("/login", { replace: true });
    }
  }, [isLoggedIn, navigate]);

  const load = useCallback(async () => {
    try {
      setItems(await getInquiries());
      setLoadError("");
    } catch (error) {
      setLoadError(error.message);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!isLoggedIn) return undefined;
    sessionStorage.removeItem("inquiryTab");
    load();
    window.addEventListener("focus", load); // 화면으로 돌아오면 새 글·답변을 다시 불러옴
    return () => {
      window.removeEventListener("focus", load);
      clearTimeout(timer.current);
    };
  }, [load, isLoggedIn]);

  const visible = useMemo(() => {
    return items.filter(
      (item) =>
        (tab === "all" || item.mine) &&
        (!category || item.category === category) &&
        (!waitingOnly || !item.answered)
    );
  }, [items, tab, category, waitingOnly]);

  if (!isLoggedIn) return null;

  const selected = items.find((item) => item.id === selectedId);
  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = visible.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const mineCount = items.filter((item) => item.mine).length;
  const waitingCount = items.filter((item) => !item.answered).length;

  const say = (text) => {
    setNotice(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(""), 3500);
  };
  const go = (next, id = null) => {
    if (next === "write" || next === "edit") setNotice("");
    setMode(next);
    setSelectedId(id);
    const top = (topRef.current?.getBoundingClientRect().top || 0) + window.scrollY - 140;
    if (window.scrollY > top) window.scrollTo({ top: Math.max(0, top) });
  };
  const attempt = async (work, done) => {
    try {
      const result = await work();
      await load();
      say(done);
      return result || true;
    } catch (error) {
      alert(error.message || "처리하지 못했습니다. 다시 시도해 주세요.");
      return null;
    }
  };
  const open = (item) => {
    if (item.canRead) go("detail", item.id);
    else say("비밀글은 작성자와 관리자만 볼 수 있습니다.");
  };
  const filter = (setter) => (value) => {
    setter(value);
    setPage(1);
  };

  return (
    <section className="inquiry w-full pb-8 md:px-4 md:pb-10">
      <div className="mx-auto w-full max-w-[1080px] pt-4 md:pt-6">
        <h2 className="text-center text-2xl font-extrabold tracking-tight text-[#0E2A7B] md:text-3xl">문의하기</h2>

        <div ref={topRef} className="mt-7 md:mt-10">
          {(mode === "write" || (mode === "edit" && selected)) && (
            <InquiryForm
              key={selectedId || "new"}
              initial={mode === "edit" ? selected : null}
              onCancel={() => go(mode === "edit" ? "detail" : "list", mode === "edit" ? selectedId : null)}
              onSubmit={async (form) => {
                const saved = await attempt(
                  () => (mode === "edit" ? updateInquiry(selectedId, form) : createInquiry(form)),
                  mode === "edit" ? "문의를 수정했습니다." : "문의를 등록했습니다."
                );
                if (saved) go("detail", saved.id);
              }}
            />
          )}

          {mode === "detail" && selected && (
            <InquiryDetail
              key={selected.id}
              item={selected}
              isAdmin={isAdmin}
              onBack={() => go("list")}
              onEdit={() => go("edit", selected.id)}
              onDelete={async () => {
                if (!window.confirm("문의를 삭제하시겠습니까? 삭제하면 되돌릴 수 없습니다.")) return;
                if (await attempt(() => deleteInquiry(selected.id), "문의를 삭제했습니다.")) go("list");
              }}
              onReply={(text) => attempt(() => addInquiryMessage(selected.id, text), isAdmin ? "답변을 등록했습니다." : "추가 질문을 등록했습니다.")}
            />
          )}

          {(mode === "list" || ((mode === "detail" || mode === "edit") && !selected)) && (
            <>
              <div className="phone-card relative overflow-hidden rounded-2xl rounded-tr-[4.5rem] bg-[#EBEAF3] p-6 shadow-[0_10px_30px_rgba(14,42,123,0.14)] md:min-h-[230px] md:p-10">
                <div className="relative z-10">
                  <p className="text-[1.35rem] font-extrabold leading-snug tracking-tight text-black md:text-4xl">
                    {isAdmin ? <>답변을 기다리는<br />문의가 {waitingCount}건 있습니다</> : <>궁금한 점을 남기시면<br />친절히 답해드리겠습니다</>}
                  </p>
                  <button type="button" onClick={() => go("write")} className={`${primary} mt-5 md:mt-7`}>문의 하기</button>
                </div>
                <div className="phone-art" aria-hidden="true">
                  <i /><i /><i />
                  <img src="/img/phone_new.webp" alt="" />
                </div>
              </div>

              <div className="mt-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="flex gap-2.5" role="group" aria-label="문의 목록">
                  {[["all", "전체 문의", items.length], ["mine", "내가 한 문의", mineCount]].map(([id, label, count]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={tab === id}
                      onClick={() => filter(setTab)(id)}
                      className={`min-h-[48px] flex-1 whitespace-nowrap rounded-xl px-4 text-base font-bold transition-all duration-200 md:flex-none md:px-7 ${
                        tab === id
                          ? "bg-[#0E2A7B] text-white shadow-[0_8px_18px_rgba(14,42,123,0.35)]"
                          : "bg-white text-[#0E2A7B] shadow-[0_4px_12px_rgba(0,0,0,0.12)]"
                      }`}
                    >
                      {label} {count}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="종류별로 보기">
                {["", ...CATEGORIES.map((item) => item.id)].map((id) => (
                  <button
                    key={id || "all"}
                    type="button"
                    aria-pressed={category === id}
                    onClick={() => filter(setCategory)(id)}
                    className={`min-h-[44px] rounded-full px-4 text-base font-semibold transition ${
                      category === id ? "bg-[#4C2E91] text-white" : "bg-[#EBEAF3] text-[#4C2E91] hover:bg-[#dddbea]"
                    }`}
                  >
                    {id || "전체"}
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={waitingOnly}
                  onClick={() => filter(setWaitingOnly)(!waitingOnly)}
                  className={`min-h-[44px] rounded-full px-4 text-base font-semibold transition ${
                    waitingOnly ? "bg-[#8a4300] text-white" : "bg-[#fdeedd] text-[#8a4300] hover:bg-[#fbe0c2]"
                  }`}
                >
                  답변 대기만
                </button>
              </div>

              <div className={`${card} mt-5 overflow-hidden`}>
                {loading && <p className="px-5 py-16 text-center text-base text-gray-600">문의를 불러오는 중...</p>}
                {!loading && loadError && (
                  <div className="px-5 py-16 text-center">
                    <p className="text-lg font-bold text-black">{loadError}</p>
                    <button type="button" onClick={load} className={`${secondary} mt-5`}>다시 불러오기</button>
                  </div>
                )}
                {!loading && !loadError && rows.length === 0 && (
                  <div className="px-5 py-16 text-center">
                    <p className="text-lg font-bold text-black">
                      {category || waitingOnly ? "조건에 맞는 문의가 없습니다." : tab === "mine" ? "아직 남긴 문의가 없습니다." : "등록된 문의가 없습니다."}
                    </p>
                    {!category && !waitingOnly && (
                      <button type="button" onClick={() => go("write")} className={`${primary} mt-5`}>첫 문의 남기기</button>
                    )}
                  </div>
                )}
                <ul className="divide-y divide-[#ecebf4]">
                  {rows.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => open(item)}
                        className="flex w-full flex-col gap-2.5 px-5 py-5 text-left transition hover:bg-[#f4f4fa] md:flex-row md:items-center md:gap-5 md:px-8"
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-3">
                          <Badge category={item.category} />
                          <span className={`min-w-0 truncate text-lg font-bold ${item.canRead ? "text-black" : "font-medium text-gray-600"}`}>{item.title}</span>
                          {item.secret && <Lock />}
                        </span>
                        <span className="flex items-center gap-4 text-base text-gray-600">
                          <span className="max-w-[7rem] truncate">{item.name}</span>
                          <span className="tabular-nums">{formatDate(item.createdAt)}</span>
                          <span className="ml-auto md:ml-0"><Status answered={item.answered} /></span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {pages > 1 && (
                <nav className="mt-6 flex flex-wrap justify-center gap-2" aria-label="페이지">
                  {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-current={n === current ? "page" : undefined}
                      onClick={() => setPage(n)}
                      className={`h-11 min-w-[2.75rem] rounded-xl px-2 text-base font-bold ${n === current ? "bg-[#0E2A7B] text-white" : "bg-white text-[#0E2A7B] shadow-[0_4px_12px_rgba(0,0,0,0.12)]"}`}
                    >
                      {n}
                    </button>
                  ))}
                </nav>
              )}
            </>
          )}
        </div>
      </div>

      <div
        role="status"
        className={`pointer-events-none fixed inset-x-4 top-32 z-50 mx-auto w-fit max-w-[90vw] rounded-xl bg-black/85 px-5 py-3 text-center text-base font-semibold text-white transition duration-300 md:top-24 ${
          notice ? "translate-y-0 opacity-100" : "-translate-y-3 opacity-0"
        }`}
      >
        {notice}
      </div>
    </section>
  );
}
