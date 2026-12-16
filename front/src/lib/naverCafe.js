/** 네이버 카페(카페가기) URL — .env에 REACT_APP_NAVER_CAFE_URL 로 설정 */
const DEFAULT_NAVER_CAFE_URL = "https://cafe.naver.com/hanyangsangsa";

export const getNaverCafeUrl = () => {
  const raw = process.env.REACT_APP_NAVER_CAFE_URL || DEFAULT_NAVER_CAFE_URL;
  return String(raw).trim().replace(/^http:\/\//i, "https://");
};