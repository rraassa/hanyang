import { useEffect, useState } from "react";
import { getTodayVisits } from "../lib/visitApi";

export default function VisitLogDialog({ onClose }) {
  const [log, setLog] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    setError("");
    getTodayVisits()
      .then(setLog)
      .catch((err) => setError(err.message || "IP 기록을 불러오지 못했습니다."))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 p-3 sm:items-center" onClick={onClose}>
      <div
        className="w-full max-w-[560px] overflow-hidden rounded-2xl bg-[#fafaf5] shadow-[0_16px_40px_rgba(14,42,123,0.22)]"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-labelledby="visit-log-title"
      >
        <div className="flex items-start justify-between gap-3 bg-[#0E2A7B] px-5 py-4 text-white">
          <div>
            <p id="visit-log-title" className="text-lg font-extrabold">
              오늘 접속 IP
            </p>
            <p className="mt-1 text-xs text-white/80">한국 시간 자정이 지나면 어제 기록은 지워집니다.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-2 text-xl leading-none text-white/90 hover:bg-white/10"
            aria-label="닫기"
          >
            ×
          </button>
        </div>

        <div className="px-5 py-4">
          {loading && <p className="py-10 text-center text-sm text-[#0E2A7B]">기록을 불러오는 중입니다.</p>}
          {!loading && error && (
            <div className="py-8 text-center">
              <p className="text-sm font-semibold text-red-600">{error}</p>
              <button type="button" onClick={load} className="mt-3 text-sm font-bold text-[#0E2A7B] underline">
                다시 시도
              </button>
            </div>
          )}
          {!loading && !error && log && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-white px-4 py-3 shadow-[0_4px_12px_rgba(0,0,0,0.06)]">
                  <p className="text-xs font-semibold text-gray-500">오늘 날짜</p>
                  <p className="mt-1 text-lg font-extrabold text-[#0E2A7B]">{log.date}</p>
                </div>
                <div className="rounded-xl bg-white px-4 py-3 shadow-[0_4px_12px_rgba(0,0,0,0.06)]">
                  <p className="text-xs font-semibold text-gray-500">접속 {log.total || 0}회</p>
                  <p className="mt-1 text-lg font-extrabold text-[#0E2A7B]">IP {log.unique || 0}개</p>
                </div>
              </div>

              <div className="mt-4 max-h-[320px] overflow-auto rounded-xl border border-[#E7E7E7] bg-white">
                {log.visitors?.length ? (
                  <table className="w-full text-left text-sm">
                    <thead className="sticky top-0 bg-[#EBEAF3] text-xs text-[#0E2A7B]">
                      <tr>
                        <th className="px-4 py-2 font-bold">IP</th>
                        <th className="px-4 py-2 text-right font-bold">횟수</th>
                      </tr>
                    </thead>
                    <tbody>
                      {log.visitors.map((item) => (
                        <tr key={item.ip} className="border-t border-[#F0F0F0]">
                          <td className="px-4 py-2.5 font-mono text-[13px] text-gray-800">{item.ip}</td>
                          <td className="px-4 py-2.5 text-right font-extrabold text-[#0E2A7B]">{item.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="px-4 py-10 text-center text-sm text-gray-500">오늘 기록된 접속이 없습니다.</p>
                )}
              </div>
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={load}
                  className="rounded-full bg-[#0E2A7B] px-4 py-2 text-sm font-bold text-white hover:bg-[#0a1f5c]"
                >
                  새로고침
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
