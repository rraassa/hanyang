import "../pages/NoticeView_new.css";

/** 페이지 맨 아래 문의하기 칸. 색은 바깥의 .notice에서 가져옴 */
export default function HelpBanner({ onNavigate }) {
  return (
    <div className="notice-help">
      <img src="/img/phone_new.webp" alt="" />
      <p><b>더 궁금한 점이 있으신가요?</b><br />문의를 남기시면 친절히 답해드리겠습니다.</p>
      <button type="button" onClick={() => onNavigate("inquiry")}>문의하기</button>
    </div>
  );
}
