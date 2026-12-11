"use strict";

const STORAGE_KEY = "daily-habits-v1";
const appMessage = document.querySelector("#app-message");
const emptyState = document.querySelector("#empty-state");
const tracker = document.querySelector("#tracker");
const habitTabs = document.querySelector("#habit-tabs");
const habitPanel = document.querySelector("#habit-panel");
const habitForm = document.querySelector("#habit-form");
const todayDate = document.querySelector("#today-date");

let data = loadData();
let activeHabitId = data.habits[0]?.id ?? null;
let calendarMonth = startOfMonth(new Date());
let selectedDate = dateKey(new Date());

todayDate.textContent = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric",
}).format(new Date());

function loadData() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return { version: 1, habits: [] };
    const parsed = JSON.parse(stored);
    if (parsed?.version !== 1 || !Array.isArray(parsed.habits)) {
      throw new Error("The saved data format is not recognized.");
    }

    return {
      version: 1,
      habits: parsed.habits
        .filter((habit) =>
          habit &&
          typeof habit.id === "string" &&
          typeof habit.name === "string" &&
          Number.isInteger(habit.target) &&
          habit.target > 0 &&
          habit.logs &&
          typeof habit.logs === "object" &&
          !Array.isArray(habit.logs),
        )
        .map((habit) => ({
          id: habit.id,
          name: habit.name,
          target: habit.target,
          logs: Object.fromEntries(
            Object.entries(habit.logs).filter(
              ([key, value]) => isValidDateKey(key) && Number.isInteger(value) && value >= 0,
            ),
          ),
        })),
    };
  } catch (error) {
    showMessage(`Saved habits could not be loaded: ${error.message} Your existing browser data has not been changed.`);
    return { version: 1, habits: [] };
  }
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    appMessage.hidden = true;
    return true;
  } catch (error) {
    showMessage(`Your change could not be saved in this browser: ${error.message}`);
    return false;
  }
}

function showMessage(message) {
  appMessage.textContent = message;
  appMessage.hidden = false;
}

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateFromKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

function isValidDateKey(key) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  return dateKey(dateFromKey(key)) === key;
}

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1, 12);
}

function shiftDate(date, days) {
  const shifted = new Date(date);
  shifted.setDate(shifted.getDate() + days);
  return shifted;
}

function formatDate(date, options) {
  return new Intl.DateTimeFormat(undefined, options).format(date);
}

function activeHabit() {
  return data.habits.find((habit) => habit.id === activeHabitId) ?? null;
}

function completedCount(habit, key) {
  return habit.logs[key] ?? 0;
}

function currentStreak(habit) {
  let cursor = dateFromKey(dateKey(new Date()));
  if (completedCount(habit, dateKey(cursor)) < habit.target) cursor = shiftDate(cursor, -1);

  let count = 0;
  while (completedCount(habit, dateKey(cursor)) >= habit.target) {
    count += 1;
    cursor = shiftDate(cursor, -1);
  }
  return count;
}

function bestStreak(habit) {
  const successfulDays = Object.keys(habit.logs)
    .filter((key) => completedCount(habit, key) >= habit.target)
    .sort();
  let best = 0;
  let run = 0;
  let previous = null;

  for (const key of successfulDays) {
    const day = dateFromKey(key);
    run = previous && dateKey(shiftDate(previous, 1)) === key ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  return best;
}

function render() {
  const hasHabits = data.habits.length > 0;
  emptyState.hidden = hasHabits;
  tracker.hidden = !hasHabits || !habitForm.hidden;

  if (!hasHabits) {
    habitTabs.replaceChildren();
    habitPanel.replaceChildren();
    return;
  }

  if (!activeHabit()) activeHabitId = data.habits[0].id;
  renderTabs();
  renderHabitPanel();
}

function renderTabs() {
  habitTabs.replaceChildren();

  for (const habit of data.habits) {
    const tab = document.createElement("button");
    tab.className = "habit-tab";
    tab.type = "button";
    tab.id = `habit-tab-${habit.id}`;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", "habit-panel");
    tab.setAttribute("aria-selected", String(habit.id === activeHabitId));
    tab.tabIndex = habit.id === activeHabitId ? 0 : -1;
    tab.textContent = habit.name;
    tab.addEventListener("click", () => {
      activeHabitId = habit.id;
      selectedDate = dateKey(new Date());
      calendarMonth = startOfMonth(new Date());
      render();
    });
    tab.addEventListener("keydown", handleTabKeydown);
    habitTabs.append(tab);
  }
}

function handleTabKeydown(event) {
  const tabs = [...habitTabs.querySelectorAll('[role="tab"]')];
  const current = tabs.indexOf(event.currentTarget);
  let next = current;

  if (event.key === "ArrowRight") next = (current + 1) % tabs.length;
  else if (event.key === "ArrowLeft") next = (current - 1 + tabs.length) % tabs.length;
  else if (event.key === "Home") next = 0;
  else if (event.key === "End") next = tabs.length - 1;
  else return;

  event.preventDefault();
  tabs[next].click();
  tabs[next].focus();
}

function renderHabitPanel() {
  const habit = activeHabit();
  const todayKey = dateKey(new Date());
  const count = completedCount(habit, todayKey);
  const progress = Math.min(100, Math.round((count / habit.target) * 100));
  const selectedCount = completedCount(habit, selectedDate);
  const selectedDay = dateFromKey(selectedDate);
  const isSelectedFuture = selectedDate > todayKey;
  const selectedStatus = isSelectedFuture
    ? "is in the future"
    : selectedCount >= habit.target
      ? "met the target"
      : "did not meet the target";

  habitPanel.setAttribute("aria-labelledby", `habit-tab-${habit.id}`);
  habitPanel.innerHTML = `
    <div class="habit-heading">
      <div>
        <h2>${escapeHtml(habit.name)}</h2>
        <p class="target-label">Daily target: ${habit.target.toLocaleString()}</p>
      </div>
      <button class="text-button" type="button" data-remove-habit>Remove habit</button>
    </div>
    <div class="overview-grid">
      <section class="card today-card" aria-label="Today's progress">
        <p class="card-kicker">TODAY'S PROGRESS</p>
        <div class="progress-summary">
          <div class="progress-ring" style="--progress: ${progress}%">
            <div class="progress-ring-inner">${progress}%</div>
          </div>
          <div>
            <div class="progress-count">${count.toLocaleString()} <span>/ ${habit.target.toLocaleString()}</span></div>
            <p class="progress-caption">${count >= habit.target ? "Target reached. Nice work." : "Keep going at your own pace."}</p>
          </div>
        </div>
        <div class="today-entry">
          <div class="stepper" aria-label="Adjust today's total">
            <button class="step-button" type="button" data-step="-1" aria-label="Decrease today's total">−</button>
            <button class="step-button" type="button" data-step="1" aria-label="Increase today's total">＋</button>
          </div>
          <input id="today-total" type="number" min="0" max="999999" step="1" inputmode="numeric" value="${count}" aria-label="Today's total">
          <button class="button button-primary" type="button" data-save-total>Save</button>
        </div>
      </section>
      <section class="card streak-card" aria-label="Streaks">
        <div>
          <p class="streak-label">CURRENT STREAK</p>
          <p class="streak-current">${currentStreak(habit)}</p>
          <span class="streak-unit">${currentStreak(habit) === 1 ? "day in a row" : "days in a row"}</span>
        </div>
        <div>
          <div class="streak-divider"></div>
          <div class="streak-row"><span>Personal best</span><strong class="streak-best">${bestStreak(habit)} days</strong></div>
        </div>
      </section>
    </div>
    <section class="card calendar-card" aria-labelledby="calendar-title">
      <div class="calendar-heading">
        <h2 id="calendar-title">Your history</h2>
        <div class="calendar-controls">
          <button class="calendar-arrow" type="button" data-month="-1" aria-label="Previous month">‹</button>
          <span class="calendar-month">${formatDate(calendarMonth, { month: "long", year: "numeric" })}</span>
          <button class="calendar-arrow" type="button" data-month="1" aria-label="Next month">›</button>
        </div>
      </div>
      <div class="calendar-grid" role="grid" aria-label="${formatDate(calendarMonth, { month: "long", year: "numeric" })}">
        ${renderCalendar(habit)}
      </div>
      <div class="calendar-legend" aria-label="Calendar key">
        <span class="legend-item"><i class="legend-swatch"></i>Target met</span>
        <span class="legend-item"><i class="legend-swatch missed"></i>Target missed</span>
        <span class="legend-item"><i class="legend-swatch today"></i>Today</span>
      </div>
      <div class="day-detail" aria-live="polite">
        <span><strong>${formatDate(selectedDay, { weekday: "long", month: "short", day: "numeric" })}</strong> · ${selectedStatus}</span>
        <span>${selectedCount.toLocaleString()} / ${habit.target.toLocaleString()}</span>
      </div>
    </section>
  `;

  habitPanel.querySelector("[data-remove-habit]").addEventListener("click", removeActiveHabit);
  habitPanel.querySelector("[data-save-total]").addEventListener("click", saveTodayTotal);
  habitPanel.querySelector("#today-total").addEventListener("keydown", (event) => {
    if (event.key === "Enter") saveTodayTotal();
  });
  habitPanel.querySelectorAll("[data-step]").forEach((button) => {
    button.addEventListener("click", () => {
      const current = completedCount(habit, todayKey);
      setCount(habit, todayKey, Math.max(0, current + Number(button.dataset.step)));
    });
  });
  habitPanel.querySelectorAll("[data-month]").forEach((button) => {
    button.addEventListener("click", () => {
      calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + Number(button.dataset.month), 1, 12);
      renderHabitPanel();
    });
  });
  habitPanel.querySelectorAll("[data-date]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedDate = button.dataset.date;
      renderHabitPanel();
    });
  });
}

function renderCalendar(habit) {
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayKey = dateKey(new Date());
  const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  let html = weekdayNames.map((day) => `<span class="weekday" role="columnheader">${day}</span>`).join("");
  html += Array.from({ length: firstWeekday }, () => '<span class="calendar-blank" role="gridcell" aria-hidden="true"></span>').join("");

  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = dateKey(new Date(year, month, day, 12));
    const count = completedCount(habit, key);
    const isFuture = key > todayKey;
    const isMet = !isFuture && count >= habit.target;
    const statusClass = isMet ? "is-met" : isFuture ? "is-future" : key === todayKey ? "is-today" : "is-missed";
    const selectedClass = key === selectedDate ? "is-selected" : "";
    const title = `${formatDate(dateFromKey(key), { month: "long", day: "numeric", year: "numeric" })}: ${count} of ${habit.target}`;
    html += `<button class="calendar-day ${statusClass} ${selectedClass}" type="button" role="gridcell" data-date="${key}" aria-label="${title}${isMet ? ", target met" : isFuture ? "" : ", target missed"}" ${isFuture ? "disabled" : ""}><span>${day}</span><span class="day-count">${count ? count.toLocaleString() : "&nbsp;"}</span></button>`;
  }
  return html;
}

function saveTodayTotal() {
  const input = habitPanel.querySelector("#today-total");
  const value = Number(input.value);
  if (!Number.isInteger(value) || value < 0 || value > 999999) {
    showMessage("Enter a whole number from 0 to 999,999.");
    input.focus();
    return;
  }
  setCount(activeHabit(), dateKey(new Date()), value);
}

function setCount(habit, key, value) {
  const previous = habit.logs[key];
  if (value === 0) delete habit.logs[key];
  else habit.logs[key] = value;
  if (saveData()) {
    render();
  } else if (previous === undefined) {
    delete habit.logs[key];
  } else {
    habit.logs[key] = previous;
  }
}

function removeActiveHabit() {
  const habit = activeHabit();
  if (!window.confirm(`Remove "${habit.name}" and all of its history? This cannot be undone.`)) return;
  const previousHabits = data.habits;
  const previousActiveId = activeHabitId;
  data.habits = data.habits.filter((item) => item.id !== habit.id);
  activeHabitId = data.habits[0]?.id ?? null;
  if (saveData()) {
    render();
  } else {
    data.habits = previousHabits;
    activeHabitId = previousActiveId;
  }
}

function openForm() {
  emptyState.hidden = true;
  tracker.hidden = true;
  habitForm.hidden = false;
  document.querySelector("#habit-name").focus();
}

function closeForm() {
  habitForm.reset();
  habitForm.hidden = true;
  tracker.hidden = data.habits.length === 0;
  emptyState.hidden = data.habits.length !== 0;
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

document.querySelectorAll("[data-open-form]").forEach((button) => button.addEventListener("click", openForm));
document.querySelector("#close-form").addEventListener("click", closeForm);
document.querySelector("#cancel-form").addEventListener("click", closeForm);

habitForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = document.querySelector("#habit-name").value.trim();
  const target = Number(document.querySelector("#habit-target").value);
  if (!name || !Number.isInteger(target) || target < 1 || target > 99999) {
    showMessage("Add a habit name and a whole-number target from 1 to 99,999.");
    return;
  }

  const habit = {
    id: globalThis.crypto?.randomUUID?.() ?? `habit-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name,
    target,
    logs: {},
  };
  data.habits.push(habit);
  activeHabitId = habit.id;
  calendarMonth = startOfMonth(new Date());
  selectedDate = dateKey(new Date());

  if (saveData()) {
    habitForm.reset();
    habitForm.hidden = true;
    tracker.hidden = false;
    emptyState.hidden = true;
    render();
  } else {
    data.habits.pop();
    activeHabitId = data.habits[0]?.id ?? null;
  }
});

window.addEventListener("storage", (event) => {
  if (event.key !== STORAGE_KEY) return;
  data = loadData();
  activeHabitId = data.habits[0]?.id ?? null;
  render();
});

render();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      showMessage(`Offline support could not be enabled: ${error.message}`);
    });
  });
}
