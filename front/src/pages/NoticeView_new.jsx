import { useEffect, useState } from "react";
import HelpBanner from "../components/HelpBanner_new";
import { NOTICES } from "../lib/notices_new";
import "./NoticeView_new.css";

/** 카페 게시판과 같은 구성: 맨 위에 고정 공지, 그 아래에 전체 글 */
const GROUPS = [
  NOTICES.filter((item) => item.pinned).map((item) => ({ key: `pin-${item.id}`, item, tag: "공지" })),
  NOTICES.map((item) => ({ key: `post-${item.id}`, item, tag: item.tag })),
];

const ROW_TYPES = { ">": "cards", "~": "table", "=": "result", "-": "list" };

/** 본문 글을 소제목 단위로 묶음. 표기법은 notices_new.js 참고 */
const parseBody = (text) => {
  const sections = [{ heading: "", blocks: [] }];
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .forEach((line) => {
      const { blocks } = sections[sections.length - 1];
      const last = blocks[blocks.length - 1];
      const type = line[1] === " " && ROW_TYPES[line[0]];
      if (line.startsWith("## ")) sections.push({ heading: line.slice(3), blocks: [] });
      else if (line.startsWith("! ")) sections.push({ note: line.slice(2), blocks: [] });
      else if (line.startsWith("출처: ")) sections.push({ source: line, blocks: [] });
      else if (type) {
        const row = line.slice(2).split("|").map((part) => part.trim());
        if (last?.type === type) last.rows.push(row);
        else blocks.push({ type, rows: [row] });
      } else blocks.push({ type: "text", text: line });
    });
  return sections;
};

function Block({ block }) {
  if (block.type === "cards")
    return (
      <dl className="notice-cards">
        {block.rows.map(([name, value, detail]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd><b>{value}</b>{detail && <span>{detail}</span>}</dd>
          </div>
        ))}
      </dl>
    );
  if (block.type === "table")
    return (
      <dl className="notice-table">
        {block.rows.map(([name, value]) => (
          <div key={name + value}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    );
  if (block.type === "list")
    return <ul className="notice-list">{block.rows.map(([item]) => <li key={item}>{item}</li>)}</ul>;
  if (block.type === "result")
    return <p className="notice-result">{block.rows[0].map((part) => <b key={part}>{part}</b>)}</p>;
  return <p>{block.text}</p>;
}

function NoticeBody({ text }) {
  return parseBody(text).map((section, i) => {
    if (section.note) return <p key={i} className="notice-caution">{section.note}</p>;
    if (section.source) return <p key={i} className="notice-source">{section.source}</p>;
    return (
      <section key={i} className={section.heading ? "notice-section" : ""}>
        {section.heading && <h4>{section.heading}</h4>}
        {section.blocks.map((block, n) => <Block key={n} block={block} />)}
      </section>
    );
  });
}

const Tag = ({ children }) => <span className={`notice-tag ${{ 공지: "is-pinned", 안내: "is-guide" }[children] || ""}`}>{children}</span>;

const Arrow = () => (
  <svg className="notice-arrow" viewBox="0 0 32 32" aria-hidden="true">
    <path d="M6 16h19M17 8l8 8-8 8" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export default function NoticeView({ onNavigate }) {
  const [openId, setOpenId] = useState(() => Number(sessionStorage.getItem("noticeId")) || null); // 시세 화면에서 고른 글
  const index = NOTICES.findIndex((item) => item.id === openId);
  const notice = NOTICES[index];

  useEffect(() => {
    sessionStorage.removeItem("noticeId");
  }, []);

  const open = (id) => {
    setOpenId(id);
    window.scrollTo({ top: 0 });
  };

  return (
    <section className="notice w-full pb-8 md:px-4 md:pb-10">
      <div className="mx-auto w-full max-w-[1080px] pt-4 md:pt-6">
        <h2 className="text-center text-2xl font-extrabold tracking-tight text-[#0E2A7B] md:text-3xl">공지사항</h2>

        {!notice && (
          <>
            <div className="notice-panel mt-7 md:mt-10">
              <div className="notice-cols" aria-hidden="true">
                <span>구분</span><span>제목</span><span>작성자</span><span>작성일</span>
              </div>
              {GROUPS.map((rows, g) => (
                <ul key={g} className={g === 0 ? "is-pinned" : ""}>
                  {rows.map(({ key, item, tag }, i) => (
                    <li key={key} style={{ "--order": i + g * GROUPS[0].length }}>
                      <button type="button" onClick={() => open(item.id)} className="notice-row">
                        <Tag>{tag}</Tag>
                        <span className="notice-title">{item.title}<Arrow /></span>
                        <span className="notice-meta">한양상사</span>
                        <span className="notice-meta">{item.date}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </>
        )}

        {notice && (
          <>
            <article key={notice.id} className="notice-panel notice-article mt-7 md:mt-10">
              <header>
                <Tag>{notice.pinned ? "공지" : notice.tag}</Tag>
                <h3>{notice.title}</h3>
                <p>한양상사 · {notice.date}</p>
              </header>
              <div className="notice-content">
                <NoticeBody text={notice.body} />
                <a href={notice.source} target="_blank" rel="noopener noreferrer" className="notice-cafe">네이버 카페 공지 보기</a>
              </div>
              <nav aria-label="다른 공지">
                {[["이전 글", NOTICES[index + 1]], ["다음 글", NOTICES[index - 1]]].map(([label, item]) =>
                  item ? (
                    <button key={label} type="button" onClick={() => open(item.id)}>
                      <b>{label}</b>
                      <span>{item.title}</span>
                    </button>
                  ) : null
                )}
              </nav>
            </article>
            <div className="mt-6 text-center">
              <button type="button" onClick={() => open(null)} className="notice-back">목록으로</button>
            </div>
          </>
        )}

        <HelpBanner onNavigate={onNavigate} />
      </div>
    </section>
  );
}
