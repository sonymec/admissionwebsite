const state = { user: null, view: "dashboard", chart: null };
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

async function api(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { "Content-Type": "application/json", ...(options.headers || {}) } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

function refreshIcons() {
  if (window.lucide) window.lucide.createIcons();
}

function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2600);
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;" }[c]));
}

function badge(value) {
  return `<span class="badge ${String(value).toLowerCase().replace(/\s+/g,"-")}">${esc(value)}</span>`;
}

$("#login-form").addEventListener("submit", async event => {
  event.preventEvent?.();
  event.preventDefault();
  $("#login-error").textContent = "";
  try {
    const user = await api("/api/login", { method: "POST", body: JSON.stringify({
      username: $("#username").value, password: $("#password").value
    })});
    state.user = user;
    $("#login-screen").classList.add("hidden");
    $("#app").classList.remove("hidden");
    $("#user-name").textContent = user.name;
    $("#user-role").textContent = user.role;
    $("#avatar").textContent = user.name[0];
    showView("dashboard");
  } catch (error) {
    $("#login-error").textContent = error.message;
  }
});

$$(".demo-logins button").forEach(button => button.addEventListener("click", () => {
  $("#username").value = button.dataset.user;
  $("#password").value = button.dataset.pass;
  $("#login-form").requestSubmit();
}));

$("#logout").addEventListener("click", () => {
  state.user = null;
  $("#app").classList.add("hidden");
  $("#login-screen").classList.remove("hidden");
});

$("#menu-toggle").addEventListener("click", () => $(".sidebar").classList.toggle("open"));

$$(".nav-item").forEach(button => button.addEventListener("click", () => {
  $$(".nav-item").forEach(item => item.classList.remove("active"));
  button.classList.add("active");
  $(".sidebar").classList.remove("open");
  showView(button.dataset.view);
}));

async function showView(view) {
  state.view = view;
  const titles = {
    dashboard:["Admission overview","Dashboard"], students:["Candidate management","Students"],
    seats:["Sanctioned seat configuration","Seat Matrix"], vacancies:["Withdrawal and vacancy control","Dynamic Vacancies"],
    spot:["Round and participant management","Spot Admissions"], proposals:["Candidate reallocation review","Reallocations"],
    reports:["Downloadable institutional reports","Reports"], audit:["Modification and approval history","Audit Trail"]
  };
  $("#page-kicker").textContent = titles[view][0];
  $("#page-title").textContent = titles[view][1];
  if (view === "dashboard") renderDashboard();
  if (view === "students") renderStudents();
  if (view === "seats") renderSeats();
  if (view === "vacancies") renderVacancies();
  if (view === "spot") renderSpot();
  if (view === "proposals") renderProposals();
  if (view === "reports") renderReports();
  if (view === "audit") renderAudit();
}

async function renderDashboard() {
  const data = await api("/api/dashboard");
  const s = data.summary;
  $("#view").innerHTML = `
    <div class="summary-grid">
      ${summaryCard("Total sanctioned","library-big",s.sanctioned,"Across all courses")}
      ${summaryCard("Occupied seats","circle-check",s.occupied,`${s.sanctioned ? Math.round(s.occupied/s.sanctioned*100) : 0}% capacity`)}
      ${summaryCard("Available vacancies","calendar-x",s.vacant,"Recalculated live")}
      ${summaryCard("Pending allotments","git-pull-request-arrow",s.pendingAllotments,"Require committee action")}
    </div>
    <div class="summary-grid">
      ${summaryCard("General vacancies","graduation-cap",s.generalVacancies,"Merit category")}
      ${summaryCard("Reservation vacancies","badge-check",s.reservationVacancies,"Configured categories")}
      ${summaryCard("Management vacancies","briefcase",s.managementVacancies,"Management quota")}
      ${summaryCard("Spot participants","users",s.spotParticipants,"Active registrations")}
    </div>
    <div class="dashboard-grid">
      <div class="card chart-card"><div class="card-head"><h3>Seat availability by course</h3><span class="count-pill">${s.withdrawn} withdrawn</span></div><canvas id="seatChart"></canvas></div>
      <div class="card"><div class="card-head"><h3>Admission status</h3></div><div class="status-list">${data.statusCounts.map(row => `<div class="status-row"><span>${esc(row.status)}</span><span class="count-pill">${row.count}</span></div>`).join("")}</div></div>
    </div>`;
  refreshIcons();
  if (state.chart) state.chart.destroy();
  state.chart = new Chart($("#seatChart"), {
    type:"bar",
    data:{labels:data.seats.map(s=>s.course),datasets:[
      {label:"Occupied",data:data.seats.map(s=>s.occupied),backgroundColor:"#1d4ed8"},
      {label:"Vacant",data:data.seats.map(s=>s.vacant),backgroundColor:"#93c5fd"}
    ]},
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"bottom"}},scales:{y:{beginAtZero:true}}}
  });
}

function summaryCard(label, icon, value, meta) {
  return `<div class="card summary-card"><div><div class="label">${label}</div><div class="value">${value}</div><div class="meta">${meta}</div></div><div class="summary-icon"><i data-lucide="${icon}"></i></div></div>`;
}

async function renderStudents() {
  $("#view").innerHTML = `
    <div class="page-head"><div><h2>Student Records</h2><p>Search and maintain candidate admissions</p></div><button class="primary" id="add-student"><i data-lucide="plus"></i> Register Student</button></div>
    <div class="toolbar">
      <input id="student-search" placeholder="Search name, rank or application">
      <select id="filter-status"><option value="">All statuses</option><option>Registered</option><option>Admitted</option><option>Withdrawn</option></select>
      <select id="filter-category"><option value="">All admission types</option><option>KEAM General Merit</option><option>Ezhava</option><option>Muslim</option><option>Latin Catholic</option><option>Management Quota</option><option>Viswakarma</option></select>
      <select id="filter-reservation"><option value="">All reservations</option><option>General</option><option>Ezhava</option><option>Muslim</option><option>Latin Catholic</option><option>Dheevara</option><option>Viswakarma</option></select>
    </div>
    <div id="student-table"></div>`;
  $("#add-student").addEventListener("click", () => $("#student-dialog").showModal());
  $("#student-search").addEventListener("input", loadStudentTable);
  $("#filter-status").addEventListener("change", loadStudentTable);
  $("#filter-category").addEventListener("change", loadStudentTable);
  $("#filter-reservation").addEventListener("change", loadStudentTable);
  refreshIcons();
  loadStudentTable();
}

async function loadStudentTable() {
  const params = new URLSearchParams();
  if ($("#student-search")?.value) params.set("search", $("#student-search").value);
  if ($("#filter-status")?.value) params.set("status", $("#filter-status").value);
  if ($("#filter-category")?.value) params.set("category", $("#filter-category").value);
  if ($("#filter-reservation")?.value) params.set("reservation", $("#filter-reservation").value);
  const students = await api("/api/students?" + params);
  $("#student-table").innerHTML = `<div class="table-wrap"><table class="data-table"><thead><tr><th>Candidate</th><th>KEAM Rank</th><th>Category</th><th>Admission Type</th><th>Course</th><th>Status</th><th>Seat Category</th></tr></thead><tbody>
    ${students.map(s => `<tr><td><strong>${esc(s.name)}</strong><br><span class="reason">${esc(s.application_id)}</span></td><td>${esc(s.keam_rank ?? "-")}</td><td>${esc(s.reservation_category || "-")}</td><td>${esc(s.admission_type || "-")}</td><td>${esc(s.course || "-")}</td><td>${badge(s.status)}</td><td>${esc(s.current_seat_category || "-")}</td></tr>`).join("") || `<tr><td colspan="7">No candidates found</td></tr>`}
  </tbody></table></div>`;
}

$("#student-form").addEventListener("submit", async event => {
  event.preventDefault();
  const s = Object.fromEntries(new FormData(event.currentTarget));
  s.spot_participation = s.spot_participation === "1";
  s.actor = state.user?.name;
  try {
    await api("/api/students", { method:"POST", body:JSON.stringify(s) });
    $("#student-dialog").close();
    event.currentTarget.reset();
    toast("Student registered successfully");
    if (state.view === "students") renderStudents();
  } catch (error) { toast(error.message); }
});

$$("[data-close-dialog]").forEach(button => button.addEventListener("click", () => $("#student-dialog").close()));

async function renderSeats() {
  const seats = await api("/api/seats");
  $("#view").innerHTML = `<div class="page-head"><div><h2>Seat Matrix</h2><p>Category totals must equal sanctioned intake</p></div></div>
    <div class="table-wrap"><table class="data-table"><thead><tr><th>Course</th><th>Sanctioned</th><th>General</th><th>Reservation</th><th>Management</th><th>Other</th><th>Occupied</th><th>Vacant</th><th>Pending</th><th></th></tr></thead><tbody>
      ${seats.map(s => `<tr data-seat="${s.id}">
        <td><strong>${esc(s.course)}</strong></td>
        ${["sanctioned","general_seats","reservation_seats","management_seats","other_seats"].map(k => `<td><input class="seat-input" data-key="${k}" type="number" min="0" value="${s[k]}"></td>`).join("")}
        <td>${s.occupied}</td><td>${s.vacant}</td><td>${s.pending}</td>
        <td><button class="action-button save-seat">Save</button></td>
      </tr>`).join("")}
    </tbody></table></div>`;
  $$(".save-seat").forEach(button => button.addEventListener("click", async () => {
    const row = button.closest("tr");
    const seat = { actor: state.user?.name };
    row.querySelectorAll(".seat-input").forEach(input => seat[input.dataset.key] = Number(input.value));
    seat.course = row.querySelector("strong").textContent;
    try {
      await api("/api/seats/" + row.dataset.seat, { method:"PUT", body:JSON.stringify(seat) });
      toast("Seat matrix updated"); renderSeats();
    } catch (error) { toast(error.message); }
  }));
}

async function renderVacancies() {
  const [data, students] = await Promise.all([api("/api/dashboard"), api("/api/students")]);
  const admitted = students.filter(s => s.status === "Admitted");
  $("#withdraw-student").innerHTML = admitted.map(s => `<option value="${s.id}">${esc(s.name)} — ${esc(s.application_id)} (${esc(s.current_seat_category || s.admission_type)})</option>`).join("");
  $("#view").innerHTML = `<div class="page-head"><div><h2>Dynamic Vacancy Management</h2><p>Withdrawals generate ranked reallocation proposals</p></div><button class="danger" id="record-withdrawal"><i data-lucide="user-minus"></i> Record Withdrawal</button></div>
    <div class="summary-grid">
      ${summaryCard("Current vacancies","calendar-x",data.summary.vacant,"All course seats")}
      ${summaryCard("Pending proposals","git-pull-request-arrow",data.summary.pendingAllotments,"Awaiting approval")}
      ${summaryCard("Withdrawn","user-minus",data.summary.withdrawn,"Historical withdrawal count")}
    </div>
    <div class="card"><div class="card-head"><h3>Vacancy workflow</h3></div>
      <div class="proposal-card"><div><strong>1. Withdrawal</strong><p class="reason">Release category and course seat</p></div><div><strong>2. Candidate scan</strong><p class="reason">Spot, admitted and waiting lists</p></div><div><strong>3. Priority ranking</strong><p class="reason">Configure official rules first</p></div><div><strong>4. Approval</strong><p class="reason">Committee decides outcome</p></div></div>
    </div>`;
  $("#record-withdrawal").disabled = !admitted.length;
  $("#record-withdrawal").addEventListener("click", () => $("#withdraw-dialog").showModal());
  $("#withdraw-form input[name=withdrawal_date]").value = new Date().toISOString().slice(0,10);
  refreshIcons();
}

$$("[data-close-withdraw]").forEach(button => button.addEventListener("click", () => $("#withdraw-dialog").close()));
$("#withdraw-form").addEventListener("submit", async event => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.currentTarget));
  values.actor = state.user?.name;
  try {
    const result = await api("/api/withdrawals", {method:"POST",body:JSON.stringify(values)});
    $("#withdraw-dialog").close();
    toast(`${result.proposals.length} reallocation proposals generated`);
    renderVacancies();
  } catch (error) { toast(error.message); }
});

async function renderSpot() {
  const [rounds, students] = await Promise.all([api("/api/spot-rounds"),api("/api/students")]);
  $("#view").innerHTML = `<div class="page-head"><div><h2>Spot Admission Rounds</h2><p>Create rounds and register participating candidates</p></div><button class="primary" id="create-round"><i data-lucide="plus"></i> Create Round</button></div>
    <div class="table-wrap"><table class="data-table"><thead><tr><th>Round</th><th>Date</th><th>Status</th><th>Participants</th><th>Action</th></tr></thead><tbody>
      ${rounds.map(r=>`<tr><td><strong>${esc(r.name)}</strong></td><td>${esc(r.round_date||"-")}</td><td>${badge(r.status)}</td><td>${r.participants}</td><td><button class="action-button register-spot" data-id="${r.id}">Add participant</button></td></tr>`).join("")}
    </tbody></table></div>`;
  $("#create-round").addEventListener("click", async () => {
    const name = prompt("Spot round name","Spot Round 2");
    if (!name) return;
    await api("/api/spot-rounds",{method:"POST",body:JSON.stringify({name,round_date:new Date().toISOString().slice(0,10),status:"Open",actor:state.user?.name})});
    toast("Spot round created"); renderSpot();
  });
  $$(".register-spot").forEach(button => button.addEventListener("click", async () => {
    const student = prompt("Enter student ID or application number:", "");
    const found = students.find(s => s.application_id === student || String(s.id) === student);
    if (!found) return toast("Candidate not found");
    try {
      await api("/api/spot-rounds/"+button.dataset.id+"/participants",{method:"POST",body:JSON.stringify({student_id:found.id,preference:"CSE/ECE/EEE",actor:state.user?.name})});
      toast("Candidate added to spot round"); renderSpot();
    } catch(error){ toast(error.message); }
  }));
  refreshIcons();
}

async function renderProposals() {
  const proposals = await api("/api/proposals");
  $("#view").innerHTML = `<div class="page-head"><div><h2>Seat Reallocation Proposals</h2><p>Approval is required before a seat status changes</p></div></div>
    ${proposals.map(p=>`<div class="card proposal-card">
      <div><strong>${esc(p.candidate_name)}</strong><p class="reason">${esc(p.reason)}</p></div>
      <div class="route"><strong>${esc(p.course)}</strong><span>${esc(p.from_category||"Waiting List")} → ${esc(p.to_category)}</span></div>
      <div><strong>Rank ${esc(p.rank||"N/A")}</strong><div style="margin-top:7px">${badge(p.status)}</div></div>
      <div>${p.status==="Pending" ? `<button class="action-button approve" data-id="${p.id}" data-status="Approved">Approve</button><button class="action-button reject" data-id="${p.id}" data-status="Rejected">Reject</button>` : ""}</div>
    </div>`).join("") || `<div class="card">No proposals available</div>`}`;
  $$(".proposal-card .action-button").forEach(button => button.addEventListener("click", async () => {
    const roleAllowed = state.user.role === "Administrator" || state.user.role === "Admission Committee";
    if (!roleAllowed) return toast("Only administrators and the admission committee can decide proposals");
    await api("/api/proposals/"+button.dataset.id+"/decision",{method:"POST",body:JSON.stringify({status:button.dataset.status,actor:state.user.name})});
    toast(`Proposal ${button.dataset.status.toLowerCase()}`); renderProposals();
  }));
}

function renderReports() {
  const reports = [
    ["Complete admission list","students","file-text","Student records and current status"],
    ["Seat matrix","seats","grid-3x3","Sanctioned, occupied and vacant seats"],
    ["Reallocation report","proposals","git-pull-request-arrow","Proposed and decided reallocations"],
    ["Withdrawal report","withdrawals","user-minus","Withdrawal dates and reasons"],
    ["Category-wise admission","students","badge-check","Filter in Excel or PDF print view"],
    ["Spot admission participants","students","users","Student list with spot participation"]
  ];
  $("#view").innerHTML = `<div class="page-head"><div><h2>Reports</h2><p>CSV download; print the browser window for PDF export</p></div></div><div class="report-grid">
    ${reports.map(r=>`<div class="card report-card"><i data-lucide="${r[2]}"></i><h3>${r[0]}</h3><p>${r[3]}</p><button class="secondary" data-report="${r[1]}">Download CSV</button></div>`).join("")}
  </div><div style="margin-top:16px"><button class="secondary" id="print-report"><i data-lucide="printer"></i> Print / Save PDF</button></div>`;
  $$("[data-report]").forEach(button => button.addEventListener("click", () => window.location.href="/api/report/"+button.dataset.report));
  $("#print-report").addEventListener("click", () => window.print());
  refreshIcons();
}

async function renderAudit() {
  const logs = await api("/api/audit");
  $("#view").innerHTML = `<div class="page-head"><div><h2>Audit Trail</h2><p>Immutable record of application actions</p></div></div>
    <div class="table-wrap"><table class="data-table"><thead><tr><th>Date / Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead><tbody>
      ${logs.map(l=>`<tr><td>${esc(l.created_at)}</td><td>${esc(l.actor)}</td><td>${badge(l.action)}</td><td>${esc(l.entity)} #${esc(l.entity_id)}</td><td>${esc(l.details)}</td></tr>`).join("")}
    </tbody></table></div>`;
}
