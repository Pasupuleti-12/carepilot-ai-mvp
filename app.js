const TODAY = new Date();
const MS_PER_DAY = 86400000;
const TASK_STORAGE_KEY = "carepilot-task-state-v1";
let analyzedPatients = [];
let taskState = [];
let activePriorityFilter = "Critical";
let activeTaskFilter = "";
let currentHealthScore = 0;

const $ = (id) => document.getElementById(id);

const doctors = ["Dr. Meera Iyer", "Dr. Arjun Rao", "Dr. Sara Khan", "Dr. Vivek Menon", "Dr. Neha Shah"];
const diagnoses = ["Diabetes", "Hypertension", "Cardiac Rehab", "Asthma", "Post-op Review", "Kidney Care", "Oncology Follow-up"];
const names = ["Rahul Sharma", "Ananya Gupta", "Priya Nair", "Vikram Singh", "Aisha Khan", "Karan Patel", "Meera Das", "Nikhil Rao", "Sonia Kapoor", "Farhan Ali"];

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function daysFromToday(offset) {
  const next = new Date(TODAY);
  next.setDate(TODAY.getDate() + offset);
  return formatDate(next);
}

function parseDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dayDiff(date) {
  if (!date) return 999;
  return Math.floor((TODAY - date) / MS_PER_DAY);
}

function escapeCsv(value) {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"' && quoted && next === '"') {
      field += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(field.trim());
      field = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (field || row.length) rows.push([...row, field.trim()]);
      row = [];
      field = "";
      if (char === "\r" && next === "\n") i += 1;
    } else {
      field += char;
    }
  }
  if (field || row.length) rows.push([...row, field.trim()]);

  const headers = rows.shift()?.map((header) => header.trim()) ?? [];
  return rows
    .filter((line) => line.some(Boolean))
    .map((line) => Object.fromEntries(headers.map((header, index) => [header, line[index] ?? ""])));
}

function generateSamplePatients() {
  return Array.from({ length: 100 }, (_, index) => {
    const highRisk = index % 7 === 0;
    const missed = index % 5 === 0;
    const pendingLab = index % 4 === 0;
    const inactive = index % 9 === 0;
    return {
      "Patient Name": `${names[index % names.length]} ${index + 1}`,
      Age: 22 + (index % 61),
      Gender: ["Female", "Male", "Other"][index % 3],
      Diagnosis: diagnoses[index % diagnoses.length],
      Doctor: doctors[index % doctors.length],
      Phone: `+91 98${String(10000000 + index * 7919).slice(0, 8)}`,
      "Last Visit": daysFromToday(inactive ? -95 - index : -8 - (index % 38)),
      "Next Appointment": daysFromToday(missed ? -1 - (index % 12) : 1 + (index % 20)),
      "Treatment Stage": ["New", "Active", "Monitoring", "Delayed", "Recovery"][index % 5],
      "Lab Status": pendingLab ? "Pending" : ["Reviewed", "Not Required", "Completed"][index % 3],
      "Follow-up Date": daysFromToday(index % 6 === 0 ? -3 - (index % 20) : 2 + (index % 16)),
      "Appointment Status": missed ? "Missed" : ["Scheduled", "Completed", "Rescheduled"][index % 3],
      "Risk Category": highRisk ? "High" : ["Low", "Medium", "Medium"][index % 3],
      Notes: highRisk ? "Needs close operational tracking" : "Routine operational follow-up"
    };
  });
}

function downloadSampleCsv() {
  const rows = generateSamplePatients();
  const headers = Object.keys(rows[0]);
  const csv = [headers.join(","), ...rows.map((row) => headers.map((header) => escapeCsv(row[header])).join(","))].join("\n");
  downloadBlob(csv, "carepilot_sample_patients.csv", "text/csv");
}

function scorePatient(patient) {
  const lastVisitDays = dayDiff(parseDate(patient["Last Visit"]));
  const appointmentDays = dayDiff(parseDate(patient["Next Appointment"]));
  const followUpDays = dayDiff(parseDate(patient["Follow-up Date"]));
  const appointmentStatus = (patient["Appointment Status"] || "").toLowerCase();
  const labStatus = (patient["Lab Status"] || "").toLowerCase();
  const risk = (patient["Risk Category"] || "").toLowerCase();
  const stage = (patient["Treatment Stage"] || "").toLowerCase();
  const notes = (patient.Notes || "").toLowerCase();
  const reasons = [];
  const scoreBreakdown = [];
  let score = 0;

  if (appointmentStatus.includes("missed") || appointmentDays > 0) {
    score += 40;
    scoreBreakdown.push({ label: "Missed or overdue appointment", points: 40 });
    reasons.push("missed or overdue appointment");
  }
  if (followUpDays > 0) {
    const points = Math.min(30, 15 + followUpDays);
    score += points;
    scoreBreakdown.push({ label: "Overdue follow-up", points });
    reasons.push("follow-up is overdue");
  }
  if (labStatus.includes("pending")) {
    score += 20;
    scoreBreakdown.push({ label: "Pending lab report", points: 20 });
    reasons.push("lab report is pending");
  }
  if (risk.includes("high")) {
    score += 25;
    scoreBreakdown.push({ label: "High-risk patient", points: 25 });
    reasons.push("high-risk patient category");
  }
  if (lastVisitDays > 60) {
    score += 15;
    scoreBreakdown.push({ label: "Inactive patient risk", points: 15 });
    reasons.push("patient may be inactive");
  }
  if (stage.includes("delayed") || notes.includes("delay")) {
    score += 10;
    scoreBreakdown.push({ label: "Treatment delay", points: 10 });
    reasons.push("treatment delay detected");
  }

  const cappedScore = Math.min(100, score);
  const priority = cappedScore >= 80 ? "Critical" : cappedScore >= 60 ? "High" : cappedScore >= 35 ? "Medium" : "Low";
  const problem = reasons.length ? `Operational risk: ${reasons.join(", ")}` : "Routine monitoring";

  return {
    ...patient,
    score: cappedScore,
    scoreBreakdown,
    priority,
    problem,
    reason: reasons.length ? `Ava prioritized this patient because ${reasons.join(", ")}.` : "No urgent operational gap found.",
    recommendedAction: cappedScore >= 80 ? "Call today and assign owner before end of morning." : cappedScore >= 60 ? "Contact within 24 hours and confirm next step." : cappedScore >= 35 ? "Place in follow-up queue for this week." : "Continue routine monitoring.",
    businessImpact: cappedScore >= 60 ? "Protects continuity, appointment utilization, and clinic revenue." : "Maintains clean operational tracking.",
    patientImpact: cappedScore >= 60 ? "Reduces risk of care drop-off and improves timely follow-up." : "Keeps care pathway visible.",
    confidence: Math.max(78, Math.min(97, cappedScore + 12))
  };
}

function loadTaskState() {
  try {
    return JSON.parse(localStorage.getItem(TASK_STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveTaskState(state) {
  localStorage.setItem(TASK_STORAGE_KEY, JSON.stringify(state));
}

function analyze(rows) {
  return rows.map(scorePatient).sort((a, b) => b.score - a.score);
}

function buildMetrics(patients) {
  const critical = patients.filter((p) => p.priority === "Critical").length;
  const followups = patients.filter((p) => dayDiff(parseDate(p["Follow-up Date"])) > 0).length;
  const labs = patients.filter((p) => (p["Lab Status"] || "").toLowerCase().includes("pending")).length;
  const dropoffs = patients.filter((p) => dayDiff(parseDate(p["Last Visit"])) > 60 || p.score >= 70).length;
  const burden = critical * 3 + followups * 1.2 + labs * 1.1 + dropoffs * 1.5;
  const maxBurden = Math.max(1, patients.length * 4.5);
  const health = Math.max(18, Math.round(100 - Math.min(82, (burden / maxBurden) * 100)));
  return { critical, followups, labs, dropoffs, health, actions: patients.filter((p) => p.score >= 35).length };
}

function patientMatchesTask(patient, taskType) {
  if (taskType === "critical") return patient.priority === "Critical";
  if (taskType === "followups") return dayDiff(parseDate(patient["Follow-up Date"])) > 0;
  if (taskType === "labs") return (patient["Lab Status"] || "").toLowerCase().includes("pending");
  if (taskType === "dropoffs") return dayDiff(parseDate(patient["Last Visit"])) > 60 || patient.score >= 70;
  return true;
}

function taskLabel(taskType) {
  return {
    critical: "critical call list",
    followups: "overdue follow-up list",
    labs: "pending lab review list",
    dropoffs: "patient drop-off recovery list"
  }[taskType] || "priority list";
}

function renderMetrics(metrics) {
  $("metrics").innerHTML = [
    ["Patients needing action", metrics.actions, "Ava created today's work queue"],
    ["Critical patients", metrics.critical, "Call before routine work"],
    ["Pending follow-ups", metrics.followups, "Needs scheduling ownership"],
    ["Pending labs", metrics.labs, "Reports waiting for review"],
    ["Likely drop-offs", metrics.dropoffs, "Patients at continuity risk"],
    ["Operational health", `${metrics.health}%`, healthLabel(metrics.health)]
  ].map(([label, value, detail]) => `<article class="metric"><span>${label}</span><strong>${value}</strong><small>${detail}</small></article>`).join("");
  $("healthBadge").textContent = `${metrics.health}% health`;
  currentHealthScore = metrics.health;
}

function healthLabel(score) {
  if (score >= 80) return "Stable clinic operations";
  if (score >= 60) return "Moderate operational pressure";
  if (score >= 40) return "Needs focused recovery today";
  return "High-pressure day, prioritize critical work";
}

function renderTasks(metrics) {
  const storedTasks = loadTaskState();
  taskState = [
    { title: `Call ${Math.max(1, metrics.critical)} critical patients`, count: metrics.critical, type: "critical" },
    { title: `Schedule ${Math.max(1, metrics.followups)} overdue follow-ups`, count: metrics.followups, type: "followups" },
    { title: `Review ${Math.max(1, metrics.labs)} pending lab reports`, count: metrics.labs, type: "labs" },
    { title: `Re-engage ${Math.max(1, metrics.dropoffs)} likely drop-offs`, count: metrics.dropoffs, type: "dropoffs" },
    { title: "Send executive update to clinic manager", count: 1, type: "report" }
  ];
  $("tasks").innerHTML = taskState.map((task, index) => `
    <div class="task">
      <input type="checkbox" data-task="${index}" ${storedTasks[task.type]?.checked ? "checked" : ""} />
      <strong>${task.title}</strong>
      <span>${task.count} item${task.count === 1 ? "" : "s"}</span>
      <select class="task-status" data-task-status="${index}" aria-label="Task status for ${task.title}">
        ${["Open", "In progress", "Done", "Escalated"].map((status) => `
          <option value="${status}" ${storedTasks[task.type]?.status === status ? "selected" : ""}>${status}</option>
        `).join("")}
      </select>
      ${task.type === "report" ? "" : `<button class="mini-btn" data-task-filter="${task.type}" type="button">View patients</button>`}
    </div>
  `).join("");

  document.querySelectorAll("[data-task-filter]").forEach((button) => {
    button.addEventListener("click", () => setTaskFilter(button.dataset.taskFilter));
  });
  document.querySelectorAll("[data-task]").forEach((checkbox) => {
    checkbox.addEventListener("change", updateTaskProgress);
  });
  document.querySelectorAll("[data-task-status]").forEach((select) => {
    select.addEventListener("change", updateTaskProgress);
  });
  updateTaskProgress();
}

function renderActions(patients) {
  const filteredPatients = activeTaskFilter
    ? patients.filter((patient) => patientMatchesTask(patient, activeTaskFilter))
    : activePriorityFilter === "All"
      ? patients
      : patients.filter((patient) => patient.priority === activePriorityFilter);
  const important = filteredPatients.slice(0, 8);
  const summary = activeTaskFilter
    ? `Task focus: showing ${filteredPatients.length} patients in Ava's ${taskLabel(activeTaskFilter)}.`
    : activePriorityFilter === "All"
      ? `Showing all ${patients.length} patients ranked by Ava's priority score.`
      : `Showing ${filteredPatients.length} ${activePriorityFilter.toLowerCase()} patient${filteredPatients.length === 1 ? "" : "s"}. Ava defaults to Critical so urgent work appears first.`;

  $("filterSummary").textContent = summary;
  $("actions").classList.remove("show-all");
  if (!important.length) {
    $("actions").innerHTML = `<article class="action-card"><h4>No ${activePriorityFilter.toLowerCase()} patients found</h4><p>Ava did not find patients in this priority group for the uploaded list.</p></article>`;
    return;
  }

  $("actions").innerHTML = important.map((patient, index) => `
    <article class="action-card ${index >= 5 ? "is-secondary" : ""}">
      <div class="action-top">
        <div>
          <h4>${patient["Patient Name"]}</h4>
          <p>${patient.Diagnosis} &middot; ${patient.Doctor}</p>
        </div>
        <div class="score ${patient.priority.toLowerCase()}">${patient.score}<br>${patient.priority}</div>
      </div>
      <div class="detail-grid">
        <div class="detail"><strong>Problem</strong>${patient.problem}</div>
        <div class="detail"><strong>Recommended action</strong>${patient.recommendedAction}</div>
        <div class="detail"><strong>Business impact</strong>${patient.businessImpact}</div>
        <div class="detail"><strong>Patient impact</strong>${patient.patientImpact}</div>
        <div class="detail"><strong>Reason</strong>${patient.reason}</div>
        <div class="detail"><strong>Score breakdown</strong>${renderScoreBreakdown(patient)}</div>
        <div class="detail"><strong>Confidence</strong>${patient.confidence}%</div>
      </div>
    </article>
  `).join("") + (important.length > 5 ? `<button class="text-btn" id="showMoreActions">Show ${important.length - 5} more priority patients</button>` : "");

  const showMore = $("showMoreActions");
  if (showMore) {
    showMore.addEventListener("click", () => {
      $("actions").classList.add("show-all");
      showMore.remove();
    });
  }
}

function renderScoreBreakdown(patient) {
  if (!patient.scoreBreakdown?.length) return "No major operational risk rules triggered.";
  return patient.scoreBreakdown
    .map((item) => `<span class="score-pill">+${item.points} ${item.label}</span>`)
    .join("");
}

function communicationFor(patient) {
  const firstName = (patient["Patient Name"] || "there").split(" ")[0];
  return {
    "Call Script": `Hello ${firstName}, this is Ava calling on behalf of ${patient.Doctor}. We noticed your ${patient.Diagnosis} follow-up needs attention. We'd like to help confirm the next appointment and make sure nothing is delayed. Is now a good time to schedule it?`,
    SMS: `Hi ${firstName}, this is ${patient.Doctor}'s clinic. Your follow-up needs attention. Please call us today so we can confirm your next step.`,
    Email: `Subject: Follow-up from ${patient.Doctor}'s clinic\n\nDear ${firstName},\n\nAva reviewed today's clinic operations and noticed your care pathway needs a follow-up action. Please contact the clinic so we can confirm your next appointment or pending report review.\n\nRegards,\nCarePilot Operations`,
    WhatsApp: `Hi ${firstName}, Ava from ${patient.Doctor}'s clinic found that your follow-up needs attention. Please reply here or call the clinic today so we can help schedule the next step.`
  };
}

function renderCommunication(patient) {
  const messages = communicationFor(patient);
  $("communications").innerHTML = Object.entries(messages).map(([title, body]) => `
    <article class="comm-card"><h4>${title}</h4><p>${body}</p></article>
  `).join("");
}

function renderPatientSelect(patients) {
  $("patientSelect").innerHTML = patients.slice(0, 20).map((patient, index) => `
    <option value="${index}">${patient["Patient Name"]} - ${patient.priority}</option>
  `).join("");
  renderCommunication(patients[0]);
}

function setPriorityFilter(priority) {
  activePriorityFilter = priority;
  activeTaskFilter = "";
  document.querySelectorAll(".tab-btn").forEach((button) => {
    button.classList.toggle("active", button.dataset.priority === priority);
  });
  document.querySelectorAll("[data-task-filter]").forEach((button) => button.classList.remove("active"));
  renderActions(analyzedPatients);
}

function setTaskFilter(taskType) {
  activeTaskFilter = taskType;
  document.querySelectorAll(".tab-btn").forEach((button) => button.classList.remove("active"));
  document.querySelectorAll("[data-task-filter]").forEach((button) => {
    button.classList.toggle("active", button.dataset.taskFilter === taskType);
  });
  renderActions(analyzedPatients);
}

function updateTaskProgress() {
  const savedTasks = loadTaskState();
  const checkboxes = Array.from(document.querySelectorAll("[data-task]"));
  checkboxes.forEach((checkbox) => {
    const index = Number(checkbox.dataset.task);
    const task = taskState[index];
    const status = document.querySelector(`[data-task-status="${index}"]`)?.value || "Open";
    if (!task) return;
    if (status === "Done" && !checkbox.checked) checkbox.checked = true;
    if (checkbox.checked && status !== "Done") {
      const statusSelect = document.querySelector(`[data-task-status="${index}"]`);
      if (statusSelect && status === "Open") statusSelect.value = "In progress";
    }
    savedTasks[task.type] = {
      checked: checkbox.checked,
      status: document.querySelector(`[data-task-status="${index}"]`)?.value || status
    };
  });
  saveTaskState(savedTasks);

  const completed = checkboxes.filter((checkbox) => checkbox.checked).length;
  if (checkboxes.length) {
    $("healthBadge").textContent = completed ? `${completed}/${checkboxes.length} done` : `${currentHealthScore}% health`;
  }
}

function renderApp(patients) {
  const metrics = buildMetrics(patients);
  activePriorityFilter = "Critical";
  activeTaskFilter = "";
  document.querySelectorAll(".tab-btn").forEach((button) => {
    button.classList.toggle("active", button.dataset.priority === "Critical");
  });
  $("hero").classList.add("hidden");
  $("app").classList.remove("hidden");
  $("briefText").textContent = `Ava found ${metrics.actions} patients needing action, ${metrics.critical} critical cases, ${metrics.labs} pending labs, and an operational health score of ${metrics.health}%.`;
  renderMetrics(metrics);
  renderTasks(metrics);
  renderActions(patients);
  renderPatientSelect(patients);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function downloadBlob(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function pdfText(value) {
  return String(value ?? "").replace(/[\\()]/g, "\\$&").slice(0, 110);
}

function makePdf(lines) {
  const objects = [];
  const content = lines.map((line, index) => `BT /F1 ${index < 2 ? 18 : 10} Tf 50 ${770 - index * 22} Td (${pdfText(line)}) Tj ET`).join("\n");
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  objects.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);

  let body = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(body.length);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefAt = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    body += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`;
  return body;
}

function downloadReport() {
  const metrics = buildMetrics(analyzedPatients);
  const lines = [
    "CarePilot AI Executive Report",
    "Ava completed today's operational review.",
    "",
    `Executive Summary: ${metrics.actions} patients need action. ${metrics.critical} are critical. Operational health is ${metrics.health}%.`,
    `Operational Metrics: ${metrics.followups} overdue follow-ups, ${metrics.labs} pending labs, ${metrics.dropoffs} likely drop-offs.`,
    "",
    "Today's Priorities"
  ];
  analyzedPatients.slice(0, 14).forEach((patient, index) => {
    lines.push(`${index + 1}. ${patient["Patient Name"]} | ${patient.priority} | Score ${patient.score} | ${patient.recommendedAction}`);
  });
  lines.push("");
  lines.push("Future Recommendations: Complete critical calls before noon, clear pending labs, and assign owners for overdue follow-ups.");
  downloadBlob(makePdf(lines), "carepilot_executive_report.pdf", "application/pdf");
}

async function handleCsvUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const rows = parseCsv(text);
    if (!rows.length || !rows[0]["Patient Name"]) throw new Error("CSV must include the required patient columns.");
    analyzedPatients = analyze(rows);
    renderApp(analyzedPatients);
    enrichBriefWithAi(analyzedPatients);
  } catch (error) {
    alert(`Ava could not read this CSV. ${error.message}`);
  }
}

function useDemoData() {
  analyzedPatients = analyze(generateSamplePatients());
  renderApp(analyzedPatients);
  enrichBriefWithAi(analyzedPatients);
}

async function enrichBriefWithAi(patients) {
  const metrics = buildMetrics(patients);
  try {
    const response = await fetch("/.netlify/functions/ai-brief", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        metrics,
        patients: patients.slice(0, 10).map((patient) => ({
          name: patient["Patient Name"],
          diagnosis: patient.Diagnosis,
          doctor: patient.Doctor,
          score: patient.score,
          priority: patient.priority,
          reason: patient.reason,
          action: patient.recommendedAction
        }))
      })
    });
    if (!response.ok) return;
    const data = await response.json();
    if (data.brief) $("briefText").textContent = data.brief;
  } catch {
    // Static/local usage has no function server; deterministic analysis remains complete.
  }
}

$("csvInput").addEventListener("change", handleCsvUpload);
$("demoBtn").addEventListener("click", useDemoData);
$("sampleBtn").addEventListener("click", downloadSampleCsv);
$("reportBtn").addEventListener("click", downloadReport);
$("patientSelect").addEventListener("change", (event) => renderCommunication(analyzedPatients[Number(event.target.value)]));
document.querySelectorAll(".tab-btn").forEach((button) => {
  button.addEventListener("click", () => setPriorityFilter(button.dataset.priority));
});
