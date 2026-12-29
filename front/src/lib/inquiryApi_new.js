/** 문의 게시판 API. 권한 확인과 비밀글 처리는 서버(inquiry-api)가 합니다. */
const BASE = `${process.env.REACT_APP_INQUIRY_API_URL || ""}/api/inquiries`;

const authorization = () => {
  const kakao = sessionStorage.getItem("loginType") === "kakao";
  const token = sessionStorage.getItem(kakao ? "accessToken" : "idToken");
  return token ? `${kakao ? "Kakao" : "Bearer"} ${token}` : "";
};

const request = async (path = "", method = "GET", body) => {
  let response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers: { Authorization: authorization(), ...(body && { "Content-Type": "application/json" }) },
      body: body && JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new Error("서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || "처리하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  return data;
};

export const getInquiries = async () => (await request()).inquiries;
export const createInquiry = async (form) => (await request("", "POST", form)).inquiry;
export const updateInquiry = async (id, form) => (await request(`/${id}`, "PUT", form)).inquiry;
export const deleteInquiry = (id) => request(`/${id}`, "DELETE");
/** 관리자는 답변, 작성자는 추가 질문 */
export const addInquiryMessage = async (id, text) => (await request(`/${id}/messages`, "POST", { text })).inquiry;
