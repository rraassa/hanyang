import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./NoticeView_new.css";
import "./PriceView_new.css";

const API_URL =
  process.env.REACT_APP_PRICE_API_URL ||
  "https://5ee7cm3sytpokhfy2bupy3sgui0xvqbn.lambda-url.ap-northeast-2.on.aws/";

const CHECKS = [
  ["차량 포함 여부", "면허와 차량의 거래 범위, 차량 상태에 따른 금액을 확인해 주세요."],
  ["전체 준비 예산", "차량비·보험료·이전 및 등록 관련 비용 등 포함·별도 항목을 구분해 상담받으세요."],
  ["거래 일정과 준비사항", "희망 시기와 현재 준비 상황을 알려주시면 관련 절차와 서류 안내를 받으실 수 있습니다."],
];

/** 공지사항 글 번호 (notices_new.js) */
const GUIDES = [
  [3, "양수 자격 안내"],
  [4, "매매 절차 안내"],
  [5, "필수 준비서류"],
  [6, "양수 비용 안내"],
];

const formatDate = (date) => `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일`;

/** "1억1000만원 (양수자기준)" → 금액 "1억 1,000만 원", 기준 "양수자 기준". 다른 형식은 입력한 그대로 표시 */
const splitPrice = (text) => {
  const [, main, note] = text.match(/^([^(]*)(?:\(([^)]*)\))?/);
  const parts = main.replace(/[\s,]/g, "").match(/^(\d+)억(?:(\d+)만)?원?$/);
  const amount = parts
    ? `${parts[1]}억 ${parts[2] ? `${Number(parts[2]).toLocaleString("ko-KR")}만 ` : ""}원`
    : main.trim();
  return { amount, basis: (note || "양수자 기준").replace(/(\S)기준$/, "$1 기준") };
};

const parseJwtPayload = (token) => {
  if (!token) return null;

  try {
    const base64Url = token.split(".")[1];
    if (!base64Url) return null;
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const json = decodeURIComponent(
      atob(base64)
        .split("")
        .map((char) => `%${`00${char.charCodeAt(0).toString(16)}`.slice(-2)}`)
        .join("")
    );
    return JSON.parse(json);
  } catch (error) {
    return null;
  }
};

const checkIsAdminUser = () => {
  const loginType = sessionStorage.getItem("loginType");
  if (loginType && loginType !== "cognito") return false;

  if (sessionStorage.getItem("isAdmin") === "true") return true;

  const payload = parseJwtPayload(sessionStorage.getItem("idToken"));
  const groups = payload?.["cognito:groups"];
  if (!Array.isArray(groups)) return false;

  return groups.some((groupName) => String(groupName).toLowerCase().includes("admin"));
};

export default function PriceView({ onNavigate }) {
  const navigate = useNavigate();
  const hasAlertedLoginRef = useRef(false);
  const [priceText, setPriceText] = useState("");
  const [draftPriceText, setDraftPriceText] = useState(priceText);
  const [isEditingPrice, setIsEditingPrice] = useState(false);
  const [loading, setLoading] = useState(true);
  const isAdmin = useMemo(() => checkIsAdminUser(), []);
  const isLoggedIn = sessionStorage.getItem("isLoggedIn") === "true";

  const requestPriceApi = async (method = "GET", body) => {
    const response = await fetch(API_URL, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(text || `${response.status} ${response.statusText}`);
    }

    return response.json();
  };

  // 가격 조회
  useEffect(() => {
    if (!isLoggedIn) {
      if (!hasAlertedLoginRef.current) {
        hasAlertedLoginRef.current = true;
        alert("개인택시 시세는 로그인 후 확인할 수 있습니다.");
      }
      navigate("/login", { replace: true });
      return;
    }

    requestPriceApi("GET")
      .then((data) => {
        setPriceText(data.currentPrice || data?.data?.currentPrice || "");
        setLoading(false);
      })
      .catch((err) => {
        console.error("가격 조회 실패:", err);
        setLoading(false);
      });
  }, [isLoggedIn, navigate]);

  const handleToggleEdit = async () => {
    if (!isEditingPrice) {
      setDraftPriceText(priceText);
      setIsEditingPrice(true);
      return;
    }

    const nextPrice = draftPriceText.trim();
    if (!nextPrice) {
      alert("시세 금액을 입력해 주세요.");
      return;
    }

    setLoading(true);
    try {
      const result = await requestPriceApi("POST", {
          price: nextPrice,
          updatedBy: sessionStorage.getItem("displayName") || "admin"
      });
      setPriceText(result.currentPrice || result?.data?.currentPrice || nextPrice);
      setIsEditingPrice(false);
      alert("가격이 업데이트되었습니다.");
    } catch (error) {
      console.error("가격 업데이트 실패:", error);
      alert(`가격 업데이트에 실패했습니다.\n${error.message || ""}`);
    } finally {
      setLoading(false);
    }
  };

  if (!isLoggedIn) return null;

  const { amount, basis } = splitPrice(priceText);
  const dateText = formatDate(new Date()); // 항상 오늘 날짜
  const openNotice = (id) => {
    sessionStorage.setItem("noticeId", String(id));
    onNavigate("notice");
  };

  return (
    <section className="notice w-full pb-8 md:px-4 md:pb-10">
      <div className="mx-auto w-full max-w-[1080px] pt-4 md:pt-6">
        <div className="relative">
          <h2 className="text-center text-2xl font-extrabold tracking-tight text-[#0E2A7B] md:text-3xl">개인택시 시세</h2>
          {isAdmin && !loading && (
            <button
              type="button"
              onClick={handleToggleEdit}
              className="absolute right-0 top-1/2 min-h-[44px] -translate-y-1/2 text-base font-bold text-[#0E2A7B] underline underline-offset-4"
            >
              {isEditingPrice ? "완료" : "수정하기"}
            </button>
          )}
        </div>

        {loading ? (
          <p className="py-20 text-center text-lg text-gray-600">가격 정보를 불러오는 중...</p>
        ) : (
          <>
            <div className="price-hero mt-7 md:mt-10">
              <p className="price-from">한양상사가 전하는 개인택시 시세</p>
              {amount && <p className="price-date">{dateText} 기준</p>}
              {isAdmin && isEditingPrice ? (
                <p className="price-now">
                  <input
                    type="text"
                    value={draftPriceText}
                    onChange={(e) => setDraftPriceText(e.target.value)}
                    aria-label="시세 금액 입력"
                  />
                </p>
              ) : amount ? (
                <p className="price-now">{amount}</p>
              ) : (
                <p className="price-now is-missing">시세를 불러오지 못했습니다. 010-3736-8082로 문의해 주세요.</p>
              )}
              {amount && <p className="price-basis">{basis}</p>}
              <p className="price-tip">시세 확인 후, 나에게 맞는 거래 조건을 함께 살펴보세요.</p>
            </div>

            <div className="notice-panel price-body">
              {amount && (
                <section className="notice-section">
                  <h3>01. 오늘의 시세 한눈에</h3>
                  <p>안녕하세요, 한양상사입니다. 개인택시 양수를 준비하시는 분들을 위해 기준일의 시세를 안내드립니다.</p>
                  <dl className="notice-table">
                    <div><dt>기준일</dt><dd>{dateText}</dd></div>
                    <div><dt>안내 시세</dt><dd>{amount}</dd></div>
                    <div><dt>금액 기준</dt><dd>{basis}</dd></div>
                  </dl>
                  <p className="notice-caution">
                    안내 금액은 기준일의 시세이며, 실제 거래 조건과 상담 시점에 따라 달라질 수 있습니다. 계약 전 최신 금액과 포함 항목을 확인해 주세요.
                  </p>
                </section>
              )}
              <section className="notice-section">
                <h3>02. 금액과 함께 확인하세요</h3>
                <dl className="price-checks">
                  {CHECKS.map(([name, text]) => (
                    <div key={name}><dt>{name}</dt><dd>{text}</dd></div>
                  ))}
                </dl>
              </section>
              <section className="notice-section">
                <h3>03. 처음 준비하신다면</h3>
                <div className="price-links">
                  {GUIDES.map(([id, label]) => (
                    <button key={id} type="button" onClick={() => openNotice(id)}>
                      {label}
                      <svg viewBox="0 0 32 32" aria-hidden="true">
                        <path d="M6 16h19M17 8l8 8-8 8" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
