const INITIAL_PATIENTS = [
  { id: "P-001", name: "Nicole Colocado" },
  { id: "P-002", name: "Arona Jane Agosila" },
  { id: "P-003", name: "Giezel Ibarra" },
  { id: "P-004", name: "Shem Bacus" },
  { id: "P-005", name: "Lincoln Adolfo" },
  { id: "P-006", name: "Dave Baslag" },
  { id: "P-007", name: "Grace Duran" },
  { id: "P-008", name: "Eddiemar Mag-aso" },
  { id: "P-009", name: "Gian Antig" },
]

const MEDICATIONS = [
  "Biogesic",
  "Bio-flu",
  "Midol",
  "Decolsin",
  "Buspirone",
]

const ONE_HOUR = 60 * 60 * 1000
const HISTORY_DAYS = 5 * 365 + 31

const state = {
  patients: [...INITIAL_PATIENTS],
  records: createSampleRecords(),
  range: "month",
  month: monthKey(new Date()),
  patientId: "",
  medication: "",
  view: "calendar",
  listPage: 1,
  breakdownPage: 1,
}

const elements = {
  rangeFilter: document.querySelector("#range-filter"),
  monthField: document.querySelector("#month-field"),
  monthInput: document.querySelector("#month-input"),
  patientFilter: document.querySelector("#patient-filter"),
  medicationFilter: document.querySelector("#medication-filter"),
  viewFilter: document.querySelector("#view-filter"),
  exportButton: document.querySelector("#export-button"),
  manageButton: document.querySelector("#manage-patients-button"),
  summaryGrid: document.querySelector("#summary-grid"),
  reportTitle: document.querySelector("#report-title"),
  recordCount: document.querySelector("#record-count"),
  reportContent: document.querySelector("#report-content"),
  breakdownList: document.querySelector("#breakdown-list"),
  breakdownPagination: document.querySelector("#breakdown-pagination"),
  modalRoot: document.querySelector("#modal-root"),
}

function startOfDay(date) {
  const result = new Date(date)
  result.setHours(0, 0, 0, 0)
  return result
}

function addDays(date, amount) {
  const result = new Date(date)
  result.setDate(result.getDate() + amount)
  return result
}

function dateKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function monthKey(date) {
  return dateKey(date).slice(0, 7)
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;")
}

function statusFor(record, now = new Date()) {
  if (record.confirmed) {
    const delay = record.confirmed.getTime() - record.scheduled.getTime()
    return delay <= ONE_HOUR ? "On Time" : "Late"
  }

  const reportDeadline = record.scheduled.getTime() + ONE_HOUR
  return now.getTime() > reportDeadline ? "Missed" : "Upcoming"
}

function createSampleRecords() {
  const today = startOfDay(new Date())
  const records = []
  let recordNumber = 1

  for (let offset = -HISTORY_DAYS; offset <= 4; offset += 1) {
    const dosesForDay = offset % 5 === 0 ? 7 : 3 + (Math.abs(offset) % 3)

    for (let index = 0; index < dosesForDay; index += 1) {
      const patientIndex =
        (Math.abs(offset) * 2 + index) % INITIAL_PATIENTS.length
      const patient = INITIAL_PATIENTS[patientIndex]
      const scheduled = addDays(today, offset)

      scheduled.setHours(
        [8, 12, 18, 20][index % 4],
        (index * 10) % 60,
        0,
        0,
      )

      let confirmed = null

      if (scheduled.getTime() < Date.now()) {
        const outcome = (Math.abs(offset) + index * 3) % 7

        if (outcome !== 0 && outcome !== 5) {
          const delayInMinutes = outcome === 6 ? 105 : 15 + outcome * 8
          confirmed = new Date(
            scheduled.getTime() + delayInMinutes * 60 * 1000,
          )
        }
      }

      records.push({
        id: `D-${String(recordNumber).padStart(4, "0")}`,
        patientId: patient.id,
        medication:
          MEDICATIONS[(Math.abs(offset) + index) % MEDICATIONS.length],
        scheduled,
        confirmed,
      })

      recordNumber += 1
    }
  }

  return records
}

function getPeriod() {
  if (state.range === "month") {
    const [year, month] = state.month.split("-").map(Number)

    return {
      start: new Date(year, month - 1, 1),
      end: new Date(year, month, 1),
    }
  }

  const numberOfDays = Number(state.range)
  const start = addDays(startOfDay(new Date()), -(numberOfDays - 1))

  return {
    start,
    end: addDays(startOfDay(new Date()), 1),
  }
}

function getFilteredRecords() {
  const period = getPeriod()
  const activePatientIds = new Set(
    state.patients.map((patient) => patient.id),
  )

  return state.records
    .filter((record) => activePatientIds.has(record.patientId))
    .filter(
      (record) =>
        record.scheduled >= period.start && record.scheduled < period.end,
    )
    .filter((record) => statusFor(record) !== "Upcoming")
    .filter(
      (record) => !state.patientId || record.patientId === state.patientId,
    )
    .filter(
      (record) =>
        !state.medication || record.medication === state.medication,
    )
    .sort((first, second) => second.scheduled - first.scheduled)
}

function getSummary(records) {
  const statuses = records.map((record) => statusFor(record))
  const onTime = statuses.filter((status) => status === "On Time").length
  const late = statuses.filter((status) => status === "Late").length
  const missed = statuses.filter((status) => status === "Missed").length
  const completed = onTime + late + missed
  const adherence = completed
    ? Math.round(((onTime + late) / completed) * 100)
    : 0

  return { onTime, late, missed, completed, adherence }
}

function getPatientName(patientId) {
  return (
    state.patients.find((patient) => patient.id === patientId)?.name ??
    "Unknown patient"
  )
}

function groupRecordsByDate(records) {
  return records.reduce((groups, record) => {
    const key = dateKey(record.scheduled)

    if (!groups.has(key)) {
      groups.set(key, [])
    }

    groups.get(key).push(record)
    return groups
  }, new Map())
}

function statusMarkup(status) {
  const className = status.toLowerCase().replace(" ", "-")

  return `
    <span class="status status-${className}">
      <span class="status-dot"></span>
      ${status}
    </span>
  `
}

function renderFilters() {
  elements.monthInput.value = state.month
  elements.monthField.hidden = state.range !== "month"

  elements.rangeFilter.querySelectorAll("button").forEach((button) => {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.range === state.range),
    )
  })

  elements.viewFilter.querySelectorAll("button").forEach((button) => {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.view === state.view),
    )
  })

  elements.patientFilter.innerHTML = `
    <option value="">All patients</option>
    ${state.patients
      .map(
        (patient) => `
          <option value="${patient.id}">
            ${escapeHtml(patient.name)}
          </option>
        `,
      )
      .join("")}
  `
  elements.patientFilter.value = state.patientId

  const activePatientIds = new Set(
    state.patients.map((patient) => patient.id),
  )
  const relevantMedications = MEDICATIONS.filter((medication) =>
    state.records.some(
      (record) =>
        activePatientIds.has(record.patientId) &&
        (!state.patientId || record.patientId === state.patientId) &&
        record.medication === medication,
    ),
  )

  if (!relevantMedications.includes(state.medication)) {
    state.medication = ""
  }

  elements.medicationFilter.innerHTML = `
    <option value="">All medications</option>
    ${relevantMedications
      .map(
        (medication) => `
          <option value="${medication}">${medication}</option>
        `,
      )
      .join("")}
  `
  elements.medicationFilter.value = state.medication
}

function renderSummary(records) {
  const summary = getSummary(records)
  const cards = [
    {
      label: "Overall Adherence",
      value: `${summary.adherence}%`,
      note:
        state.range === "month"
          ? new Date(`${state.month}-02`).toLocaleDateString(undefined, {
              month: "long",
              year: "numeric",
            })
          : `${summary.onTime + summary.late} of ${summary.completed} completed`,
      type: "overall",
    },
    {
      label: "On Time",
      value: summary.onTime,
      note: "confirmed within 60 min",
      type: "on-time",
    },
    {
      label: "Late",
      value: summary.late,
      note: "confirmed after 60 min",
      type: "late",
    },
    {
      label: "Missed",
      value: summary.missed,
      note: "no confirmation",
      type: "missed",
    },
  ]

  elements.summaryGrid.innerHTML = cards
    .map(
      (card) => `
        <article class="summary-card ${card.type}">
          <div class="summary-label">${card.label}</div>
          <strong>${card.value}</strong>
          <span>${card.note}</span>
        </article>
      `,
    )
    .join("")
}

function renderCalendar(records) {
  const period = getPeriod()
  const recordsByDate = groupRecordsByDate(records)
  const days = []

  for (
    let day = new Date(period.start);
    day < period.end;
    day = addDays(day, 1)
  ) {
    days.push(day)
  }

  const dayTiles = days
    .map((day) => {
      const key = dateKey(day)
      const dayRecords = recordsByDate.get(key) ?? []
      const confirmed = dayRecords.filter(
        (record) => statusFor(record) !== "Missed",
      ).length
      const missed = dayRecords.length - confirmed
      const percentage = dayRecords.length
        ? Math.round((confirmed / dayRecords.length) * 100)
        : 0

      let tone = "empty"

      if (dayRecords.length && percentage >= 80) {
        tone = "strong"
      } else if (dayRecords.length && percentage >= 60) {
        tone = "medium"
      } else if (dayRecords.length) {
        tone = "low"
      }

      const isToday = key === dateKey(new Date())

      return `
        <button
          class="day-tile ${tone} ${isToday ? "today" : ""}"
          data-date="${key}"
          ${dayRecords.length ? "" : "disabled"}
        >
          <div class="day-date">
            <span>
              ${day.toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })}
            </span>
            ${dayRecords.length ? "<i></i>" : ""}
          </div>
          ${
            dayRecords.length
              ? `
                <div class="day-percent">${percentage}%</div>
                <span>${confirmed}/${dayRecords.length}</span>
                ${missed ? `<small>${missed} missed</small>` : ""}
              `
              : '<span class="no-data">No data</span>'
          }
        </button>
      `
    })
    .join("")

  elements.reportContent.innerHTML = `
    <div class="calendar-grid">${dayTiles}</div>
    <div class="calendar-legend" aria-label="Adherence color legend">
      <span><i class="strong"></i>≥ 80%</span>
      <span><i class="medium"></i>60–79%</span>
      <span><i class="low"></i>&lt; 60%</span>
      <span><i class="empty"></i>No data</span>
    </div>
  `

  elements.reportContent.querySelectorAll("[data-date]").forEach((button) => {
    button.addEventListener("click", () => {
      const dayRecords = recordsByDate.get(button.dataset.date) ?? []
      openDayDetails(new Date(`${button.dataset.date}T12:00:00`), dayRecords)
    })
  })
}

function renderList(records) {
  const pageSize = 4
  const totalPages = Math.max(1, Math.ceil(records.length / pageSize))
  state.listPage = Math.min(state.listPage, totalPages)

  const firstRecord = (state.listPage - 1) * pageSize
  const visibleRecords = records.slice(firstRecord, firstRecord + pageSize)

  const rows = visibleRecords
    .map(
      (record) => `
        <tr>
          <td>
            <strong>${escapeHtml(getPatientName(record.patientId))}</strong>
            <span>${record.patientId}</span>
          </td>
          <td>${record.medication}</td>
          <td>
            ${record.scheduled.toLocaleDateString()}
            <span>
              ${record.scheduled.toLocaleTimeString([], {
                hour: "numeric",
                minute: "2-digit",
              })}
            </span>
          </td>
          <td>
            ${record.confirmed ? record.confirmed.toLocaleDateString() : "—"}
            <span>
              ${
                record.confirmed
                  ? record.confirmed.toLocaleTimeString([], {
                      hour: "numeric",
                      minute: "2-digit",
                    })
                  : ""
              }
            </span>
          </td>
          <td>${statusMarkup(statusFor(record))}</td>
        </tr>
      `,
    )
    .join("")

  elements.reportContent.innerHTML = `
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Patient</th>
            <th>Medication</th>
            <th>Scheduled</th>
            <th>Confirmed</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    ${
      records.length
        ? ""
        : `
          <div class="empty-state">
            <strong>No dose records found</strong>
            <span>Try changing the date range or filters.</span>
          </div>
        `
    }
    ${paginationMarkup(state.listPage, totalPages, "list")}
  `

  bindPagination("list", totalPages)
}

function getBreakdown(records) {
  return state.patients
    .filter(
      (patient) => !state.patientId || patient.id === state.patientId,
    )
    .map((patient) => {
      const patientRecords = records.filter(
        (record) => record.patientId === patient.id,
      )
      const missed = patientRecords.filter(
        (record) => statusFor(record) === "Missed",
      ).length
      const adherence = patientRecords.length
        ? Math.round(
            ((patientRecords.length - missed) / patientRecords.length) * 100,
          )
        : 0

      return {
        ...patient,
        scheduled: patientRecords.length,
        missed,
        adherence,
      }
    })
    .filter((patient) => patient.scheduled > 0)
}

function renderBreakdown(records) {
  const breakdown = getBreakdown(records)
  const pageSize = 4
  const totalPages = Math.max(1, Math.ceil(breakdown.length / pageSize))
  state.breakdownPage = Math.min(state.breakdownPage, totalPages)

  const firstPatient = (state.breakdownPage - 1) * pageSize
  const visiblePatients = breakdown.slice(
    firstPatient,
    firstPatient + pageSize,
  )

  elements.breakdownList.innerHTML = visiblePatients.length
    ? visiblePatients
        .map(
          (patient) => `
            <article class="breakdown-row">
              <div class="breakdown-top">
                <div>
                  <strong>${escapeHtml(patient.name)}</strong>
                  <span>${patient.id}</span>
                </div>
                <b>${patient.adherence}%</b>
              </div>
              <div class="progress">
                <span style="width: ${patient.adherence}%"></span>
              </div>
              <div class="breakdown-meta">
                <span>${patient.scheduled} scheduled doses</span>
                <span>${patient.missed} missed</span>
              </div>
            </article>
          `,
        )
        .join("")
    : `
      <div class="empty-state compact">
        <strong>No patient data</strong>
        <span>No patients match these filters.</span>
      </div>
    `

  elements.breakdownPagination.innerHTML = paginationMarkup(
    state.breakdownPage,
    totalPages,
    "breakdown",
  )
  bindPagination("breakdown", totalPages)
}

function paginationMarkup(page, totalPages, name) {
  if (totalPages <= 1) {
    return ""
  }

  return `
    <div class="pagination" data-pagination="${name}">
      <span>Page ${page} of ${totalPages}</span>
      <div class="page-controls">
        <button data-direction="previous" ${page === 1 ? "disabled" : ""}>
          Previous
        </button>
        <button
          data-direction="next"
          ${page === totalPages ? "disabled" : ""}
        >
          Next
        </button>
      </div>
    </div>
  `
}

function bindPagination(name, totalPages) {
  const pagination = document.querySelector(`[data-pagination="${name}"]`)

  if (!pagination) {
    return
  }

  pagination.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", () => {
      const pageKey = name === "list" ? "listPage" : "breakdownPage"
      const change = button.dataset.direction === "next" ? 1 : -1

      state[pageKey] = Math.max(
        1,
        Math.min(totalPages, state[pageKey] + change),
      )
      render()
    })
  })
}

function render() {
  renderFilters()

  const records = getFilteredRecords()
  renderSummary(records)
  renderBreakdown(records)

  elements.reportTitle.textContent =
    state.view === "calendar" ? "Daily Overview" : "All dose records"
  elements.recordCount.textContent = `${records.length} records`

  if (state.view === "calendar") {
    renderCalendar(records)
  } else {
    renderList(records)
  }
}

function openModal(content) {
  document.body.classList.add("modal-open")
  elements.modalRoot.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal" role="dialog" aria-modal="true">${content}</div>
    </div>
  `

  elements.modalRoot
    .querySelectorAll("[data-close-modal]")
    .forEach((button) => button.addEventListener("click", closeModal))

  elements.modalRoot
    .querySelector(".modal-backdrop")
    .addEventListener("click", (event) => {
      if (event.target === event.currentTarget) {
        closeModal()
      }
    })
}

function closeModal() {
  document.body.classList.remove("modal-open")
  elements.modalRoot.innerHTML = ""
}

function openDayDetails(date, records) {
  const confirmed = records.filter(
    (record) => statusFor(record) !== "Missed",
  ).length
  const missed = records.length - confirmed

  openModal(`
    <header class="modal-header">
      <div>
        <p class="eyebrow">Daily details</p>
        <h2>
          ${date.toLocaleDateString(undefined, {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
        </h2>
      </div>
      <button class="icon-button" data-close-modal aria-label="Close">×</button>
    </header>
    <div class="day-stats">
      <div><strong>${records.length}</strong><span>Scheduled</span></div>
      <div><strong>${confirmed}</strong><span>Confirmed</span></div>
      <div><strong>${missed}</strong><span>Missed</span></div>
    </div>
    <div class="dose-list">
      ${records
        .map(
          (record) => `
            <article class="dose-row">
              <div class="dose-main">
                <strong>${escapeHtml(getPatientName(record.patientId))}</strong>
                <span>${record.medication}</span>
              </div>
              <div class="dose-times">
                <span>
                  <small>Scheduled</small>
                  ${record.scheduled.toLocaleTimeString([], {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </span>
                <span>
                  <small>Confirmed</small>
                  ${
                    record.confirmed
                      ? record.confirmed.toLocaleTimeString([], {
                          hour: "numeric",
                          minute: "2-digit",
                        })
                      : "—"
                  }
                </span>
              </div>
              ${statusMarkup(statusFor(record))}
            </article>
          `,
        )
        .join("")}
    </div>
  `)
}

function openPatientManager() {
  const patientRows = state.patients
    .map(
      (patient) => `
        <div class="patient-editor" data-patient-id="${patient.id}">
          <span class="patient-id-badge">${patient.id}</span>
          <input value="${escapeHtml(patient.name)}" aria-label="Patient name" />
          <button class="save-name">Save</button>
          <button class="remove-button">Remove</button>
        </div>
      `,
    )
    .join("")

  openModal(`
    <div class="manage-modal">
      <header class="modal-header">
        <div>
          <p class="eyebrow">Patient directory</p>
          <h2>Manage patients</h2>
        </div>
        <button class="icon-button" data-close-modal aria-label="Close">×</button>
      </header>
      <form class="add-patient" id="add-patient-form">
        <label>
          Patient name
          <input id="new-patient-name" required autocomplete="off" />
        </label>
        <button class="primary-button" type="submit">Add patient</button>
      </form>
      <div class="directory-list">${patientRows}</div>
      <div class="modal-actions">
        <span>${state.patients.length} patients</span>
        <button class="primary-button" data-close-modal>Done</button>
      </div>
    </div>
  `)

  document
    .querySelector("#add-patient-form")
    .addEventListener("submit", (event) => {
      event.preventDefault()
      const input = document.querySelector("#new-patient-name")
      const name = input.value.trim()

      if (!name) {
        return
      }

      const nextNumber =
        Math.max(
          0,
          ...state.patients.map((patient) =>
            Number(patient.id.replace("P-", "")),
          ),
        ) + 1

      state.patients.push({
        id: `P-${String(nextNumber).padStart(3, "0")}`,
        name,
      })

      closeModal()
      openPatientManager()
      render()
    })

  document.querySelectorAll(".patient-editor").forEach((row) => {
    const patientId = row.dataset.patientId
    const input = row.querySelector("input")

    row.querySelector(".save-name").addEventListener("click", () => {
      const patient = state.patients.find((item) => item.id === patientId)
      const name = input.value.trim()

      if (patient && name) {
        patient.name = name
        render()
      }
    })

    row.querySelector(".remove-button").addEventListener("click", () => {
      state.patients = state.patients.filter(
        (patient) => patient.id !== patientId,
      )

      if (state.patientId === patientId) {
        state.patientId = ""
      }

      closeModal()
      openPatientManager()
      render()
    })
  })
}

function exportCsv() {
  const records = getFilteredRecords()
  const escapeCsv = (value) => `"${String(value).replaceAll('"', '""')}"`

  const rows = records.map((record) =>
    [
      getPatientName(record.patientId),
      record.patientId,
      record.medication,
      record.scheduled.toLocaleDateString(),
      record.scheduled.toLocaleTimeString(),
      record.confirmed?.toLocaleTimeString() ?? "",
      statusFor(record),
    ]
      .map(escapeCsv)
      .join(","),
  )

  const header =
    "Patient,Patient ID,Medication,Scheduled date,Scheduled time,Confirmed time,Status"
  const blob = new Blob([[header, ...rows].join("\n")], {
    type: "text/csv;charset=utf-8",
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")

  link.href = url
  link.download = `adherence-report-${dateKey(new Date())}.csv`
  link.click()
  URL.revokeObjectURL(url)

  elements.exportButton.textContent = "Exported!"
  window.setTimeout(() => {
    elements.exportButton.textContent = "Export CSV"
  }, 1800)
}

elements.rangeFilter.addEventListener("click", (event) => {
  const button = event.target.closest("[data-range]")

  if (!button) {
    return
  }

  state.range = button.dataset.range
  state.listPage = 1
  state.breakdownPage = 1
  render()
})

elements.viewFilter.addEventListener("click", (event) => {
  const button = event.target.closest("[data-view]")

  if (!button) {
    return
  }

  state.view = button.dataset.view
  state.listPage = 1
  render()
})

elements.monthInput.addEventListener("change", (event) => {
  state.month = event.target.value
  state.listPage = 1
  state.breakdownPage = 1
  render()
})

elements.patientFilter.addEventListener("change", (event) => {
  state.patientId = event.target.value
  state.medication = ""
  state.listPage = 1
  state.breakdownPage = 1
  render()
})

elements.medicationFilter.addEventListener("change", (event) => {
  state.medication = event.target.value
  state.listPage = 1
  state.breakdownPage = 1
  render()
})

elements.manageButton.addEventListener("click", openPatientManager)
elements.exportButton.addEventListener("click", exportCsv)

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && elements.modalRoot.innerHTML) {
    closeModal()
  }
})

render()
