/**
 * 문의 게시판 서버. 글은 INQUIRIES_FILE(JSON) 하나에 저장합니다.
 * 로그인 토큰은 서버에서 직접 확인하고, 비밀글·연락처는 권한이 없으면 응답에 넣지 않습니다.
 */
const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 8788);
const DATA_FILE = process.env.INQUIRIES_FILE || "/data/inquiries.json";
const REGION = process.env.AWS_REGION || "ap-northeast-2";
const POOL_ID = process.env.COGNITO_USER_POOL_ID || "ap-northeast-2_3KZ5195Hb";
const CLIENT_ID = process.env.COGNITO_CLIENT_ID || "1hvpamheshqu2mrsstb95oftto";
const ISSUER = process.env.COGNITO_ISSUER || `https://cognito-idp.${REGION}.amazonaws.com/${POOL_ID}`;
const KAKAO_API = process.env.KAKAO_API || "https://kapi.kakao.com";
const KAKAO_APP_ID = process.env.KAKAO_APP_ID || ""; // 넣으면 우리 카카오 앱의 토큰만 허용

const CATEGORIES = ["양도", "양수", "시세", "기타"];
const MAX_BODY = 32 * 1024;
const MAX_MESSAGES = 100;
const WRITES_PER_10_MIN = 20;

const fail = (status, message) => Object.assign(new Error(message), { status });

/* ---------- 저장 ---------- */

/** 파일이 없을 때만 빈 목록. 읽기에 실패하면 멈춰서 기존 글을 덮어쓰지 않음 */
const readAll = () => {
  let raw;
  try {
    raw = fs.readFileSync(DATA_FILE, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  const items = JSON.parse(raw);
  if (!Array.isArray(items)) throw new Error("문의 저장 파일 형식이 올바르지 않습니다.");
  return items;
};

const writeAll = (items) => {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  const tmp = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(items));
  fs.renameSync(tmp, DATA_FILE);
};

/* ---------- 로그인 확인 ---------- */

const getJson = (url, headers = {}) =>
  new Promise((resolve, reject) => {
    const request = (url.startsWith("https:") ? https : http).get(url, { headers, timeout: 8000 }, (response) => {
      let raw = "";
      response.on("data", (chunk) => {
        raw += chunk;
      });
      response.on("end", () => {
        try {
          resolve({ status: response.statusCode, data: JSON.parse(raw) });
        } catch (error) {
          reject(error);
        }
      });
    });
    request.on("timeout", () => request.destroy(new Error("timeout")));
    request.on("error", reject);
  });

let jwksCache = { at: 0, keys: [] };
const findKey = async (kid) => {
  const find = () => jwksCache.keys.find((key) => key.kid === kid);
  const age = Date.now() - jwksCache.at;
  if (age > 60 * 60 * 1000 || (!find() && age > 60 * 1000)) {
    const { data } = await getJson(`${ISSUER}/.well-known/jwks.json`);
    jwksCache = { at: Date.now(), keys: data.keys || [] };
  }
  return find();
};

const verifyCognito = async (token) => {
  const [head, body, signature] = token.split(".");
  let header;
  let payload;
  try {
    header = JSON.parse(Buffer.from(head, "base64url").toString("utf8"));
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    throw fail(401, "로그인 정보가 올바르지 않습니다. 다시 로그인해 주세요.");
  }
  if (header.alg !== "RS256" || payload.iss !== ISSUER || payload.aud !== CLIENT_ID || payload.token_use !== "id" || !payload.sub) {
    throw fail(401, "로그인 정보가 올바르지 않습니다. 다시 로그인해 주세요.");
  }
  if (!payload.exp || payload.exp * 1000 < Date.now()) throw fail(401, "로그인이 만료되었습니다. 다시 로그인해 주세요.");
  const jwk = await findKey(header.kid);
  const valid =
    jwk &&
    crypto.verify(
      "RSA-SHA256",
      Buffer.from(`${head}.${body}`),
      crypto.createPublicKey({ key: jwk, format: "jwk" }),
      Buffer.from(signature || "", "base64url")
    );
  if (!valid) throw fail(401, "로그인 정보가 올바르지 않습니다. 다시 로그인해 주세요.");
  const groups = payload["cognito:groups"];
  return {
    id: payload.sub,
    admin: Array.isArray(groups) && groups.some((group) => String(group).toLowerCase() === "admin"),
  };
};

const kakaoCache = new Map();
const verifyKakao = async (token) => {
  const key = crypto.createHash("sha256").update(token).digest("hex");
  const cached = kakaoCache.get(key);
  if (cached && cached.until > Date.now()) return cached.user;
  const { status, data } = await getJson(`${KAKAO_API}/v1/user/access_token_info`, { Authorization: `Bearer ${token}` });
  if (status !== 200 || !data.id || (KAKAO_APP_ID && String(data.app_id) !== KAKAO_APP_ID)) {
    throw fail(401, "로그인이 만료되었습니다. 다시 로그인해 주세요.");
  }
  const user = { id: `kakao_${data.id}`, admin: false };
  if (kakaoCache.size > 1000) kakaoCache.clear();
  kakaoCache.set(key, { user, until: Date.now() + 5 * 60 * 1000 });
  return user;
};

const authenticate = async (value) => {
  const [scheme, token] = String(value || "").trim().split(/\s+/);
  if (!token || !/^[\x21-\x7e]+$/.test(token)) throw fail(401, "로그인이 필요합니다. 다시 로그인해 주세요.");
  if (scheme === "Bearer") return verifyCognito(token);
  if (scheme === "Kakao") return verifyKakao(token);
  throw fail(401, "로그인이 필요합니다. 다시 로그인해 주세요.");
};

/* ---------- 문의 ---------- */

const text = (value, max, message) => {
  const result = typeof value === "string" ? value.trim() : "";
  if (!result && message) throw fail(400, message);
  if (result.length > max) throw fail(400, `${max}자까지 쓸 수 있습니다.`);
  return result;
};

const parseForm = (body) => ({
  category: CATEGORIES.includes(body.category) ? body.category : "기타",
  title: text(body.title, 60, "제목을 입력해 주세요."),
  content: text(body.content, 2000, "문의 내용을 입력해 주세요."),
  name: text(body.name, 20, "이름을 입력해 주세요."),
  contact: text(body.contact, 20),
  secret: body.secret !== false,
});

/** 볼 권한이 없는 내용은 빼고 돌려줌 */
const present = (item, user) => {
  const mine = item.userId === user.id;
  const trusted = mine || user.admin;
  const canRead = !item.secret || trusted;
  const last = item.messages[item.messages.length - 1];
  const name = trusted ? item.name : `${[...item.name][0]}**`;
  return {
    id: item.id,
    category: item.category,
    secret: item.secret,
    createdAt: item.createdAt,
    editedAt: item.editedAt,
    name,
    answered: Boolean(last && last.admin),
    mine,
    canRead,
    canEdit: mine && item.messages.length === 0,
    canDelete: trusted,
    canReply: trusted,
    title: canRead ? item.title : "비밀글입니다",
    content: canRead ? item.content : "",
    contact: trusted ? item.contact : "",
    messages: canRead
      ? item.messages.map(({ id, admin, text: message, createdAt }) => ({ id, admin, text: message, createdAt }))
      : [],
  };
};

const recentWrites = new Map();
const limitWrites = (user) => {
  if (user.admin) return;
  const since = Date.now() - 10 * 60 * 1000;
  const times = (recentWrites.get(user.id) || []).filter((time) => time > since);
  if (times.length >= WRITES_PER_10_MIN) throw fail(429, "잠시 후 다시 시도해 주세요.");
  if (recentWrites.size > 5000) recentWrites.clear();
  recentWrites.set(user.id, [...times, Date.now()]);
};

/** 읽고 쓰는 과정이 모두 동기라서 요청끼리 글을 덮어쓰지 않음 */
const change = (id, user, updater) => {
  const items = readAll();
  const index = items.findIndex((item) => item.id === id);
  if (index < 0) throw fail(404, "삭제되었거나 없는 글입니다.");
  const next = updater(items[index]);
  if (next) items[index] = next;
  else items.splice(index, 1);
  writeAll(items);
  return next && present(next, user);
};

const handlers = {
  list: (user) => ({
    inquiries: readAll()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((item) => present(item, user)),
  }),
  create: (user, id, body) => {
    const item = { id: crypto.randomUUID(), userId: user.id, ...parseForm(body), createdAt: new Date().toISOString(), messages: [] };
    limitWrites(user);
    writeAll([...readAll(), item]);
    return { inquiry: present(item, user) };
  },
  update: (user, id, body) => {
    const form = parseForm(body);
    limitWrites(user);
    return {
      inquiry: change(id, user, (item) => {
        if (item.userId !== user.id) throw fail(403, "본인이 쓴 글만 수정할 수 있습니다.");
        if (item.messages.length) throw fail(409, "답변이 달린 글은 수정할 수 없습니다. 추가 질문을 남겨 주세요.");
        return { ...item, ...form, editedAt: new Date().toISOString() };
      }),
    };
  },
  remove: (user, id) => {
    change(id, user, (item) => {
      if (item.userId !== user.id && !user.admin) throw fail(403, "본인이 쓴 글만 삭제할 수 있습니다.");
      return null;
    });
    return { ok: true };
  },
  reply: (user, id, body) => {
    const message = text(body.text, 2000, "내용을 입력해 주세요.");
    limitWrites(user);
    return {
      inquiry: change(id, user, (item) => {
        if (item.userId !== user.id && !user.admin) throw fail(403, "작성자와 관리자만 글을 남길 수 있습니다.");
        if (item.messages.length >= MAX_MESSAGES) throw fail(409, "더 이상 글을 남길 수 없습니다. 새 문의를 작성해 주세요.");
        const entry = { id: crypto.randomUUID(), admin: user.admin, text: message, createdAt: new Date().toISOString() };
        return { ...item, messages: [...item.messages, entry] };
      }),
    };
  },
};

/* ---------- 요청 처리 ---------- */

const readBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size <= MAX_BODY) chunks.push(chunk);
    });
    req.on("end", () => {
      if (size > MAX_BODY) return reject(fail(413, "내용이 너무 깁니다."));
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
        return resolve(body && typeof body === "object" ? body : {});
      } catch {
        return reject(fail(400, "요청 형식이 올바르지 않습니다."));
      }
    });
    req.on("error", reject);
  });

const route = (method, pathname) => {
  const match = pathname.match(/^\/api\/inquiries(?:\/([\w-]+)(\/messages)?)?\/?$/);
  if (!match) return null;
  const [, id, messages] = match;
  if (!id) return { GET: ["list"], POST: ["create"] }[method];
  if (messages) return method === "POST" ? ["reply", id] : null;
  return { PUT: ["update", id], DELETE: ["remove", id] }[method];
};

const send = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
};

const server = http.createServer(async (req, res) => {
  try {
    const target = route(req.method, new URL(req.url || "/", "http://localhost").pathname);
    if (!target) throw fail(404, "Not found");
    const body = req.method === "GET" ? {} : await readBody(req);
    const user = await authenticate(req.headers.authorization);
    send(res, 200, handlers[target[0]](user, target[1], body));
  } catch (error) {
    if (!error.status) console.error(error);
    send(res, error.status || 500, { error: error.status ? error.message : "처리하지 못했습니다. 잠시 후 다시 시도해 주세요." });
  }
});

server.listen(PORT, "0.0.0.0", () => console.log(`inquiry-api listening on ${PORT}`));
