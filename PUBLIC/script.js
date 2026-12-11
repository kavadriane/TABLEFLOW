
const API = "/api/orders";

let orders = [];

async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        }
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || "Something went wrong.");
    }

    return data;
}

function showSection(sectionId) {
    document.querySelectorAll(".section").forEach(section => {
        section.classList.remove("active");
    });

    document.querySelectorAll(".nav-item").forEach(button => {
        button.classList.remove("active");
    });

    document.getElementById(sectionId).classList.add("active");

    const activeButton = document.querySelector(
        `.nav-item[data-section="${sectionId}"]`
    );

    if (activeButton) {
        activeButton.classList.add("active");
    }

    const titles = {
        overview: "Overview",
        orders: "Order Management",
        kitchen: "Kitchen Dashboard",
        history: "Order History"
    };

    document.getElementById("page-title").textContent =
        titles[sectionId] || "Overview";

    refreshDashboard();
}

document.querySelectorAll(".nav-item").forEach(button => {
    button.addEventListener("click", () => {
        showSection(button.dataset.section);
    });
});

async function loadOrders() {
    try {
        orders = await apiRequest(API);
        refreshDashboard();
    } catch (error) {
        console.error("Could not load orders:", error);
    }
}

function refreshDashboard() {
    renderStats();
    renderRecentOrders();
    renderAllOrders();
    renderKitchenOrders();
    renderModificationRequests();
    renderHistory();
}

function renderStats() {
    document.getElementById("total-orders").textContent = orders.length;

    document.getElementById("preparing-orders").textContent =
        orders.filter(order => order.status === "Preparing").length;

    document.getElementById("ready-orders").textContent =
        orders.filter(order => order.status === "Ready").length;

    document.getElementById("pending-changes").textContent =
        orders.filter(order =>
            order.pendingModification &&
            order.pendingModification.status === "Pending"
        ).length;
}

function formatTime(timestamp) {
    return new Date(timestamp).toLocaleString();
}

function statusClass(status) {
    if (status === "Pending") return "pending";
    if (status === "Rejected") return "rejected";
    return "";
}

function orderCard(order, kitchenMode = false) {
    const items = order.items
        .map(item => escapeHTML(item))
        .join(", ");

    const pending = order.pendingModification;

    return `
        <div class="order-card">
            <div class="order-card-header">
                <h4>Order #${order.id} · Table ${escapeHTML(order.tableNumber)}</h4>
                <span class="status-badge">${escapeHTML(order.status)}</span>
            </div>

            <p class="order-items"><strong>Items:</strong> ${items}</p>
            <p>Version: ${order.version}</p>

            ${pending ? `
                <p>
                    <strong>Modification:</strong>
                    <span class="status-badge pending">Awaiting kitchen approval</span>
                </p>
            ` : ""}

            ${kitchenMode ? `
                <div class="order-actions">
                    ${order.status === "Received" ?
                        `<button class="small-btn" onclick="updateStatus(${order.id}, 'Preparing')">Start Preparing</button>` : ""}

                    ${order.status === "Preparing" ?
                        `<button class="small-btn" onclick="updateStatus(${order.id}, 'Ready')">Mark Ready</button>` : ""}

                    ${order.status === "Ready" ?
                        `<button class="small-btn" onclick="updateStatus(${order.id}, 'Served')">Mark Served</button>` : ""}

                    <button class="small-btn amber" onclick="requestModification(${order.id})">Request Change</button>
                </div>
            ` : `
                <div class="order-actions">
                    <button class="small-btn" onclick="requestModification(${order.id})">Modify Order</button>
                </div>
            `}
        </div>
    `;
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function renderRecentOrders() {
    const container = document.getElementById("recent-orders");

    if (orders.length === 0) {
        container.className = "empty-state";
        container.innerHTML = "No orders yet. Create your first order to get started.";
        return;
    }

    container.className = "order-grid";
    container.innerHTML = orders.slice(-4).reverse()
        .map(order => orderCard(order))
        .join("");
}

function renderAllOrders() {
    const container = document.getElementById("all-orders");

    if (orders.length === 0) {
        container.className = "empty-state";
        container.innerHTML = "No orders created yet.";
        return;
    }

    container.className = "order-grid";
    container.innerHTML = orders.slice().reverse()
        .map(order => orderCard(order))
        .join("");
}

function renderKitchenOrders() {
    const container = document.getElementById("kitchen-orders");

    if (orders.length === 0) {
        container.className = "empty-state";
        container.innerHTML = "No incoming orders.";
        return;
    }

    container.className = "order-grid";
    container.innerHTML = orders.slice().reverse()
        .map(order => orderCard(order, true))
        .join("");
}

function renderModificationRequests() {
    const container = document.getElementById("modification-requests");

    const pendingOrders = orders.filter(order =>
        order.pendingModification &&
        order.pendingModification.status === "Pending"
    );

    if (pendingOrders.length === 0) {
        container.className = "empty-state";
        container.innerHTML = "No pending modification requests.";
        return;
    }

    container.className = "order-grid";

    container.innerHTML = pendingOrders.map(order => {
        const modification = order.pendingModification;

        return `
            <div class="order-card">
                <div class="order-card-header">
                    <h4>Order #${order.id} · Table ${escapeHTML(order.tableNumber)}</h4>
                    <span class="status-badge pending">Pending</span>
                </div>

                <p><strong>Original:</strong> ${order.items.map(escapeHTML).join(", ")}</p>
                <p><strong>Requested:</strong> ${modification.items.map(escapeHTML).join(", ")}</p>
                <p><strong>Reason:</strong> Preparation-affecting change</p>

                <div class="order-actions">
                    <button class="small-btn" onclick="decideModification(${order.id}, ${modification.id}, 'Accepted')">Accept Change</button>
                    <button class="small-btn danger" onclick="decideModification(${order.id}, ${modification.id}, 'Rejected')">Reject Change</button>
                </div>
            </div>
        `;
    }).join("");
}

function renderHistory() {
    const container = document.getElementById("order-history");

    const history = [];

    orders.forEach(order => {
        order.history.forEach(entry => {
            history.push({
                orderId: order.id,
                tableNumber: order.tableNumber,
                ...entry
            });
        });
    });

    if (history.length === 0) {
        container.className = "empty-state";
        container.innerHTML = "No history available yet.";
        return;
    }

    container.className = "";

    container.innerHTML = history.reverse().map(entry => `
        <div class="history-entry">
            <h4>Order #${entry.orderId} · Table ${escapeHTML(entry.tableNumber)}</h4>
            <p>${escapeHTML(entry.action)}</p>
            <p>Version ${entry.version} · ${formatTime(entry.timestamp)}</p>
        </div>
    `).join("");
}

// CREATE ORDER

document.getElementById("order-form").addEventListener("submit", async event => {
    event.preventDefault();

    const tableNumber = document.getElementById("table-number").value.trim();

    const items = document.getElementById("order-items").value
        .split(",")
        .map(item => item.trim())
        .filter(Boolean);

    const message = document.getElementById("order-message");

    try {
        await apiRequest(API, {
            method: "POST",
            body: JSON.stringify({
                tableNumber,
                items
            })
        });

        message.textContent = "Order created successfully!";
        message.style.color = "#63866a";

        event.target.reset();

        await loadOrders();
    } catch (error) {
        message.textContent = error.message;
        message.style.color = "#c66d64";
    }
});

// UPDATE PREPARATION STATUS

async function updateStatus(orderId, status) {
    try {
        await apiRequest(`${API}/${orderId}/status`, {
            method: "PATCH",
            body: JSON.stringify({ status })
        });

        await loadOrders();
    } catch (error) {
        alert(error.message);
    }
}

// REQUEST MODIFICATION

async function requestModification(orderId) {
    const order = orders.find(item => item.id === orderId);

    if (!order) return;

    if (order.pendingModification) {
        alert("This order already has a pending modification request.");
        return;
    }

    const currentItems = order.items.join(", ");

    const newItems = prompt(
        "Enter the complete updated order items, separated by commas:",
        currentItems
    );

    if (newItems === null) return;

    const items = newItems.split(",")
        .map(item => item.trim())
        .filter(Boolean);

    if (items.length === 0) {
        alert("Please enter at least one item.");
        return;
    }

    if (items.join(", ") === currentItems) {
        alert("No changes detected.");
        return;
    }

    const affectsPreparation = confirm(
        "Does this modification affect food preparation?\n\n" +
        "OK = Yes, kitchen approval required.\n" +
        "Cancel = No, apply as a simple change."
    );

    try {
        const result = await apiRequest(`${API}/${orderId}/modifications`, {
            method: "POST",
            body: JSON.stringify({
                items,
                affectsPreparation
            })
        });

        alert(result.message);
        await loadOrders();
    } catch (error) {
        alert(error.message);
    }
}

// KITCHEN ACCEPT / REJECT

async function decideModification(orderId, modificationId, decision) {
    const confirmation = confirm(
        `Are you sure you want to ${decision.toLowerCase()} this change?`
    );

    if (!confirmation) return;

    try {
        const result = await apiRequest(
            `${API}/${orderId}/modifications/${modificationId}`,
            {
                method: "PATCH",
                body: JSON.stringify({ decision })
            }
        );

        alert(result.message);
        await loadOrders();
    } catch (error) {
        alert(error.message);
    }
}

// INITIAL LOAD AND AUTOMATIC REFRESH

loadOrders();

setInterval(loadOrders, 5000);
