const state = {
  data: null,
  user: readUser(),
  selectedDay: null,
  filter: "all"
};

const elements = {
  festivalName: document.querySelector("#festivalName"),
  festivalLocation: document.querySelector("#festivalLocation"),
  userCard: document.querySelector("#userCard"),
  switchUserButton: document.querySelector("#switchUserButton"),
  gateOverlay: document.querySelector("#gateOverlay"),
  gateButtons: [...document.querySelectorAll(".gate-option-button")],
  crewList: document.querySelector("#crewList"),
  crewCount: document.querySelector("#crewCount"),
  dayTabs: document.querySelector("#dayTabs"),
  schedule: document.querySelector("#schedule"),
  filterButtons: [...document.querySelectorAll(".filter-button")],
  actTemplate: document.querySelector("#actTemplate")
};

const CREW_DETAILS = {
  Lulu: { id: "user-lulu", color: "#e85d75" },
  Maxou: { id: "user-maxou", color: "#2f80ed" },
  Pant1: { id: "user-pant1", color: "#19a974" },
  Toto: { id: "user-toto", color: "#b7791f" },
  Nono: { id: "user-nono", color: "#8b5cf6" }
};

init();

async function init() {
  wireEvents();
  await loadState();
  const validNames = Object.keys(CREW_DETAILS);
  if (state.user?.name && validNames.includes(state.user.name)) {
    elements.gateOverlay.classList.add("hidden");
    const details = CREW_DETAILS[state.user.name];
    await saveUser(state.user.name, details.id);
  } else {
    logout();
  }
}

function logout() {
  state.user = null;
  localStorage.removeItem("runningOrderUser");
  elements.gateOverlay.classList.remove("hidden");
  render();
}

function wireEvents() {
  // Gate buttons clicks
  elements.gateButtons.forEach((btn) => {
    btn.addEventListener("click", async () => {
      const name = btn.dataset.name;
      const details = CREW_DETAILS[name];
      if (details) {
        elements.gateOverlay.classList.add("hidden");
        await saveUser(name, details.id);
      }
    });
  });

  // Switch User button click
  elements.switchUserButton.addEventListener("click", () => {
    logout();
  });

  elements.filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      state.filter = button.dataset.filter;
      render();
    });
  });
}

async function loadState() {
  const response = await fetch("/api/state", { cache: "no-store" });
  state.data = await response.json();
  state.selectedDay ||= state.data.schedule[0]?.id;
  render();
}

async function saveUser(name, id) {
  const color = CREW_DETAILS[name]?.color;
  const response = await fetch("/api/user", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, id, color })
  });
  const payload = await response.json();
  if (!response.ok) return showError(payload.error);

  state.user = payload.user;
  state.data = payload.state;
  localStorage.setItem("runningOrderUser", JSON.stringify(state.user));
  render();
}

async function toggleLike(actId) {
  if (!state.user?.id) {
    logout();
    return;
  }

  const liked = !isLikedByCurrentUser(actId);
  const response = await fetch("/api/like", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ actId, liked, userId: state.user.id })
  });
  const payload = await response.json();
  if (!response.ok) return showError(payload.error);

  state.data = payload.state;
  render();
}

function render() {
  if (!state.data) return;

  elements.festivalName.textContent = state.data.festival.name;
  elements.festivalLocation.textContent = state.data.festival.location;
  renderProfileCard();
  renderCrew();
  renderTabs();
  renderFilters();
  renderSchedule();
}

function renderProfileCard() {
  elements.userCard.innerHTML = "";
  if (!state.user) return;

  const card = document.createElement("div");
  card.style.display = "flex";
  card.style.alignItems = "center";
  card.style.gap = "12px";

  const userAvatar = avatar(state.user);
  const userName = document.createElement("span");
  userName.className = "user-name";
  userName.textContent = state.user.name;

  card.append(userAvatar, userName);
  elements.userCard.append(card);
}

function renderCrew() {
  const users = Object.values(state.data.users);
  elements.crewCount.textContent = String(users.length);
  elements.crewList.innerHTML = "";

  if (!users.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No one has joined yet.";
    elements.crewList.append(empty);
    return;
  }

  users
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach((user) => {
      const row = document.createElement("div");
      row.className = "crew-member";
      row.append(avatar(user), document.createTextNode(user.name));
      elements.crewList.append(row);
    });
}

function renderTabs() {
  elements.dayTabs.innerHTML = "";

  state.data.schedule.forEach((day) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `day-tab${day.id === state.selectedDay ? " active" : ""}`;
    button.textContent = day.label;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(day.id === state.selectedDay));
    button.addEventListener("click", () => {
      state.selectedDay = day.id;
      render();
    });
    elements.dayTabs.append(button);
  });
}

function renderFilters() {
  elements.filterButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.filter === state.filter);
  });
}

const STAGES_LIST = ['Mainstage 1', 'Mainstage 2', 'Warzone', 'Valley', 'Temple', 'Altar'];

function getGridStartHour(acts) {
  if (!acts.length) return 10;
  let minHour = 24;
  acts.forEach(act => {
    if (!act.startTime) return;
    const h = parseInt(act.startTime.split(':')[0], 10);
    if (h >= 10 && h < minHour) minHour = h;
  });
  return Math.max(10, minHour - 1);
}

function getGridPosition(act, startHour) {
  const parseTimeToMin = (timeStr) => {
    if (!timeStr) return 0;
    const [hStr, mStr] = timeStr.split(':');
    let h = parseInt(hStr, 10);
    const m = parseInt(mStr, 10);
    if (h < startHour) h += 24;
    return h * 60 + m - startHour * 60;
  };

  const startMin = parseTimeToMin(act.startTime);
  const endMin = parseTimeToMin(act.endTime || act.startTime);
  
  const startRow = Math.floor(startMin / 5) + 2;
  const endRow = Math.max(startRow + 1, Math.floor(endMin / 5) + 2); // ensure at least 1 row span
  
  const colIndex = STAGES_LIST.indexOf(act.stage);
  const col = colIndex !== -1 ? colIndex + 2 : 2;
  
  return { startRow, endRow, col };
}

function renderSchedule() {
  const day = state.data.schedule.find((item) => item.id === state.selectedDay);
  elements.schedule.innerHTML = "";

  if (!day) {
    elements.schedule.append(emptyState("No day selected."));
    return;
  }

  // Set filter class on the body to allow easy CSS hiding/dimming
  document.body.className = `filter-${state.filter}`;

  const acts = day.acts;
  if (!acts.length) {
    elements.schedule.append(emptyState("No shows on this day."));
    return;
  }

  const isMatch = (act) => {
    const attending = state.data.likes[act.id] || [];
    if (state.filter === "mine") return Boolean(state.user?.id && attending.includes(state.user.id));
    if (state.filter === "crew") return attending.length > 0;
    return true;
  };

  const startHour = getGridStartHour(acts);

  // Render stage header columns
  STAGES_LIST.forEach((stageName, idx) => {
    const header = document.createElement("div");
    header.className = "stage-header";
    header.style.gridColumn = String(idx + 2);
    header.style.gridRow = "1";
    
    const label = document.createElement("span");
    label.textContent = stageName;
    header.append(label);
    
    elements.schedule.append(header);
  });

  // Render time labels on the left
  const endHour = 27; // 3:00 AM next day
  for (let h = startHour; h <= endHour; h++) {
    const displayHour = h >= 24 ? h - 24 : h;
    const timeStr = `${String(displayHour).padStart(2, '0')}:00`;
    
    const row = Math.floor(((h - startHour) * 60) / 5) + 2;
    
    const hourLine = document.createElement("div");
    hourLine.className = "grid-hour-line";
    hourLine.style.gridRow = String(row);
    hourLine.style.gridColumn = "1 / 8";
    
    const label = document.createElement("span");
    label.className = "hour-label";
    label.textContent = timeStr;
    hourLine.append(label);
    
    elements.schedule.append(hourLine);
  }

  // Render act cards
  acts.forEach((act) => {
    const actNode = renderAct(act);
    
    const pos = getGridPosition(act, startHour);
    actNode.style.gridRow = `${pos.startRow} / ${pos.endRow}`;
    actNode.style.gridColumn = String(pos.col);
    
    if (!isMatch(act)) {
      actNode.classList.add("not-filtered");
    }
    
    elements.schedule.append(actNode);
  });
}

function getUserDetails(userId, stateData) {
  if (stateData.users[userId]) {
    return stateData.users[userId];
  }
  const name = Object.keys(CREW_DETAILS).find(key => CREW_DETAILS[key].id === userId);
  if (name) {
    return {
      id: userId,
      name: name,
      color: CREW_DETAILS[name].color
    };
  }
  return null;
}

function renderAct(act) {
  const node = elements.actTemplate.content.firstElementChild.cloneNode(true);
  const attending = (state.data.likes[act.id] || [])
    .map((userId) => getUserDetails(userId, state.data))
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));

  const displayTime = act.startTime && act.endTime ? `${act.startTime} - ${act.endTime}` : act.time;
  node.querySelector(".act-time").textContent = displayTime;
  node.querySelector(".stage").textContent = act.stage;
  node.querySelector("h3").textContent = act.artist;



  const button = node.querySelector(".like-button");
  const liked = isLikedByCurrentUser(act.id);
  button.setAttribute("aria-pressed", String(liked));
  button.querySelector(".like-label").textContent = liked ? "Going" : "Attend";
  button.addEventListener("click", () => toggleLike(act.id));

  const attendees = node.querySelector(".attendees");
  if (!attending.length) {
    const empty = document.createElement("span");
    empty.className = "muted no-picks";
    empty.textContent = "No picks";
    attendees.append(empty);
  } else {
    attending.forEach((user) => {
      const pill = document.createElement("span");
      pill.className = "attendee-pill";
      const nameSpan = document.createElement("span");
      nameSpan.className = "attendee-name";
      nameSpan.textContent = user.name;
      pill.append(avatar(user), nameSpan);
      attendees.append(pill);
    });
  }

  return node;
}

function isLikedByCurrentUser(actId) {
  return Boolean(state.user?.id && state.data.likes[actId]?.includes(state.user.id));
}

function avatar(user) {
  const badge = document.createElement("span");
  badge.className = "avatar";
  badge.style.background = user.color;
  badge.textContent = initials(user.name);
  badge.title = user.name;
  return badge;
}

function initials(name) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function readUser() {
  try {
    return JSON.parse(localStorage.getItem("runningOrderUser"));
  } catch {
    return null;
  }
}

function formatDate(value) {
  if (!value) return "";
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric"
  }).format(new Date(`${value}T12:00:00`));
}

function emptyState(message) {
  const node = document.createElement("div");
  node.className = "empty-state";
  node.textContent = message;
  return node;
}

function showError(message) {
  elements.schedule.prepend(emptyState(message || "Something went wrong."));
}

function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = value;
  return div.innerHTML;
}
