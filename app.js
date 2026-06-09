const STORAGE_KEY = "rir-tracker-v1";
const DEFAULT_EXERCISES = ["卧推", "深蹲", "硬拉", "肩推", "引体向上", "杠铃划船", "腿举", "哑铃卧推"];

const state = {
  workouts: [],
  activeView: "todayView",
  timer: {
    total: 0,
    remaining: 0,
    interval: null,
  },
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const today = () => new Date().toISOString().slice(0, 10);
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const num = (value) => Number.parseFloat(value) || 0;
const oneRm = (weight, reps) => weight > 0 && reps > 0 ? weight * (1 + reps / 30) : 0;
const formatKg = (value) => `${round(value)}kg`;
const round = (value, digits = 1) => Number(value || 0).toFixed(digits).replace(/\.0$/, "");

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    state.workouts = raw ? JSON.parse(raw).workouts || [] : [];
  } catch {
    state.workouts = [];
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ workouts: state.workouts }));
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove("show"), 2200);
}

function setPageTitle() {
  const titles = {
    todayView: "今天训练",
    historyView: "历史记录",
    exercisesView: "动作分析",
    settingsView: "设置",
  };
  $("#pageTitle").textContent = titles[state.activeView];
}

function switchView(viewId) {
  state.activeView = viewId;
  $$(".view").forEach((view) => view.classList.toggle("active", view.id === viewId));
  $$(".nav-button").forEach((button) => button.classList.toggle("active", button.dataset.view === viewId));
  setPageTitle();
  render();
}

function createExerciseCard(name = "") {
  const fragment = $("#exerciseTemplate").content.cloneNode(true);
  const card = $(".exercise-card", fragment);
  $(".exercise-name", card).value = name;
  $(".remove-exercise", card).addEventListener("click", () => {
    card.remove();
    if (!$("#exerciseList").children.length) addExercise();
  });
  $(".add-set", card).addEventListener("click", () => addSet(card, {}, true));
  $(".copy-last-set", card).addEventListener("click", () => copyLastSet(card));
  addSet(card);
  return card;
}

function addExercise(name = "") {
  $("#exerciseList").append(createExerciseCard(name));
}

function createSetRow(values = {}) {
  const fragment = $("#setTemplate").content.cloneNode(true);
  const row = $(".set-row", fragment);
  $(".set-weight", row).value = values.weight ?? "";
  $(".set-reps", row).value = values.reps ?? "";
  $(".set-rir", row).value = values.rir ?? 2;
  $(".set-rest", row).value = values.restSeconds ?? 120;
  $(".remove-set", row).addEventListener("click", () => {
    const setBox = row.closest(".sets");
    row.remove();
    updateSetIndexes(setBox);
  });
  return row;
}

function addSet(card, values = {}, shouldStartTimer = false) {
  const sets = $(".sets", card);
  sets.append(createSetRow(values));
  updateSetIndexes(sets);
  if (shouldStartTimer) {
    const latest = $$(".set-row", sets).at(-1);
    startTimer(num($(".set-rest", latest).value) || 120);
  }
}

function copyLastSet(card) {
  const rows = $$(".set-row", card);
  const last = rows.at(-1);
  if (!last) {
    addSet(card);
    return;
  }
  addSet(card, {
    weight: $(".set-weight", last).value,
    reps: $(".set-reps", last).value,
    rir: $(".set-rir", last).value,
    restSeconds: $(".set-rest", last).value,
  });
  startTimer(num($(".set-rest", last).value) || 120);
}

function updateSetIndexes(sets) {
  $$(".set-row", sets).forEach((row, index) => {
    $(".set-index", row).textContent = index + 1;
  });
}

function startTimer(seconds) {
  state.timer.total = seconds;
  state.timer.remaining = seconds;
  window.clearInterval(state.timer.interval);
  updateTimerDisplay();
  state.timer.interval = window.setInterval(() => {
    state.timer.remaining = Math.max(0, state.timer.remaining - 1);
    updateTimerDisplay();
    if (state.timer.remaining === 0) {
      window.clearInterval(state.timer.interval);
      showToast("休息时间到了");
    }
  }, 1000);
}

function stopTimer() {
  window.clearInterval(state.timer.interval);
  state.timer.remaining = 0;
  updateTimerDisplay();
}

function updateTimerDisplay() {
  const minutes = Math.floor(state.timer.remaining / 60).toString().padStart(2, "0");
  const seconds = Math.floor(state.timer.remaining % 60).toString().padStart(2, "0");
  $("#timerDisplay").textContent = `${minutes}:${seconds}`;
}

function collectWorkout() {
  const exercises = $$(".exercise-card").map((card, exerciseIndex) => {
    const name = $(".exercise-name", card).value.trim();
    const sets = $$(".set-row", card).map((row, setIndex) => ({
      id: uid(),
      order: setIndex + 1,
      weight: num($(".set-weight", row).value),
      reps: Math.round(num($(".set-reps", row).value)),
      rir: Math.round(num($(".set-rir", row).value)),
      restSeconds: Math.round(num($(".set-rest", row).value)),
    })).filter((set) => set.weight > 0 && set.reps > 0);

    return {
      id: uid(),
      name,
      order: exerciseIndex + 1,
      sets,
    };
  }).filter((exercise) => exercise.name && exercise.sets.length);

  return {
    id: uid(),
    date: $("#workoutDate").value || today(),
    name: $("#workoutName").value.trim() || "未命名训练",
    exercises,
    createdAt: new Date().toISOString(),
  };
}

function saveWorkout(event) {
  event.preventDefault();
  const workout = collectWorkout();
  if (!workout.exercises.length) {
    showToast("至少记录一个动作和一组有效数据");
    return;
  }
  state.workouts.unshift(workout);
  state.workouts.sort((a, b) => `${b.date}${b.createdAt}`.localeCompare(`${a.date}${a.createdAt}`));
  saveData();
  resetWorkoutForm();
  render();
  showToast("训练已保存");
}

function resetWorkoutForm() {
  $("#workoutName").value = "";
  $("#workoutDate").value = today();
  $("#exerciseList").innerHTML = "";
  addExercise();
}

function getAllSets() {
  return state.workouts.flatMap((workout) =>
    workout.exercises.flatMap((exercise) =>
      exercise.sets.map((set) => ({
        ...set,
        workoutId: workout.id,
        workoutName: workout.name,
        date: workout.date,
        exerciseName: exercise.name,
        volume: set.weight * set.reps,
        e1rm: oneRm(set.weight, set.reps),
      }))
    )
  );
}

function summarizeWorkout(workout) {
  const sets = workout.exercises.flatMap((exercise) => exercise.sets);
  const volume = sets.reduce((sum, set) => sum + set.weight * set.reps, 0);
  const effectiveSets = sets.filter((set) => set.rir <= 3).length;
  const maxE1rm = Math.max(0, ...sets.map((set) => oneRm(set.weight, set.reps)));
  const avgRir = sets.length ? sets.reduce((sum, set) => sum + set.rir, 0) / sets.length : 0;
  return { sets: sets.length, volume, effectiveSets, maxE1rm, avgRir };
}

function renderDashboard() {
  const now = new Date();
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - 6);
  const recent = state.workouts.filter((workout) => new Date(workout.date) >= weekStart);
  const allSets = getAllSets();
  const weekVolume = recent.reduce((sum, workout) => sum + summarizeWorkout(workout).volume, 0);
  const effectiveSets = recent.reduce((sum, workout) => sum + summarizeWorkout(workout).effectiveSets, 0);
  const best = allSets.sort((a, b) => b.e1rm - a.e1rm)[0];
  const fatigue = getFatigueLabel(recent);

  const cards = [
    ["本周训练", `${recent.length} 次`, "最近 7 天"],
    ["本周容量", formatKg(weekVolume), "重量 × 次数"],
    ["有效组", `${effectiveSets} 组`, "RIR 0-3"],
    ["当前状态", fatigue.label, fatigue.note],
    ["最高估算 1RM", best ? formatKg(best.e1rm) : "--", best ? best.exerciseName : "保存训练后显示"],
    ["记录总量", `${state.workouts.length} 次`, `${allSets.length} 组训练数据`],
  ];

  $("#dashboardCards").innerHTML = cards.map(([label, value, note]) => `
    <article class="metric-card">
      <p class="metric-label">${label}</p>
      <p class="metric-value">${value}</p>
      <p class="metric-note">${note}</p>
    </article>
  `).join("");
}

function getFatigueLabel(workouts) {
  const sets = workouts.flatMap((workout) => workout.exercises.flatMap((exercise) => exercise.sets));
  if (!sets.length) return { label: "待记录", note: "先完成一次训练" };
  const lowRirRate = sets.filter((set) => set.rir <= 1).length / sets.length;
  const avgRest = sets.reduce((sum, set) => sum + set.restSeconds, 0) / sets.length;
  if (lowRirRate > 0.45 && avgRest > 150) return { label: "偏疲劳", note: "低 RIR 较多且休息较长" };
  if (lowRirRate > 0.32) return { label: "强度高", note: "注意下次表现变化" };
  return { label: "稳定", note: "强度分布较均衡" };
}

function renderHistory() {
  const list = $("#historyList");
  if (!state.workouts.length) {
    list.innerHTML = `<div class="panel empty-state">还没有训练记录。先在“今天”保存一次训练。</div>`;
    return;
  }

  list.innerHTML = state.workouts.map((workout) => {
    const summary = summarizeWorkout(workout);
    return `
      <article class="history-card">
        <div class="history-head">
          <div>
            <h2>${escapeHtml(workout.name)}</h2>
            <p class="muted">${workout.date} · ${summary.sets} 组 · 有效组 ${summary.effectiveSets}</p>
          </div>
          <span class="badge">${formatKg(summary.volume)}</span>
        </div>
        ${workout.exercises.map((exercise) => `
          <div class="exercise-mini">
            <h3>${escapeHtml(exercise.name)}</h3>
            <p class="muted">${exercise.sets.map((set) => `${round(set.weight)}kg × ${set.reps} @RIR${set.rir}`).join(" / ")}</p>
          </div>
        `).join("")}
      </article>
    `;
  }).join("");
}

function renderExerciseOptions() {
  const names = [...new Set([...DEFAULT_EXERCISES, ...getAllSets().map((set) => set.exerciseName)])].filter(Boolean);
  $("#exerciseNames").innerHTML = names.map((name) => `<option value="${escapeHtml(name)}"></option>`).join("");

  const selected = $("#exerciseSelect").value;
  $("#exerciseSelect").innerHTML = names.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join("");
  if (names.includes(selected)) $("#exerciseSelect").value = selected;
}

function renderExerciseAnalysis() {
  const selected = $("#exerciseSelect").value;
  const sets = getAllSets().filter((set) => set.exerciseName === selected)
    .sort((a, b) => a.date.localeCompare(b.date));
  const bestE1rm = Math.max(0, ...sets.map((set) => set.e1rm));
  const volume = sets.reduce((sum, set) => sum + set.volume, 0);
  const effective = sets.filter((set) => set.rir <= 3).length;
  const avgRest = sets.length ? sets.reduce((sum, set) => sum + set.restSeconds, 0) / sets.length : 0;
  const avgRir = sets.length ? sets.reduce((sum, set) => sum + set.rir, 0) / sets.length : 0;

  const cards = [
    ["最佳估算 1RM", bestE1rm ? formatKg(bestE1rm) : "--", "基于重量和次数"],
    ["总容量", formatKg(volume), "该动作累计"],
    ["有效组", `${effective} 组`, "RIR 0-3"],
    ["平均 RIR", sets.length ? round(avgRir) : "--", "越低越接近力竭"],
    ["平均休息", sets.length ? `${Math.round(avgRest)} 秒` : "--", "组间休息"],
    ["记录组数", `${sets.length} 组`, selected || "选择动作"],
  ];

  $("#exerciseStats").innerHTML = cards.map(([label, value, note]) => `
    <article class="metric-card">
      <p class="metric-label">${label}</p>
      <p class="metric-value">${value}</p>
      <p class="metric-note">${note}</p>
    </article>
  `).join("");

  $("#chartHint").textContent = sets.length ? `${sets[0].date} 到 ${sets.at(-1).date}` : "暂无数据";
  drawTrend(sets);
  renderExerciseSetTable(sets);
}

function renderExerciseSetTable(sets) {
  const wrap = $("#exerciseSetTable");
  if (!sets.length) {
    wrap.innerHTML = `<div class="empty-state">这个动作还没有记录。</div>`;
    return;
  }
  wrap.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>日期</th>
          <th>重量</th>
          <th>次数</th>
          <th>RIR</th>
          <th>休息</th>
          <th>估算 1RM</th>
        </tr>
      </thead>
      <tbody>
        ${sets.slice().reverse().map((set) => `
          <tr>
            <td>${set.date}</td>
            <td>${round(set.weight)}kg</td>
            <td>${set.reps}</td>
            <td>${set.rir}</td>
            <td>${set.restSeconds}s</td>
            <td>${formatKg(set.e1rm)}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function drawTrend(sets) {
  const canvas = $("#trendCanvas");
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#fbfcfd";
  ctx.fillRect(0, 0, width, height);

  const pad = 48;
  const points = sets.map((set) => set.e1rm).filter(Boolean);
  if (points.length < 2) {
    ctx.fillStyle = "#6b7280";
    ctx.font = "26px system-ui";
    ctx.textAlign = "center";
    ctx.fillText("至少两组数据后显示趋势", width / 2, height / 2);
    return;
  }

  const min = Math.min(...points) * 0.96;
  const max = Math.max(...points) * 1.04;
  const xStep = (width - pad * 2) / (points.length - 1);
  const yOf = (value) => height - pad - ((value - min) / (max - min || 1)) * (height - pad * 2);

  ctx.strokeStyle = "#d9dee7";
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i += 1) {
    const y = pad + i * ((height - pad * 2) / 3);
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(width - pad, y);
    ctx.stroke();
  }

  ctx.strokeStyle = "#0f766e";
  ctx.lineWidth = 5;
  ctx.beginPath();
  points.forEach((value, index) => {
    const x = pad + index * xStep;
    const y = yOf(value);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  points.forEach((value, index) => {
    const x = pad + index * xStep;
    const y = yOf(value);
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  ctx.fillStyle = "#6b7280";
  ctx.font = "22px system-ui";
  ctx.textAlign = "left";
  ctx.fillText(`${round(min)}kg`, 12, height - pad);
  ctx.fillText(`${round(max)}kg`, 12, pad + 8);
}

function exportData() {
  const blob = new Blob([JSON.stringify({ workouts: state.workouts }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `rir-tracker-${today()}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
  showToast("已导出 JSON 备份");
}

function seedData() {
  const sample = [
    {
      id: uid(),
      date: offsetDate(-10),
      name: "Push",
      createdAt: new Date().toISOString(),
      exercises: [
        { id: uid(), name: "卧推", order: 1, sets: makeSets([[70, 8, 3, 150], [70, 8, 2, 150], [70, 7, 2, 180]]) },
        { id: uid(), name: "肩推", order: 2, sets: makeSets([[35, 8, 2, 120], [35, 7, 2, 120]]) },
      ],
    },
    {
      id: uid(),
      date: offsetDate(-5),
      name: "Push",
      createdAt: new Date().toISOString(),
      exercises: [
        { id: uid(), name: "卧推", order: 1, sets: makeSets([[72.5, 8, 2, 160], [72.5, 7, 1, 180], [70, 8, 1, 180]]) },
        { id: uid(), name: "肩推", order: 2, sets: makeSets([[37.5, 7, 2, 120], [37.5, 6, 2, 150]]) },
      ],
    },
    {
      id: uid(),
      date: offsetDate(-1),
      name: "Lower",
      createdAt: new Date().toISOString(),
      exercises: [
        { id: uid(), name: "深蹲", order: 1, sets: makeSets([[100, 6, 3, 180], [100, 6, 2, 180], [100, 5, 1, 210]]) },
        { id: uid(), name: "腿举", order: 2, sets: makeSets([[160, 10, 2, 150], [160, 9, 2, 150]]) },
      ],
    },
  ];
  state.workouts = [...sample, ...state.workouts].sort((a, b) => b.date.localeCompare(a.date));
  saveData();
  render();
  showToast("示例数据已加入");
}

function makeSets(rows) {
  return rows.map(([weight, reps, rir, restSeconds], index) => ({
    id: uid(),
    order: index + 1,
    weight,
    reps,
    rir,
    restSeconds,
  }));
}

function offsetDate(offset) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date.toISOString().slice(0, 10);
}

function clearData() {
  if (!window.confirm("确认清空当前浏览器里的所有训练数据？")) return;
  state.workouts = [];
  saveData();
  render();
  showToast("数据已清空");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function render() {
  renderDashboard();
  renderHistory();
  renderExerciseOptions();
  renderExerciseAnalysis();
}

function bindEvents() {
  $$(".nav-button").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
  });
  $("#addExerciseButton").addEventListener("click", () => addExercise());
  $("#workoutForm").addEventListener("submit", saveWorkout);
  $("#exerciseSelect").addEventListener("change", renderExerciseAnalysis);
  $("#exportButton").addEventListener("click", exportData);
  $("#seedButton").addEventListener("click", seedData);
  $("#clearButton").addEventListener("click", clearData);
  $$(".timer-preset").forEach((button) => {
    button.addEventListener("click", () => startTimer(Number(button.dataset.seconds)));
  });
  $("#stopTimerButton").addEventListener("click", stopTimer);
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

function init() {
  loadData();
  bindEvents();
  resetWorkoutForm();
  render();
  registerServiceWorker();
}

init();
