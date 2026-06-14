import { createServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "public");
const dataDir = path.join(__dirname, "data");
const statePath = path.join(dataDir, "state.json");
const port = Number(process.env.PORT || 3030);

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

const noCacheHeaders = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  "Pragma": "no-cache",
  "Expires": "0",
  "Surrogate-Control": "no-store"
};

const initialState = {
  festival: {
    name: "Festival Running Order",
    location: "Your next festival",
    updatedAt: new Date().toISOString()
  },
  users: {},
  likes: {},
  schedule: [
    {
      id: "friday",
      label: "Friday",
      date: "2026-07-03",
      acts: [
        { id: "fr-1700-nova", time: "17:00", stage: "Main Stage", artist: "Nova Static", genre: "Indie Rock", notes: "Big opening guitars." },
        { id: "fr-1815-sol", time: "18:15", stage: "Forest Stage", artist: "Sol & The Satellites", genre: "Soul", notes: "Warm sunset slot." },
        { id: "fr-1945-kaito", time: "19:45", stage: "Tent", artist: "DJ Kaito", genre: "House", notes: "Dance tent starter." },
        { id: "fr-2115-marrow", time: "21:15", stage: "Main Stage", artist: "The Marrow Lines", genre: "Post Punk", notes: "Sharp live set." },
        { id: "fr-2315-lumen", time: "23:15", stage: "Lake Stage", artist: "Lumen Tide", genre: "Electronica", notes: "Late-night lights." }
      ]
    },
    {
      id: "saturday",
      label: "Saturday",
      date: "2026-07-04",
      acts: [
        { id: "sa-1430-echo", time: "14:30", stage: "Forest Stage", artist: "Echo Orchard", genre: "Folk", notes: "Easy afternoon set." },
        { id: "sa-1600-velvet", time: "16:00", stage: "Main Stage", artist: "Velvet Weather", genre: "Pop", notes: "Crowd sing-alongs." },
        { id: "sa-1745-cobalt", time: "17:45", stage: "Tent", artist: "Cobalt Room", genre: "Techno", notes: "Harder, faster." },
        { id: "sa-2015-arc", time: "20:15", stage: "Main Stage", artist: "Arc Parade", genre: "Alternative", notes: "Prime-time favorite." },
        { id: "sa-2230-mira", time: "22:30", stage: "Lake Stage", artist: "Mira Vale", genre: "Dream Pop", notes: "Atmospheric closer." }
      ]
    },
    {
      id: "sunday",
      label: "Sunday",
      date: "2026-07-05",
      acts: [
        { id: "su-1300-brass", time: "13:00", stage: "Main Stage", artist: "Brass Junction", genre: "Funk", notes: "Wake-up brass." },
        { id: "su-1500-pollen", time: "15:00", stage: "Forest Stage", artist: "Pollen Club", genre: "Psych Pop", notes: "Sunny weirdness." },
        { id: "su-1700-hex", time: "17:00", stage: "Tent", artist: "Hex Mode", genre: "Electro", notes: "Bass-heavy set." },
        { id: "su-1900-alma", time: "19:00", stage: "Main Stage", artist: "Alma North", genre: "Singer-songwriter", notes: "Quiet-to-huge finale." },
        { id: "su-2100-aurora", time: "21:00", stage: "Lake Stage", artist: "Aurora Field", genre: "Ambient", notes: "Soft landing." }
      ]
    }
  ]
};

const templatePath = path.join(dataDir, "state.json.template");

async function ensureState() {
  await mkdir(dataDir, { recursive: true });
  const templateExists = existsSync(templatePath);

  if (!existsSync(statePath)) {
    if (templateExists) {
      const templateData = await readFile(templatePath, "utf8");
      await writeFile(statePath, templateData);
    } else {
      await writeFile(statePath, `${JSON.stringify(initialState, null, 2)}\n`);
    }
    return;
  }

  // If statePath already exists, merge the schedule and festival info from template if different
  if (templateExists) {
    try {
      const dbData = await readFile(statePath, "utf8");
      const templateData = await readFile(templatePath, "utf8");
      
      const dbState = JSON.parse(dbData);
      const templateState = JSON.parse(templateData);
      
      const dbScheduleStr = JSON.stringify(dbState.schedule);
      const templateScheduleStr = JSON.stringify(templateState.schedule);
      const dbFestivalStr = JSON.stringify(dbState.festival);
      const templateFestivalStr = JSON.stringify(templateState.festival);
      
      if (dbScheduleStr !== templateScheduleStr || dbFestivalStr !== templateFestivalStr) {
        dbState.schedule = templateState.schedule;
        dbState.festival = templateState.festival;
        
        // Clean up orphaned likes for acts that no longer exist in the new schedule
        const validActIds = new Set(templateState.schedule.flatMap(day => day.acts.map(act => act.id)));
        dbState.likes = dbState.likes || {};
        for (const actId of Object.keys(dbState.likes)) {
          if (!validActIds.has(actId)) {
            delete dbState.likes[actId];
          }
        }
        
        await writeFile(statePath, `${JSON.stringify(dbState, null, 2)}\n`);
        console.log("Database schedule and festival successfully updated from template.");
      }
    } catch (error) {
      console.error("Error merging database from template on startup:", error);
    }
  }
}

async function readState() {
  await ensureState();
  return JSON.parse(await readFile(statePath, "utf8"));
}

async function saveState(state) {
  state.festival.updatedAt = new Date().toISOString();
  await writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`);
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    ...noCacheHeaders
  });
  res.end(JSON.stringify(payload));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Request body too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
  });
}

function cleanName(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 40);
}

function findAct(state, actId) {
  return state.schedule.flatMap((day) => day.acts).some((act) => act.id === actId);
}

function publicState(state) {
  return {
    festival: state.festival,
    users: state.users,
    likes: state.likes,
    schedule: state.schedule
  };
}

async function handleApi(req, res) {
  try {
    if (req.method === "GET" && req.url === "/api/state") {
      return sendJson(res, 200, publicState(await readState()));
    }

    if (req.method === "POST" && req.url === "/api/user") {
      const body = await parseBody(req);
      const name = cleanName(body.name);
      if (!name) return sendJson(res, 400, { error: "Name is required." });

      const state = await readState();
      const id = cleanName(body.id) || crypto.randomUUID();
      state.users[id] = { id, name, color: body.color || userColor(id) };
      await saveState(state);
      return sendJson(res, 200, { user: state.users[id], state: publicState(state) });
    }

    if (req.method === "POST" && req.url === "/api/like") {
      const body = await parseBody(req);
      const userId = cleanName(body.userId);
      const actId = cleanName(body.actId);
      const liked = Boolean(body.liked);
      const state = await readState();

      if (!state.users[userId]) return sendJson(res, 404, { error: "Unknown user." });
      if (!findAct(state, actId)) return sendJson(res, 404, { error: "Unknown act." });

      state.likes[actId] ||= [];
      state.likes[actId] = state.likes[actId].filter((id) => id !== userId);
      if (liked) state.likes[actId].push(userId);
      await saveState(state);
      return sendJson(res, 200, { state: publicState(state) });
    }

    if (req.method === "POST" && req.url === "/api/schedule") {
      const body = await parseBody(req);
      if (!Array.isArray(body.schedule)) {
        return sendJson(res, 400, { error: "Schedule must be an array of days." });
      }

      const state = await readState();
      state.schedule = body.schedule;
      if (body.festival) {
        state.festival = { ...state.festival, ...body.festival };
      }
      await saveState(state);
      return sendJson(res, 200, { state: publicState(state) });
    }

    sendJson(res, 404, { error: "Not found." });
  } catch (error) {
    sendJson(res, 500, { error: error.message || "Server error." });
  }
}

async function serveStatic(req, res) {
  const requestedPath = decodeURIComponent(new URL(req.url, `http://${req.headers.host}`).pathname);
  const normalized = requestedPath === "/" ? "/index.html" : requestedPath;
  const filePath = path.normalize(path.join(publicDir, normalized));

  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  try {
    const data = await readFile(filePath);
    const extension = path.extname(filePath);
    res.writeHead(200, {
      "content-type": contentTypes[extension] || "application/octet-stream",
      ...noCacheHeaders
    });
    res.end(data);
  } catch {
    const data = await readFile(path.join(publicDir, "index.html"));
    res.writeHead(200, {
      "content-type": contentTypes[".html"],
      ...noCacheHeaders
    });
    res.end(data);
  }
}

function userColor(seed) {
  const palette = ["#e85d75", "#2f80ed", "#19a974", "#b7791f", "#8b5cf6", "#0f766e", "#dc2626"];
  const sum = [...seed].reduce((total, char) => total + char.charCodeAt(0), 0);
  return palette[sum % palette.length];
}

await ensureState();

createServer((req, res) => {
  if (req.url?.startsWith("/api/")) {
    handleApi(req, res);
    return;
  }
  serveStatic(req, res);
}).listen(port, () => {
  console.log(`Running order app available at http://localhost:${port}`);
});
