/**
 * 오늘(한국 시간) 접속 IP와 횟수만 저장합니다.
 * 날짜가 바뀌면 이전 기록은 지우고 그날 집계만 남깁니다.
 */
const http = require("http");
const fs = require("fs");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 8787);
const DATA_FILE = process.env.VISITS_FILE || "/data/visits.json";
const REGION = process.env.AWS_REGION || "ap-northeast-2";
const POOL_ID = process.env.COGNITO_USER_POOL_ID || "ap-northeast-2_3KZ5195Hb";
const ISSUER = `https://cognito-idp.${REGION}.amazonaws.com/${POOL_ID}`;

let jwksCache = { at: 0, keys: [] };
let writeChain = Promise.resolve();

const seoulDate = (date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

const emptyStore = (date) => ({ date, counts: {} });

const readStore = () => {
  const today = seoulDate();
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    if (!parsed || parsed.date !== today || typeof parsed.counts !== "object" || parsed.counts === null) {
      return emptyStore(today);
    }
    return { date: today, counts: parsed.counts };
  } catch {
    return emptyStore(today);
  }
};

const persist = (store) => {
  const today = seoulDate();
  const next = store.date === today ? store : emptyStore(today);
  fs.mkdirSync(require("path").dirname(DATA_FILE), { recursive: true });
  const tmp = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(next));
  fs.renameSync(tmp, DATA_FILE);
  return next;
};

const withStore = (mutator) => {
  writeChain = writeChain.then(() => {
    const store = readStore();
    const next = mutator(store) || store;
    return persist(next);
  });
  return writeChain;
};

const isPrivateIp = (ip) => {
  const value = String(ip || "").replace(/^::ffff:/, "").trim();
  if (!value) return true;
  if (value === "::1" || value === "127.0.0.1") return true;
  if (value.startsWith("10.") || value.startsWith("192.168.")) return true;
  const match = value.match(/^172\.(\d+)\./);
  if (match) {
    const second = Number(match[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
};

const clientIp = (req) => {
  const forwarded = String(req.headers["x-forwarded-for"] || "")
    .split(",")
    .map((part) => part.trim().replace(/^::ffff:/, ""))
    .filter(Boolean);
  const realIp = String(req.headers["x-real-ip"] || "")
    .trim()
    .replace(/^::ffff:/, "");
  const remote = String(req.socket.remoteAddress || "")
    .trim()
    .replace(/^::ffff:/, "");
  const chain = [...forwarded, realIp, remote].filter(Boolean);
  for (let i = chain.length - 1; i >= 0; i -= 1) {
    if (!isPrivateIp(chain[i])) return chain[i];
  }
  return chain[chain.length - 1] || "unknown";
};

const sendJson = (res, status, body) => {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  });
  res.end(payload);
};

const fetchJson = (url) =>
  new Promise((resolve, reject) => {
    httpsGet(url, (raw) => {
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(error);
      }
    }, reject);
  });

function httpsGet(url, onData, onError) {
  const lib = url.startsWith("https:") ? require("https") : require("http");
  lib
    .get(url, (response) => {
      let raw = "";
      response.on("data", (chunk) => {
        raw += chunk;
      });
      response.on("end", () => onData(raw));
    })
    .on("error", onError);
}

const getJwks = async () => {
  if (Date.now() - jwksCache.at < 60 * 60 * 1000 && jwksCache.keys.length) {
    return jwksCache.keys;
  }
  const data = await fetchJson(`${ISSUER}/.well-known/jwks.json`);
  jwksCache = { at: Date.now(), keys: data.keys || [] };
  return jwksCache.keys;
};

const decodePart = (part) =>
  JSON.parse(Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));

const verifyAdmin = async (headerValue) => {
  const token = String(headerValue || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    const error = new Error("로그인이 필요합니다.");
    error.status = 401;
    throw error;
  }
  const [encodedHeader, encodedPayload, encodedSignature] = token.split(".");
  if (!encodedHeader || !encodedPayload || !encodedSignature) {
    const error = new Error("토큰 형식이 올바르지 않습니다.");
    error.status = 401;
    throw error;
  }
  const header = decodePart(encodedHeader);
  const payload = decodePart(encodedPayload);
  if (payload.iss !== ISSUER || payload.token_use !== "id") {
    const error = new Error("관리자 토큰이 아닙니다.");
    error.status = 403;
    throw error;
  }
  if (!payload.exp || payload.exp * 1000 < Date.now()) {
    const error = new Error("로그인이 만료되었습니다.");
    error.status = 401;
    throw error;
  }
  const keys = await getJwks();
  const jwk = keys.find((key) => key.kid === header.kid);
  if (!jwk) {
    const error = new Error("토큰 서명을 확인할 수 없습니다.");
    error.status = 401;
    throw error;
  }
  const verified = crypto.verify(
    "RSA-SHA256",
    Buffer.from(`${encodedHeader}.${encodedPayload}`),
    crypto.createPublicKey({ key: jwk, format: "jwk" }),
    Buffer.from(encodedSignature.replace(/-/g, "+").replace(/_/g, "/"), "base64")
  );
  if (!verified) {
    const error = new Error("토큰 서명이 올바르지 않습니다.");
    error.status = 401;
    throw error;
  }
  const groups = payload["cognito:groups"] || [];
  const isAdmin = Array.isArray(groups) && groups.some((group) => String(group).toLowerCase() === "admin");
  if (!isAdmin) {
    const error = new Error("관리자만 볼 수 있습니다.");
    error.status = 403;
    throw error;
  }
  return payload;
};

const toView = (store) => {
  const visitors = Object.entries(store.counts)
    .map(([ip, count]) => ({ ip, count: Number(count) || 0 }))
    .sort((a, b) => b.count - a.count || a.ip.localeCompare(b.ip));
  const total = visitors.reduce((sum, item) => sum + item.count, 0);
  return { date: store.date, total, unique: visitors.length, visitors };
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  if (req.method === "OPTIONS" && url.pathname === "/api/visits") {
    sendJson(res, 204, {});
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/visits") {
    const ip = clientIp(req);
    const store = await withStore((current) => {
      current.counts[ip] = (Number(current.counts[ip]) || 0) + 1;
      return current;
    });
    sendJson(res, 200, { ok: true, date: store.date });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/visits") {
    try {
      await verifyAdmin(req.headers.authorization);
      const store = await withStore((current) => current);
      sendJson(res, 200, toView(store));
    } catch (error) {
      sendJson(res, error.status || 500, { error: error.message || "조회에 실패했습니다." });
    }
    return;
  }

  sendJson(res, 404, { error: "Not found" });
});

if (require.main === module) {
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`visit-logger listening on ${PORT}`);
  });
}

module.exports = { seoulDate, isPrivateIp, readStore, persist, DATA_FILE };
