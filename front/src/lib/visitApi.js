const visitUrl = () => `${process.env.REACT_APP_VISIT_API_URL || ""}/api/visits`;

/** 페이지를 연 접속 1회를 서버에 남깁니다. */
export const recordVisit = () =>
  fetch(visitUrl(), { method: "POST", keepalive: true }).catch(() => {});

/** 관리자 토큰으로 오늘 접속 IP와 횟수를 가져옵니다. */
export const getTodayVisits = async () => {
  const token = sessionStorage.getItem("idToken") || "";
  const response = await fetch(visitUrl(), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "IP 기록을 불러오지 못했습니다.");
  }
  return data;
};
