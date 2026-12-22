"use strict";

// ==========================================
// GABRIELYN D.T. FINANCIAL SYSTEM
// DASHBOARD JAVASCRIPT
// ==========================================

const navButtons = document.querySelectorAll(".nav-button");
const dashboardSections = document.querySelectorAll(".dashboard-section");

let currentUser = null;

let currentRecords = {
    income: [],
    expenses: [],
    transactions: []
};

// ==========================================
// GENERAL HELPER FUNCTIONS
// ==========================================

function formatMoney(amount, currency) {
    const value = Number(amount || 0).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

    return currency === "LRD" ? `L$${value}` : `$${value}`;
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const replacements = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return replacements[character];
    });
}

function formatDate(dateValue) {
    if (!dateValue) return "Not available";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
        return escapeHTML(dateValue);
    }

    return date.toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function getLiberiaDate() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Monrovia",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const values = {};

    parts.forEach(part => {
        values[part.type] = part.value;
    });

    return `${values.year}-${values.month}-${values.day}`;
}

function showMessage(elementId, message, type = "success") {
    const element = document.getElementById(elementId);

    if (!element) return;

    element.textContent = message;

    element.className = type === "error"
        ? "message-error"
        : "message-success";
}

function setLoading(elementId, message) {
    const element = document.getElementById(elementId);

    if (element) {
        element.innerHTML = `<p>${escapeHTML(message)}</p>`;
    }
}

function statusBadge(status) {
    const safeStatus = escapeHTML(status || "UNKNOWN");

    return `
        <span class="status-badge status-${safeStatus.toLowerCase()}">
            ${safeStatus}
        </span>
    `;
}

async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        credentials: "same-origin",
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        }
    });

    let data;

    try {
        data = await response.json();
    } catch {
        throw new Error("The server returned an invalid response.");
    }

    if (response.status === 401) {
        window.location.href = "index.html";
        throw new Error("Your session has expired.");
    }

    if (!response.ok || data.success === false) {
        throw new Error(data.message || "Something went wrong.");
    }

    return data;
}

// ==========================================
// DASHBOARD NAVIGATION
// ==========================================

function showSection(sectionId) {
    const target = document.getElementById(sectionId);

    if (!target) return;

    if (
        currentUser?.role !== "BOSS" &&
        ["approvals", "reports", "openingBalances"].includes(sectionId)
    ) {
        return;
    }

    dashboardSections.forEach(section => {
        const isActive = section.id === sectionId;

        section.hidden = !isActive;
        section.classList.toggle("active", isActive);
    });

    navButtons.forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.section === sectionId
        );
    });

    if (sectionId === "overview") {
        loadDashboardSummary();
        loadRecentActivities();
    }

    if (sectionId === "received" || sectionId === "used") {
        loadFinancialRecords();
    }

    if (sectionId === "transactions") {
        loadTransactions();
    }

    if (sectionId === "approvals" && currentUser?.role === "BOSS") {
        loadApprovals();
    }

    if (sectionId === "reports" && currentUser?.role === "BOSS") {
        const dateInput = document.getElementById("reportDate");

        if (dateInput && !dateInput.value) {
            dateInput.value = getLiberiaDate();
        }
    }

    if (sectionId === "openingBalances" && currentUser?.role === "BOSS") {
        loadOpeningBalances();
    }

    if (sectionId === "settings") {
        loadSettings();
    }
}

navButtons.forEach(button => {
    button.addEventListener("click", () => {
        showSection(button.dataset.section);
    });
});

// ==========================================
// LOAD CURRENT USER
// ==========================================

async function loadCurrentUser() {
    try {
        const data = await apiRequest("/api/me");

        if (!data.authenticated || !data.user) {
            window.location.href = "index.html";
            return;
        }

        currentUser = data.user;

        const fullName =
            currentUser.full_name ||
            currentUser.name ||
            currentUser.username;

        const welcomeMessage = document.getElementById("welcomeMessage");
        const userName = document.getElementById("userName");
        const userRole = document.getElementById("userRole");

        if (welcomeMessage) {
            welcomeMessage.textContent = `Welcome, ${fullName}`;
        }

        if (userName) {
            userName.textContent = fullName;
        }

        if (userRole) {
            userRole.textContent = currentUser.role;
        }

        document.querySelectorAll(".boss-only").forEach(element => {
            element.hidden = currentUser.role !== "BOSS";
        });

        document.querySelectorAll(".accountant-only").forEach(element => {
            element.hidden = currentUser.role !== "ACCOUNTANT";
        });

        // Open Dashboard Overview automatically.
        showSection("overview");

        await loadFinancialRecords();

        if (currentUser.role === "BOSS") {
            await loadApprovals();
            await loadOpeningBalances();
        }

    } catch (error) {
        console.error("User loading error:", error);

        if (error.message !== "Your session has expired.") {
            window.location.href = "index.html";
        }
    }
}

// ==========================================
// DASHBOARD SUMMARY
// ==========================================

async function loadDashboardSummary() {
    try {
        const data = await apiRequest("/api/dashboard/summary");

        const accounts = data.accounts || [];

        const usd = accounts.find(account => account.currency === "USD");
        const lrd = accounts.find(account => account.currency === "LRD");

        const usdBalance = document.getElementById("usdBalance");
        const lrdBalance = document.getElementById("lrdBalance");
        const pendingRequests = document.getElementById("pendingRequests");

        if (usdBalance) {
            usdBalance.textContent =
                formatMoney(usd?.current_balance || 0, "USD");
        }

        if (lrdBalance) {
            lrdBalance.textContent =
                formatMoney(lrd?.current_balance || 0, "LRD");
        }

        if (pendingRequests) {
            pendingRequests.textContent =
                Number(data.pending_requests || 0);
        }

    } catch (error) {
        console.error("Dashboard summary error:", error);
    }
}

// ==========================================
// FINANCIAL RECORDS
// ==========================================

async function loadFinancialRecords() {
    try {
        if (!currentUser) return;

        if (currentUser.role === "ACCOUNTANT") {

            const data = await apiRequest("/api/accountant/records");

            currentRecords.income = (data.received || []).filter(
                record => record.transaction_type === "INCOME"
            );

            currentRecords.expenses = data.used || [];

        } else {

            const data = await apiRequest("/api/boss/transactions");

            currentRecords.transactions = data.transactions || [];

            currentRecords.income = currentRecords.transactions.filter(
                record => record.transaction_type === "INCOME"
            );

            currentRecords.expenses = data.requests || [];
        }

        renderMoneyReceived();
        renderMoneyUsed();

    } catch (error) {
        console.error("Financial records error:", error);

        setLoading("receivedContent", error.message);
        setLoading("usedContent", error.message);
    }
}

// ==========================================
// MONEY RECEIVED HISTORY
// ==========================================

function renderMoneyReceived() {
    const container = document.getElementById("receivedContent");

    if (!container) return;

    const records = (currentRecords.income || []).filter(
        record => !record.is_reversed
    );

    if (records.length === 0) {
        container.innerHTML =
            "<p>No money received records available.</p>";
        return;
    }

    let html = `
        <div class="table-container">
        <table>
            <thead>
                <tr>
                    <th>Amount</th>
                    <th>Currency</th>
                    <th>Description</th>
                    <th>Date</th>
                    <th>Status</th>
                </tr>
            </thead>
            <tbody>
    `;

    records.forEach(record => {
        const status = record.approval_status || "PENDING";

        html += `
            <tr>
                <td>${formatMoney(record.amount, record.currency)}</td>
                <td>${escapeHTML(record.currency)}</td>
                <td>${escapeHTML(record.description || "Not provided")}</td>
                <td>${formatDate(record.transaction_date)}</td>
                <td>${statusBadge(status)}</td>
            </tr>
        `;
    });

    html += `
            </tbody>
        </table>
        </div>
    `;

    container.innerHTML = html;
}

// ==========================================
// MONEY USED HISTORY
// ==========================================

function renderMoneyUsed() {
    const container = document.getElementById("usedContent");

    if (!container) return;

    const records = currentRecords.expenses || [];

    if (records.length === 0) {
        container.innerHTML =
            "<p>No money used records available.</p>";
        return;
    }

    let html = `
        <div class="table-container">
        <table>
            <thead>
                <tr>
                    <th>Amount</th>
                    <th>Currency</th>
                    <th>Purpose</th>
                    <th>Date</th>
                    <th>Status</th>
                </tr>
            </thead>
            <tbody>
    `;

    records.forEach(record => {
        const date = record.requested_at || record.transaction_date;

        html += `
            <tr>
                <td>${formatMoney(record.amount, record.currency)}</td>
                <td>${escapeHTML(record.currency)}</td>
                <td>${escapeHTML(record.purpose || record.description || "Not provided")}</td>
                <td>${formatDate(date)}</td>
                <td>${statusBadge(record.status || record.approval_status || "APPROVED")}</td>
            </tr>
        `;
    });

    html += `
            </tbody>
        </table>
        </div>
    `;

    container.innerHTML = html;
}

// ==========================================
// SUBMIT MONEY RECEIVED
// ==========================================

const moneyReceivedForm = document.getElementById("moneyReceivedForm");

if (moneyReceivedForm) {
    moneyReceivedForm.addEventListener("submit", async event => {
        event.preventDefault();

        if (currentUser?.role !== "ACCOUNTANT") {
            showMessage(
                "receivedMessage",
                "Only the Accountant can submit money received records.",
                "error"
            );
            return;
        }

        const amount = document.getElementById("receivedAmount").value;
        const currency = document.getElementById("receivedCurrency").value;
        const description = document.getElementById("receivedDescription").value;

        const button = moneyReceivedForm.querySelector("button[type='submit']");

        try {
            button.disabled = true;
            button.textContent = "Submitting...";

            const data = await apiRequest("/api/accountant/money-received", {
                method: "POST",
                body: JSON.stringify({
                    amount,
                    currency,
                    description
                })
            });

            showMessage("receivedMessage", data.message);

            moneyReceivedForm.reset();

            await loadFinancialRecords();
            await loadDashboardSummary();
            await loadRecentActivities();

        } catch (error) {
            showMessage("receivedMessage", error.message, "error");

        } finally {
            button.disabled = false;
            button.textContent = "Submit Money Received";
        }
    });
}

// ==========================================
// SUBMIT MONEY USED
// ==========================================

const moneyUsedForm = document.getElementById("moneyUsedForm");

if (moneyUsedForm) {
    moneyUsedForm.addEventListener("submit", async event => {
        event.preventDefault();

        if (currentUser?.role !== "ACCOUNTANT") {
            showMessage(
                "usedMessage",
                "Only the Accountant can submit expense requests.",
                "error"
            );
            return;
        }

        const amount = document.getElementById("usedAmount").value;
        const currency = document.getElementById("usedCurrency").value;
        const purpose = document.getElementById("usedPurpose").value;

        const button = moneyUsedForm.querySelector("button[type='submit']");

        try {
            button.disabled = true;
            button.textContent = "Submitting...";

            const data = await apiRequest("/api/accountant/money-used", {
                method: "POST",
                body: JSON.stringify({
                    amount,
                    currency,
                    purpose
                })
            });

            showMessage("usedMessage", data.message);

            moneyUsedForm.reset();

            await loadFinancialRecords();
            await loadDashboardSummary();
            await loadRecentActivities();

        } catch (error) {
            showMessage("usedMessage", error.message, "error");

        } finally {
            button.disabled = false;
            button.textContent = "Submit Expense Request";
        }
    });
}

// ==========================================
// TRANSACTION HISTORY
// ==========================================

async function loadTransactions() {
    const container = document.getElementById("transactionContent");

    if (!container || !currentUser) return;

    try {
        let transactions = [];
        let expenses = [];

        if (currentUser.role === "BOSS") {
            const data = await apiRequest("/api/boss/transactions");

            transactions = data.transactions || [];

            expenses = (data.requests || []).filter(
                record => record.status !== "APPROVED"
            );

        } else {
            const data = await apiRequest("/api/accountant/records");

            transactions = (data.received || []).filter(
                record => record.transaction_type === "INCOME"
            );

            expenses = data.used || [];
        }

        renderTransactions(transactions, expenses);

    } catch (error) {
        console.error("Transaction loading error:", error);
        container.innerHTML = `<p>${escapeHTML(error.message)}</p>`;
    }
}

function renderTransactions(transactions, expenses) {
    const container = document.getElementById("transactionContent");

    if (!container) return;

    const rows = [];

    transactions.forEach(record => {
        if (record.is_reversed) return;

        rows.push({
            type: record.transaction_type === "APPROVED_EXPENSE"
                ? "Money Used"
                : "Money Received",

            amount: record.amount,
            currency: record.currency,
            description: record.description || "Financial transaction",
            date: record.transaction_date,
            status: record.approval_status || "PENDING"
        });
    });

    expenses.forEach(record => {
        rows.push({
            type: "Money Used",
            amount: record.amount,
            currency: record.currency,
            description: record.purpose || "Business expense",
            date: record.requested_at || record.transaction_date,
            status: record.status || "PENDING"
        });
    });

    rows.sort((a, b) => {
        return new Date(b.date || 0) - new Date(a.date || 0);
    });

    if (rows.length === 0) {
        container.innerHTML =
            "<p>No financial transactions available.</p>";
        return;
    }

    let html = `
        <div class="table-container">
        <table>
            <thead>
                <tr>
                    <th>Type</th>
                    <th>Amount</th>
                    <th>Currency</th>
                    <th>Description</th>
                    <th>Date</th>
                    <th>Status</th>
                </tr>
            </thead>
            <tbody>
    `;

    rows.forEach(record => {
        html += `
            <tr>
                <td>${escapeHTML(record.type)}</td>
                <td>${formatMoney(record.amount, record.currency)}</td>
                <td>${escapeHTML(record.currency)}</td>
                <td>${escapeHTML(record.description)}</td>
                <td>${formatDate(record.date)}</td>
                <td>${statusBadge(record.status)}</td>
            </tr>
        `;
    });

    html += `
            </tbody>
        </table>
        </div>
    `;

    container.innerHTML = html;
}

// ==========================================
// PREMIUM RECENT ACTIVITIES
// ==========================================

async function loadRecentActivities() {
    const container = document.getElementById("recentActivities");

    if (!container || !currentUser) return;

    try {
        let income = [];
        let expenses = [];

        if (currentUser.role === "BOSS") {
            const data = await apiRequest("/api/boss/transactions");

            income = (data.transactions || []).filter(record =>
                record.transaction_type === "INCOME"
            );

            expenses = (data.requests || []).filter(record =>
                record.status !== "APPROVED"
            );

            const approvedExpenses = (data.transactions || []).filter(
                record =>
                    record.transaction_type === "APPROVED_EXPENSE"
            );

            expenses = expenses.concat(approvedExpenses);

        } else {
            const data = await apiRequest("/api/accountant/records");

            income = (data.received || []).filter(record =>
                record.transaction_type === "INCOME"
            );

            expenses = data.used || [];
        }

        const activities = [];

        income.forEach(record => {
            if (record.is_reversed) return;

            activities.push({
                type: "Money Received",
                icon: "↙",
                amount: record.amount,
                currency: record.currency,
                description: record.description || "Money received",
                date: record.transaction_date,
                status: record.approval_status || "PENDING"
            });
        });

        expenses.forEach(record => {
            activities.push({
                type: "Money Used",
                icon: "↗",
                amount: record.amount,
                currency: record.currency,
                description:
                    record.purpose ||
                    record.description ||
                    "Business expense",
                date:
                    record.requested_at ||
                    record.transaction_date,
                status:
                    record.status ||
                    record.approval_status ||
                    "APPROVED"
            });
        });

        activities.sort((a, b) => {
            return new Date(b.date || 0) - new Date(a.date || 0);
        });

        const latest = activities.slice(0, 6);

        if (latest.length === 0) {
            container.innerHTML = `
                <div class="activity-empty-state">
                    <div class="activity-empty-icon">↗</div>
                    <h4>No Recent Activities</h4>
                    <p>
                        Financial transactions will appear here
                        when records are submitted and processed.
                    </p>
                </div>
            `;
            return;
        }

        let html = "";

        latest.forEach(activity => {
            const isIncome = activity.type === "Money Received";

            html += `
                <div class="activity-row">
                    <div class="activity-details">
                        <div class="activity-type-icon ${isIncome ? "income-icon" : "expense-icon"}">
                            ${activity.icon}
                        </div>

                        <div class="activity-description">
                            <h4>${escapeHTML(activity.type)}</h4>
                            <p>${escapeHTML(activity.description)}</p>
                            <small>${formatDate(activity.date)}</small>
                        </div>
                    </div>

                    <div class="activity-amount ${isIncome ? "income-amount" : "expense-amount"}">
                        ${isIncome ? "+" : "-"}${formatMoney(
                            activity.amount,
                            activity.currency
                        )}
                    </div>

                    <div class="activity-status">
                        ${statusBadge(activity.status)}
                    </div>
                </div>
            `;
        });

        container.innerHTML = html;

    } catch (error) {
        console.error("Recent activities error:", error);

        container.innerHTML = `
            <div class="activity-empty-state">
                <h4>Unable to Load Activities</h4>
                <p>${escapeHTML(error.message)}</p>
            </div>
        `;
    }
}

// ==========================================
// BOSS: LOAD PENDING APPROVALS
// ==========================================

async function loadApprovals() {
    if (currentUser?.role !== "BOSS") return;

    try {
        const data = await apiRequest("/api/boss/approvals");

        renderIncomeApprovals(data.income || []);
        renderExpenseApprovals(data.expenses || []);

        const total =
            (data.income || []).length +
            (data.expenses || []).length;

        const pendingRequests = document.getElementById("pendingRequests");

        if (pendingRequests) {
            pendingRequests.textContent = total;
        }

    } catch (error) {
        console.error("Approval loading error:", error);

        setLoading("incomeApprovalContent", error.message);
        setLoading("expenseApprovalContent", error.message);
    }
}

// ==========================================
// RENDER INCOME APPROVALS
// ==========================================

function renderIncomeApprovals(records) {
    const container = document.getElementById("incomeApprovalContent");

    if (!container) return;

    if (records.length === 0) {
        container.innerHTML = "<p>No pending income approvals.</p>";
        return;
    }

    let html = `
        <div class="table-container">
        <table>
            <thead>
                <tr>
                    <th>Amount</th>
                    <th>Currency</th>
                    <th>Description</th>
                    <th>Submitted By</th>
                    <th>Date</th>
                    <th>Action</th>
                </tr>
            </thead>
            <tbody>
    `;

    records.forEach(record => {
        html += `
            <tr>
                <td>${formatMoney(record.amount, record.currency)}</td>
                <td>${escapeHTML(record.currency)}</td>
                <td>${escapeHTML(record.description || "Not provided")}</td>
                <td>${escapeHTML(record.recorded_by_name || "Accountant")}</td>
                <td>${formatDate(record.transaction_date)}</td>

                <td>
                    <button
                        class="primary-button"
                        data-review-type="income"
                        data-review-id="${Number(record.transaction_id)}"
                        data-decision="APPROVED">
                        Approve
                    </button>

                    <button
                        class="danger-button"
                        data-review-type="income"
                        data-review-id="${Number(record.transaction_id)}"
                        data-decision="REJECTED">
                        Reject
                    </button>
                </td>
            </tr>
        `;
    });

    html += `
            </tbody>
        </table>
        </div>
    `;

    container.innerHTML = html;
}

// ==========================================
// RENDER EXPENSE APPROVALS
// ==========================================

function renderExpenseApprovals(records) {
    const container = document.getElementById("expenseApprovalContent");

    if (!container) return;

    if (records.length === 0) {
        container.innerHTML = "<p>No pending expense approvals.</p>";
        return;
    }

    let html = `
        <div class="table-container">
        <table>
            <thead>
                <tr>
                    <th>Amount</th>
                    <th>Currency</th>
                    <th>Purpose</th>
                    <th>Submitted By</th>
                    <th>Date</th>
                    <th>Action</th>
                </tr>
            </thead>
            <tbody>
    `;

    records.forEach(record => {
        html += `
            <tr>
                <td>${formatMoney(record.amount, record.currency)}</td>
                <td>${escapeHTML(record.currency)}</td>
                <td>${escapeHTML(record.purpose || "Not provided")}</td>
                <td>${escapeHTML(record.requested_by_name || "Accountant")}</td>
                <td>${formatDate(record.requested_at)}</td>

                <td>
                    <button
                        class="primary-button"
                        data-review-type="expenses"
                        data-review-id="${Number(record.request_id)}"
                        data-decision="APPROVED">
                        Approve
                    </button>

                    <button
                        class="danger-button"
                        data-review-type="expenses"
                        data-review-id="${Number(record.request_id)}"
                        data-decision="REJECTED">
                        Reject
                    </button>
                </td>
            </tr>
        `;
    });

    html += `
            </tbody>
        </table>
        </div>
    `;

    container.innerHTML = html;
}

// ==========================================
// BOSS: APPROVE OR REJECT RECORDS
// ==========================================

document.addEventListener("click", async event => {
    const button = event.target.closest("[data-review-type]");

    if (!button) return;

    if (currentUser?.role !== "BOSS") {
        alert("Only the Boss can review financial records.");
        return;
    }

    const type = button.dataset.reviewType;
    const id = button.dataset.reviewId;
    const decision = button.dataset.decision;

    const actionText = decision === "APPROVED" ? "approve" : "reject";

    const confirmed = confirm(
        `Are you sure you want to ${actionText} this financial record?`
    );

    if (!confirmed) return;

    let reviewNote = "";

    if (decision === "REJECTED") {
        reviewNote = prompt("Enter the reason for rejection:") || "";
    }

    try {
        button.disabled = true;

        const data = await apiRequest(
            `/api/boss/${type}/${id}/review`,
            {
                method: "POST",
                body: JSON.stringify({
                    decision,
                    review_note: reviewNote
                })
            }
        );

        alert(data.message);

        await loadApprovals();
        await loadDashboardSummary();
        await loadFinancialRecords();
        await loadTransactions();
        await loadRecentActivities();

    } catch (error) {
        alert(error.message);

    } finally {
        button.disabled = false;
    }
});

// ==========================================
// FINANCIAL REPORTS
// ==========================================

const generateReportButton =
    document.getElementById("generateReportButton");

if (generateReportButton) {
    generateReportButton.addEventListener("click", generateReport);
}

// ==========================================
// DOWNLOAD FINANCIAL REPORTS - PDF & EXCEL
// ==========================================

const downloadPdfButton =
    document.getElementById("downloadPdfButton");

const downloadExcelButton =
    document.getElementById("downloadExcelButton");

function downloadFinancialReport(format) {

    if (currentUser?.role !== "BOSS") {
        alert("Only the Boss can download financial reports.");
        return;
    }

    const periodInput = document.getElementById("reportPeriod");
    const dateInput = document.getElementById("reportDate");

    if (!periodInput || !dateInput) {
        alert("Report controls could not be found.");
        return;
    }

    const period = periodInput.value;
    const date = dateInput.value;

    if (!date) {
        alert("Please select a reporting date first.");
        return;
    }

    if (!["daily", "weekly", "monthly", "yearly"].includes(period)) {
        alert("Please select a valid reporting period.");
        return;
    }

    if (!["pdf", "excel"].includes(format)) {
        alert("Invalid report format.");
        return;
    }

    const range = getReportDateRange(period, date);

    const downloadUrl =
        `/api/boss/reports/${format}` +
        `?startDate=${encodeURIComponent(range.startDate)}` +
        `&endDate=${encodeURIComponent(range.endDate)}`;

    window.location.href = downloadUrl;
}


// PDF DOWNLOAD

if (downloadPdfButton) {

    downloadPdfButton.addEventListener("click", () => {

        downloadFinancialReport("pdf");

    });

}


// EXCEL DOWNLOAD

if (downloadExcelButton) {

    downloadExcelButton.addEventListener("click", () => {

        downloadFinancialReport("excel");

    });

}

function getReportDateRange(period, selectedDate) {
    const [year, month, day] = selectedDate.split("-").map(Number);

    const start = new Date(Date.UTC(year, month - 1, day));
    const end = new Date(Date.UTC(year, month - 1, day));

    if (period === "weekly") {
        const weekday = start.getUTCDay();
        const difference = weekday === 0 ? 6 : weekday - 1;

        start.setUTCDate(start.getUTCDate() - difference);
        end.setTime(start.getTime());
        end.setUTCDate(start.getUTCDate() + 6);

    } else if (period === "monthly") {
        start.setUTCDate(1);
        end.setUTCMonth(end.getUTCMonth() + 1, 0);

    } else if (period === "yearly") {
        start.setUTCMonth(0, 1);
        end.setUTCMonth(11, 31);
    }

    return {
        startDate: start.toISOString().slice(0, 10),
        endDate: end.toISOString().slice(0, 10)
    };
}

async function generateReport() {
    if (currentUser?.role !== "BOSS") return;

    const period = document.getElementById("reportPeriod").value;
    const date = document.getElementById("reportDate").value;
    const container = document.getElementById("reportContent");

    if (!date) {
        container.innerHTML = "<p>Please select a date.</p>";
        return;
    }

    try {
        generateReportButton.disabled = true;
        generateReportButton.textContent = "Generating...";

        container.innerHTML = "<p>Generating financial report...</p>";

        const range = getReportDateRange(period, date);

        const data = await apiRequest(
            `/api/boss/reports?startDate=${encodeURIComponent(range.startDate)}&endDate=${encodeURIComponent(range.endDate)}`
        );

        renderReport(data, period, date);

    } catch (error) {
        container.innerHTML = `
            <p class="message-error">${escapeHTML(error.message)}</p>
        `;

    } finally {
        generateReportButton.disabled = false;
        generateReportButton.textContent = "Generate Report";
    }
}

function renderReport(data, period, selectedDate) {
    const container = document.getElementById("reportContent");

    if (!container) return;

    const reports = data.reports || [];

    const summary = {
        USD: {
            currency: "USD",
            moneyReceived: 0,
            moneyUsed: 0,
            incomeRecords: 0,
            expenseRecords: 0
        },

        LRD: {
            currency: "LRD",
            moneyReceived: 0,
            moneyUsed: 0,
            incomeRecords: 0,
            expenseRecords: 0
        }
    };

    reports.forEach(record => {
        const currency = record.currency;

        if (!summary[currency]) return;

        const amount = Number(record.total_amount || 0);
        const count = Number(record.transaction_count || 0);

        if (record.transaction_type === "INCOME") {
            summary[currency].moneyReceived += amount;
            summary[currency].incomeRecords += count;

        } else if (record.transaction_type === "APPROVED_EXPENSE") {
            summary[currency].moneyUsed += amount;
            summary[currency].expenseRecords += count;
        }
    });

    Object.values(summary).forEach(item => {
        item.netMovement = item.moneyReceived - item.moneyUsed;
    });

    const periodNames = {
        daily: "Daily Financial Report",
        weekly: "Weekly Financial Report",
        monthly: "Monthly Financial Report",
        yearly: "Yearly Financial Report"
    };

    function reportCurrencyCard(item) {
        return `
            <div class="balance-card">
                <h3>${item.currency} Financial Summary</h3>

                <p><strong>Money Received:</strong></p>
                <p>${formatMoney(item.moneyReceived, item.currency)}</p>

                <p><strong>Money Used:</strong></p>
                <p>${formatMoney(item.moneyUsed, item.currency)}</p>

                <p><strong>Net Movement:</strong></p>
                <p>${formatMoney(item.netMovement, item.currency)}</p>

                <hr>

                <p>Income Records: ${item.incomeRecords}</p>
                <p>Expense Records: ${item.expenseRecords}</p>
            </div>
        `;
    }

    container.innerHTML = `
        <div class="report-heading">
            <h2>${periodNames[period] || "Financial Report"}</h2>

            <p>
                <strong>Reporting Period:</strong>
                ${escapeHTML(data.startDate)}
                to
                ${escapeHTML(data.endDate)}
            </p>

            <p>
                <strong>Selected Date:</strong>
                ${escapeHTML(selectedDate)}
            </p>

            <p>
                <strong>Generated:</strong>
                ${formatDate(new Date())}
            </p>
        </div>

        <div class="balance-grid">
            ${reportCurrencyCard(summary.USD)}
            ${reportCurrencyCard(summary.LRD)}
        </div>

        <p>
            <strong>Note:</strong>
            This report includes approved financial records only.
            Pending, rejected and reversed records are excluded.
        </p>
    `;
}

// ==========================================
// OPENING BALANCES
// ==========================================

async function loadOpeningBalances() {
    if (currentUser?.role !== "BOSS") return;

    try {
        const data = await apiRequest("/api/accounts/opening-balances");

        const usd = (data.accounts || []).find(
            account => account.currency === "USD"
        );

        const lrd = (data.accounts || []).find(
            account => account.currency === "LRD"
        );

        updateOpeningBalanceDisplay(
            usd,
            "usdOpeningAmount",
            "usdOpeningStatus",
            "saveUsdOpening"
        );

        updateOpeningBalanceDisplay(
            lrd,
            "lrdOpeningAmount",
            "lrdOpeningStatus",
            "saveLrdOpening"
        );

    } catch (error) {
        showMessage("openingBalanceMessage", error.message, "error");
    }
}

function updateOpeningBalanceDisplay(account, inputId, statusId, buttonId) {
    if (!account) return;

    const input = document.getElementById(inputId);
    const status = document.getElementById(statusId);
    const button = document.getElementById(buttonId);

    if (!input || !status || !button) return;

    if (Number(account.opening_balance_set) === 1) {
        input.value = account.opening_balance;
        input.disabled = true;

        status.textContent =
            `Status: Set | Opening Balance: ${formatMoney(account.opening_balance, account.currency)}`;

        button.disabled = true;
        button.textContent = "Already Set";

    } else {
        input.disabled = false;

        status.textContent = "Status: Not Set";

        button.disabled = false;
        button.textContent = `Save ${account.currency} Balance`;
    }
}

// ==========================================
// SAVE OPENING BALANCES
// ==========================================

async function saveOpeningBalances() {
    if (currentUser?.role !== "BOSS") return;

    const usdInput = document.getElementById("usdOpeningAmount");
    const lrdInput = document.getElementById("lrdOpeningAmount");

    const usdButton = document.getElementById("saveUsdOpening");
    const lrdButton = document.getElementById("saveLrdOpening");

    if (!usdInput || !lrdInput || !usdButton || !lrdButton) return;

    const USD = usdInput.value;
    const LRD = lrdInput.value;

    if (
        USD === "" ||
        LRD === "" ||
        !Number.isFinite(Number(USD)) ||
        !Number.isFinite(Number(LRD)) ||
        Number(USD) < 0 ||
        Number(LRD) < 0
    ) {
        showMessage(
            "openingBalanceMessage",
            "Enter both valid USD and LRD opening balances.",
            "error"
        );

        return;
    }

    const confirmed = confirm(
        `Set USD opening balance to ${formatMoney(USD, "USD")} and LRD opening balance to ${formatMoney(LRD, "LRD")}? Opening balances can only be set once.`
    );

    if (!confirmed) return;

    try {
        usdButton.disabled = true;
        lrdButton.disabled = true;

        usdButton.textContent = "Saving...";
        lrdButton.textContent = "Saving...";

        const data = await apiRequest("/api/accounts/opening-balances", {
            method: "POST",
            body: JSON.stringify({
                USD,
                LRD
            })
        });

        showMessage("openingBalanceMessage", data.message);

        await loadOpeningBalances();
        await loadDashboardSummary();

    } catch (error) {
        showMessage("openingBalanceMessage", error.message, "error");

        await loadOpeningBalances();
    }
}

const saveUsdOpeningButton = document.getElementById("saveUsdOpening");
const saveLrdOpeningButton = document.getElementById("saveLrdOpening");

if (saveUsdOpeningButton) {
    saveUsdOpeningButton.addEventListener("click", saveOpeningBalances);
}

if (saveLrdOpeningButton) {
    saveLrdOpeningButton.addEventListener("click", saveOpeningBalances);
}

// ==========================================
// SETTINGS
// ==========================================

const settingsFields = [
    "systemName",
    "systemVersion",
    "systemDescription",
    "businessName",
    "businessPhone",
    "businessEmail",
    "businessAddress"
];

let originalSettings = {};

function getSettingsFormValues() {
    return {
        system_name: document.getElementById("systemName").value.trim(),
        system_version: document.getElementById("systemVersion").value.trim(),
        system_description: document.getElementById("systemDescription").value.trim(),
        business_name: document.getElementById("businessName").value.trim(),
        business_phone: document.getElementById("businessPhone").value.trim(),
        business_email: document.getElementById("businessEmail").value.trim(),
        business_address: document.getElementById("businessAddress").value.trim()
    };
}

function setSettingsFormValues(settings) {
    document.getElementById("systemName").value =
        settings.system_name || "";

    document.getElementById("systemVersion").value =
        settings.system_version || "";

    document.getElementById("systemDescription").value =
        settings.system_description || "";

    document.getElementById("businessName").value =
        settings.business_name || "";

    document.getElementById("businessPhone").value =
        settings.business_phone || "";

    document.getElementById("businessEmail").value =
        settings.business_email || "";

    document.getElementById("businessAddress").value =
        settings.business_address || "";
}

function setSettingsReadOnly(readOnly) {
    settingsFields.forEach(id => {
        const field = document.getElementById(id);

        if (field) {
            field.readOnly = readOnly;
        }
    });
}

function setSettingsEditMode(editing) {
    const editButton = document.getElementById("editSystemInformation");
    const saveButton = document.getElementById("saveSystemInformation");
    const cancelButton = document.getElementById("cancelSystemInformation");

    if (currentUser?.role !== "BOSS") {
        setSettingsReadOnly(true);

        if (editButton) editButton.hidden = true;
        if (saveButton) saveButton.hidden = true;
        if (cancelButton) cancelButton.hidden = true;

        return;
    }

    setSettingsReadOnly(!editing);

    if (editButton) editButton.hidden = editing;
    if (saveButton) saveButton.hidden = !editing;
    if (cancelButton) cancelButton.hidden = !editing;
}

async function loadSettings() {
    try {
        setLoading("systemSettingsMessage", "Loading system information...");

        const data = await apiRequest("/api/system-settings");

        if (!data.settings) {
            throw new Error("System settings were not found.");
        }

        setSettingsFormValues(data.settings);

        originalSettings = getSettingsFormValues();

        setSettingsEditMode(false);

        const message = document.getElementById("systemSettingsMessage");

        if (message) {
            message.textContent = "";
            message.className = "settings-message";
        }

    } catch (error) {
        console.error("Settings loading error:", error);

        showMessage(
            "systemSettingsMessage",
            error.message,
            "error"
        );
    }
}

// EDIT SETTINGS

const editSettingsButton =
    document.getElementById("editSystemInformation");

if (editSettingsButton) {
    editSettingsButton.addEventListener("click", () => {
        if (currentUser?.role !== "BOSS") {
            alert("Only the Boss can edit system information.");
            return;
        }

        originalSettings = getSettingsFormValues();

        setSettingsEditMode(true);

        const message = document.getElementById("systemSettingsMessage");

        if (message) {
            message.textContent =
                "You can now edit the system information.";
        }
    });
}

// SAVE SETTINGS

const saveSettingsButton =
    document.getElementById("saveSystemInformation");

if (saveSettingsButton) {
    saveSettingsButton.addEventListener("click", async () => {
        if (currentUser?.role !== "BOSS") {
            alert("Only the Boss can save system information.");
            return;
        }

        const settings = getSettingsFormValues();

        if (
            !settings.system_name ||
            !settings.system_version ||
            !settings.business_name
        ) {
            showMessage(
                "systemSettingsMessage",
                "System name, version and business name are required.",
                "error"
            );

            return;
        }

        try {
            saveSettingsButton.disabled = true;
            saveSettingsButton.textContent = "Saving...";

            const data = await apiRequest("/api/system-settings", {
                method: "PUT",
                body: JSON.stringify(settings)
            });

            showMessage(
                "systemSettingsMessage",
                data.message,
                "success"
            );

            await loadSettings();

        } catch (error) {
            showMessage(
                "systemSettingsMessage",
                error.message,
                "error"
            );

        } finally {
            saveSettingsButton.disabled = false;
            saveSettingsButton.textContent = "✓ Save Changes";
        }
    });
}

// CANCEL SETTINGS EDIT

const cancelSettingsButton =
    document.getElementById("cancelSystemInformation");

if (cancelSettingsButton) {
    cancelSettingsButton.addEventListener("click", () => {
        setSettingsFormValues(originalSettings);

        setSettingsEditMode(false);

        showMessage(
            "systemSettingsMessage",
            "Changes cancelled. Original information restored."
        );
    });
}

// ==========================================
// LOGOUT
// ==========================================

const logoutButton = document.getElementById("logoutButton");

if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
        const confirmed = confirm("Are you sure you want to log out?");

        if (!confirmed) return;

        try {
            await apiRequest("/api/logout", {
                method: "POST",
                body: JSON.stringify({})
            });

            window.location.href = "index.html";

        } catch (error) {
            alert(error.message);
        }
    });
}

// ==========================================
// START DASHBOARD
// ==========================================

document.addEventListener("DOMContentLoaded", () => {
    loadCurrentUser();
});